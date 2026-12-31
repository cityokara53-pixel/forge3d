"""CPU fallback for Python environments with only the standard library."""

import math
import struct
import zlib
from array import array

from .core import compose, normals, transform
from .geometry import require


def png_rgb(w, pixels):
    """Encode a square RGB buffer without an image library."""

    def chunk(label, data):
        return (
            struct.pack(">I", len(data)) + label + data + struct.pack(">I", zlib.crc32(label + data))
        )

    stride = 3 * w
    scanlines = b"".join(b"\0" + pixels[i : i + stride] for i in range(0, len(pixels), stride))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, w, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(scanlines, 3))
        + chunk(b"IEND", b"")
    )


def portable_render(asset, size, yaw, pitch):
    """Z-buffer rasterization with shaded vertex colors and a fixed studio light."""
    sy, cy, sp, cp = math.sin(yaw), math.cos(yaw), math.sin(pitch), math.cos(pitch)
    camera = ((cy, 0, -sy, 0), (-sy * sp, cp, -cy * sp, 0), (sy * cp, sp, cy * cp, 0))
    layers = []
    left = top = math.inf
    right = bottom = -math.inf
    for part in asset.parts:
        matrix = compose(camera, part.world)
        pts = transform(matrix, part.mesh.p)
        xs, ys, _ = zip(*pts)
        left = min(left, min(xs))
        top = min(top, min(ys))
        right = max(right, max(xs))
        bottom = max(bottom, max(ys))
        layers.append((part, matrix, pts))
    span = max(right - left, bottom - top)
    require(span > 1e-9, "Cannot frame empty geometry")
    scale = size * 0.82 / span
    cx, cy = (left + right) * 0.5, (top + bottom) * 0.5
    center = (size - 1) * 0.5
    depth = array("d", [-math.inf]) * (size * size)
    pixels = bytearray()
    for row in range(size):
        gray = round(212 + row * 19 / size)
        pixels.extend(bytes((gray, gray + 3, gray + 6)) * size)
    budget = 28000000
    for part, matrix, pts in layers:
        mat = asset.materials[part.mat]
        pbr = mat["pbrMetallicRoughness"]
        color = pbr["baseColorFactor"]
        metal = pbr["metallicFactor"]
        rough = pbr["roughnessFactor"]
        emission = mat["emissiveFactor"]
        power = 8 + 100 * (1 - rough) ** 3
        lit = []
        for nx, ny, nz in normals(matrix, part.mesh.n):
            if nz < 0:
                nx, ny, nz = -nx, -ny, -nz
            key = max(0, -0.52 * nx + 0.72 * ny + 0.46 * nz)
            spec = max(0, -0.30 * nx + 0.42 * ny + 0.856 * nz) ** power
            edge = max(0, 0.81 * nx + 0.4 * ny - 0.42 * nz)
            diffuse = 0.32 + 0.13 * ny + 0.79 * key + 0.18 * edge
            shine = spec * (0.32 + 0.36 * metal) * (1 - 0.72 * rough) + 0.085 * (1 - nz) ** 3
            lit.append(
                tuple(
                    min(255, round(255 * (color[i] * diffuse + shine + emission[i]) ** 0.45455))
                    for i in range(3)
                )
            )
        proj = [((x - cx) * scale + center, (cy - y) * scale + center, z) for x, y, z in pts]
        for i, j, k in part.mesh.faces:
            x0, y0, z0 = proj[i]
            x1, y1, z1 = proj[j]
            x2, y2, z2 = proj[k]
            dx, dy = x1 - x0, y1 - y0
            ex, ey = x2 - x0, y2 - y0
            area = dx * ey - dy * ex
            if abs(area) < 1e-9:
                continue
            lo, hi = math.ceil(min(x0, x1, x2)), math.floor(max(x0, x1, x2))
            ylo, yhi = math.ceil(min(y0, y1, y2)), math.floor(max(y0, y1, y2))
            if lo > hi or ylo > yhi:
                continue
            budget -= (hi - lo + 1) * (yhi - ylo + 1)
            require(
                budget >= 0, "Too much projected overlap for portable rendering. Reduce size or detail"
            )
            dudx, dudy, dvdx, dvdy = ey / area, -ex / area, -dy / area, dx / area
            r, g, b = lit[i]
            ur, ug, ub = lit[j][0] - r, lit[j][1] - g, lit[j][2] - b
            vr, vg, vb = lit[k][0] - r, lit[k][1] - g, lit[k][2] - b
            uz, vz = z1 - z0, z2 - z0
            for y in range(ylo, yhi + 1):
                u = (lo - x0) * dudx + (y - y0) * dudy
                v = (lo - x0) * dvdx + (y - y0) * dvdy
                for px in range(y * size + lo, y * size + hi + 1):
                    if u >= -1e-7 and v >= -1e-7 and u + v <= 1.0000001:
                        z = z0 + u * uz + v * vz
                        if z > depth[px]:
                            depth[px] = z
                            at = 3 * px
                            pixels[at] = int(r + ur * u + vr * v + 0.5)
                            pixels[at + 1] = int(g + ug * u + vg * v + 0.5)
                            pixels[at + 2] = int(b + ub * u + vb * v + 0.5)
                    u += dudx
                    v += dvdx
    return png_rgb(size, pixels)
