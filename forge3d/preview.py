"""Display-free CPU inspection renderer. Orthographic, smooth normals and soft shading."""

from io import BytesIO
from math import cos, radians, sin

from .geometry import integer, number, require
from .portable import portable_render

MODES = ("fast", "standard", "studio", "portable")


def select_renderer(mode):
    require(mode in MODES, "Use fast, standard, studio or portable rendering")
    if mode != "portable":
        try:
            import numpy
            from PIL import Image

            if numpy and Image:
                return mode
        except ImportError:
            pass
    return "portable"


def render(asset, *, size=512, yaw=28, pitch=18, mode="standard"):
    integer(size, "size", 96, 1536)
    yaw = radians(number(yaw, "yaw"))
    pitch = radians(number(pitch, "pitch", -90, 90))
    require(
        asset.triangles <= 450000, "Reduce segments or use draft for previews over 450000 triangles"
    )
    mode = select_renderer(mode)
    if mode == "portable":
        return portable_render(asset, size, yaw, pitch)
    import numpy as np
    from PIL import Image, ImageFilter

    w = size * 2 if size <= 768 and mode != "fast" else size
    samples = {"fast": 6, "standard": 24, "studio": 48}[mode]

    def unit(v):
        return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

    def v(*a):
        return np.array(a, dtype="f")

    def dot(a, b):
        return np.sum(a * b, axis=-1)

    view = v(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
    right = v(cos(yaw), 0, -sin(yaw))
    up = np.cross(view, right)
    camera = np.array([right, -up, view])
    vs, ns, fs, mids, palette = [], [], [], [], []
    start = 0
    for i, part in enumerate(asset.parts):
        mat = asset.materials[part.mat]
        pbr = mat["pbrMetallicRoughness"]
        palette.append(
            [
                *pbr["baseColorFactor"][:3],
                pbr["metallicFactor"],
                pbr["roughnessFactor"],
                *mat["emissiveFactor"],
            ]
        )
        basis = np.asarray(part.world)
        vs.append(np.asarray(part.mesh.p) @ basis[:, :3].T + basis[:, 3])
        ns.append(unit(np.asarray(part.mesh.n) @ np.linalg.inv(basis[:, :3])) @ camera.T)
        fs.append(np.asarray(part.mesh.faces, dtype="i") + start)
        mids.append(np.full(len(part.mesh.faces), i, dtype="i"))
        start += len(part.mesh.p)
    faces = np.concatenate(fs)
    ids = np.concatenate(mids)
    normals = np.concatenate(ns).astype("f")
    vertices = np.concatenate(vs) @ camera.T
    extent = np.ptp(vertices, axis=0)
    require(max(extent[:2]) > 1e-9, "Cannot frame empty geometry")
    factor = w * 0.82 / max(extent[:2])
    pos = ((vertices - (vertices.min(axis=0) + extent * 0.5)) * factor + w / 2).astype("f")
    # Process projected triangle bounding boxes in bounded vector batches.
    tris = pos[faces]
    origin = tris[:, 0]
    ab = tris[:, 1] - origin
    ac = tris[:, 2] - origin
    area = ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0]
    lo = np.ceil(tris.min(axis=1)[:, :2]).astype("i")
    hi = np.floor(tris.max(axis=1)[:, :2]).astype("i")
    width, height = (hi - lo + 1).T
    counts = np.where((np.abs(area) > 1e-8) & (width > 0) & (height > 0), width * height, 0)
    ends = np.cumsum(counts)
    require(ends[-1] < 150000000, "Too much overlapping geometry. Reduce size or detail")
    zbuf = np.full(w * w, -np.inf, dtype="f")
    hit = np.full(w * w, -1, dtype="i")
    bu = np.zeros(w * w, dtype="f")
    bv = bu.copy()
    for i in range(0, ends[-1], 300000):
        k = np.arange(i, min(i + 300000, ends[-1]))
        f = np.searchsorted(ends, k, side="right")
        r = k - ends[f] + counts[f]
        x = lo[f, 0] + r % width[f]
        y = lo[f, 1] + r // width[f]
        dx = x - origin[f, 0]
        dy = y - origin[f, 1]
        u = (dx * ac[f, 1] - dy * ac[f, 0]) / area[f]
        t = (dy * ab[f, 0] - dx * ab[f, 1]) / area[f]
        valid = (u >= -1e-6) & (t >= -1e-6) & (u + t <= 1.000001)
        pix = (y * w + x)[valid]
        f, u, t = f[valid], u[valid], t[valid]
        depth = (origin[f, 2] + u * ab[f, 2] + t * ac[f, 2]).astype("f")
        np.maximum.at(zbuf, pix, depth)
        win = depth >= zbuf[pix]
        index = pix[win]
        hit[index], bu[index], bv[index] = f[win], u[win], t[win]

    # A pale studio backdrop and soft contact shadow near the lowest geometry.
    y, x = np.ogrid[:w, :w]
    bg = 0.87 + 0.065 * y / w - 0.085 * ((x / w - 0.5) ** 2 + (y / w - 0.5) ** 2)
    if 0 < pitch < 1.46:
        low = vertices @ camera[:, 1].astype(float)
        foot = pos[low < low.min() + 0.06 * max(extent)]
        center = foot.mean(axis=0)
        rx = max(0.09 * w, np.ptp(foot[:, 0]) * 0.58)
        ry = max(0.025 * w, np.ptp(foot[:, 1]) * 0.48)
        falloff = ((x - center[0]) / rx) ** 2 + ((y - center[1]) / ry) ** 2
        bg -= 0.2 * np.exp(-falloff * 1.5) + 0.055 * np.exp(-falloff * 0.48)
    if mode == "studio" and 0.05 < pitch < 1.46:
        # Project the mesh along an elevated key light onto a virtual ground
        # plane. Blur the silhouette to approximate a broad softbox.
        from PIL import ImageDraw

        ground = Image.new("L", (w, w))
        draw = ImageDraw.Draw(ground)
        height = (low - low.min()) * factor
        ground_xy = pos[:, :2] + height[:, None] * v(0.48, cos(pitch) - 0.33 * sin(pitch))
        projected = [tuple(p) for p in ground_xy.tolist()]
        for ia, ib, ic in faces:
            draw.polygon((projected[ia], projected[ib], projected[ic]), fill=255)
        soft = np.asarray(ground.filter(ImageFilter.GaussianBlur(w * 0.025)), dtype="f") / 255
        bg -= 0.155 * soft
    rgb = (bg[:, :, None] * v(0.977, 0.989, 1)).reshape(-1, 3).astype("f")
    palette = np.asarray(palette, dtype="f")
    light = unit(v(-0.53, -0.73, 0.56))
    rim = unit(v(0.8, -0.45, -0.47))
    visible = np.flatnonzero(hit >= 0)
    for chunk in range(0, len(visible), 130000):
        index = visible[chunk : chunk + 130000]
        f = hit[index]
        a, b, c = faces[f].T
        u, t = bu[index, None], bv[index, None]
        n = unit(normals[a] * (1 - u - t) + normals[b] * u + normals[c] * t)
        n[n[:, 2] < 0] *= -1
        surface = palette[ids[f]]
        base = surface[:, :3]
        metallic = surface[:, 3:4]
        rough = surface[:, 4:5]
        ndv = np.clip(n[:, 2:3], 0, 1)
        # Screen-space ambient occlusion from nearby depth samples.
        occ = np.zeros(len(index), dtype="f")
        z = zbuf[index]
        for j in range(samples):
            radius = max(2, w * 0.047 * ((j + 1) / samples) ** 1.7)
            sx, sy = round(radius * cos(2.4 * j)), round(radius * sin(2.4 * j))
            other = np.clip(index + sx + w * sy, 0, w * w - 1)
            dz = np.clip(zbuf[other] - z, -w, w)
            length = np.sqrt(sx * sx + sy * sy + dz * dz)
            weight = np.clip(1 - length / (w * 0.095), 0, 1)
            occ += np.maximum((n[:, 0] * sx + n[:, 1] * sy + n[:, 2] * dz) / length - 0.09, 0) * weight
        ao = np.exp(-occ[:, None] * (3.84 / samples))
        if mode == "studio":
            # Screen-space contact shadows. Limit travel so off-screen details
            # cannot wrap around the frame or darken unrelated surfaces.
            shadow = np.zeros(len(index), dtype="f")
            for step in range(1, 17):
                dist = w * 0.074 * (step / 16) ** 1.45
                sx, sy = round(light[0] * dist), round(light[1] * dist)
                neighbor = np.clip(index + sx + sy * w, 0, w * w - 1)
                dz = zbuf[neighbor] - z - dist * light[2]
                shadow = np.maximum(
                    shadow,
                    np.clip((dz - 0.9) / 2, 0, 1)
                    * np.clip(1 - np.abs(dz) / (w * 0.065), 0, 1)
                    * (1 - step / 18),
                )
            ao *= 1 - 0.34 * shadow[:, None] * np.clip(n @ light, 0, 1)[:, None]
        wrap = np.clip((-n[:, 1:2] + 1) * 0.5, 0, 1)
        diffuse = 0.19 + wrap * 0.27 + 0.85 * np.clip(n @ light, 0, 1)[:, None]
        fill = 0.24 * np.clip(n @ rim, 0, 1)[:, None]
        color = base * (1 - metallic) * (diffuse * v(1, 0.964, 0.926) + fill * v(0.75, 0.88, 1))
        f0 = 0.04 * (1 - metallic) + base * metallic
        fresnel = f0 + (1 - f0) * (1 - ndv) ** 5
        reflection = 2 * ndv * n - v(0, 0, 1)
        env = 0.23 + 0.75 * wrap + 0.45 * np.tanh(-reflection[:, 1:2] * 4)
        spec = np.clip(reflection @ light, 0, 1)[:, None] ** (6 + 120 * (1 - rough) ** 3)
        edge = np.clip(reflection @ rim, 0, 1)[:, None] ** (4 + 30 * (1 - rough) ** 2)
        color += fresnel * (env * (0.45 + metallic * 0.45) + spec * (2.5 - 2 * rough) + edge * 2.3)
        color = color * ao + surface[:, 5:] * 1.15
        # A soft shoulder keeps bright paint detailed.
        color = np.where(color < 0.72, color, 1 - 0.28 * np.exp(-np.maximum(color - 0.72, 0) / 0.28))
        rgb[index] = np.clip(color, 0, 1) ** (1 / 2.2)
    im = Image.fromarray(np.uint8(np.clip(rgb.reshape(w, w, 3) * 255 + 0.5, 0, 255)))
    if size != w:
        im = im.resize((size, size), Image.Resampling.LANCZOS)
    stream = BytesIO()
    im.save(stream, format="PNG", compress_level=2)
    return stream.getvalue()
