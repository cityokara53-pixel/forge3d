"""Compile a finite, declarative asset tree. No script evaluation or file references."""

import json
import re
from dataclasses import dataclass, field
from math import cos, radians, sin

from .geometry import SHAPES, Invalid, Mesh, integer, mul, norm, number, require, vector

IDENTITY = ((1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 1.0, 0.0))
QUALITIES = {"draft": 16, "standard": 32, "high": 64}
COMMON = {"type", "name", "material", "position", "rotation", "scale", "repeat", "segments"}
OPS = ("union", "difference", "intersection")


def fields(d, valid):
    require(isinstance(d, dict), "Expected a JSON object")
    extra = set(d) - set(valid)
    require(not extra, "Unknown field(s): " + ", ".join(map(str, extra)))


def label(name):
    require(
        isinstance(name, str) and 1 <= len(name) <= 80 and name.isprintable(),
        "Use a printable name up to 80 characters",
    )
    return name


def frame(angles, position=(0, 0, 0), scale=(1, 1, 1)):
    x, y, z = map(radians, angles)
    a, b, c = cos(x), cos(y), cos(z)
    d, e, f = sin(x), sin(y), sin(z)
    rows = (
        (b * c, d * e * c - a * f, a * e * c + d * f),
        (b * f, d * e * f + a * c, a * e * f - d * c),
        (-e, b * d, b * a),
    )
    return tuple(
        (r[0] * scale[0], r[1] * scale[1], r[2] * scale[2], p) for r, p in zip(rows, position)
    )


def compose(a, b):
    return tuple(
        tuple(x * b[0][j] + y * b[1][j] + z * b[2][j] + (p if j == 3 else 0) for j in range(4))
        for x, y, z, p in a
    )


def transform(matrix, points):
    (a, b, c, d), (e, f, g, h), (i, j, k, l) = matrix
    return [
        (a * x + b * y + c * z + d, e * x + f * y + g * z + h, i * x + j * y + k * z + l)
        for x, y, z in points
    ]


def normals(matrix, vecs):
    # Inverse transpose up to a positive scalar, from column cofactors.
    from .geometry import cross

    a, b, c = list(zip(*matrix))[:3]
    co = tuple((*r, 0) for r in zip(cross(b, c), cross(c, a), cross(a, b)))
    return [norm(v) for v in transform(co, vecs)]


def linear(s):
    require(isinstance(s, str) and re.fullmatch("#[a-fA-F0-9]{6}", s), "Use a #RRGGBB color")

    def channel(i):
        v = int(s[i : i + 2], 16) / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    return [channel(i) for i in (1, 3, 5)]


def material(d):
    if isinstance(d, str):
        d = {"color": d}
    fields(d, ("color", "metallic", "roughness", "emission", "double_sided"))
    require(type(d.get("double_sided", False)) is bool, "double_sided must be boolean")
    return {
        "pbrMetallicRoughness": {
            "baseColorFactor": [*linear(d.get("color", "#ccd2db")), 1.0],
            "metallicFactor": number(d.get("metallic", 0), "metallic", 0, 1),
            "roughnessFactor": number(d.get("roughness", 0.4), "roughness", 0, 1),
        },
        "emissiveFactor": linear(d.get("emission", "#000000")),
        "doubleSided": d.get("double_sided", False),
    }


@dataclass
class Part:
    name: str
    local: tuple
    world: tuple
    mesh: Mesh | None = None
    mat: str | None = None
    children: list = field(default_factory=list)


@dataclass
class Asset:
    name: str
    materials: dict
    roots: list = field(default_factory=list)
    parts: list = field(default_factory=list)
    triangles: int = 0
    vertices: int = 0
    count: int = 0
    _bounds: tuple | None = None

    def bounds(self):
        if not self._bounds:
            low = [float("inf")] * 3
            high = [-float("inf")] * 3
            # Translated instances share the same oriented bounds.
            oriented = {}
            for part in self.parts:
                basis = tuple((*row[:3], 0.0) for row in part.world)
                key = (id(part.mesh), basis)
                if key not in oriented:
                    p = part.mesh.p if basis == IDENTITY else transform(basis, part.mesh.p)
                    oriented[key] = [(min(v), max(v)) for v in zip(*p)]
                for i, (small, large) in enumerate(oriented[key]):
                    shift = part.world[i][3]
                    low[i] = min(low[i], small + shift)
                    high[i] = max(high[i], large + shift)
            self._bounds = (low, high)
        return self._bounds

    def report(self):
        lo, hi = self.bounds()
        return {
            "name": self.name,
            "parts": len(self.parts),
            "unique_geometries": len({id(p.mesh) for p in self.parts}),
            "vertices": self.vertices,
            "triangles": self.triangles,
            "bounds": {"min": lo, "max": hi},
            "size": [b - a for a, b in zip(lo, hi)],
            "materials": sorted({p.mat for p in self.parts}),
            "units": "m",
            "up": "Y",
        }

    def export(self, fmt="glb"):
        from .export import encode

        return encode(self, fmt)

    def preview(self, **opts):
        from .preview import render

        return render(self, **opts)


def boolean(d, segments):
    try:
        import manifold3d as mf
        import numpy as np
    except ImportError:
        raise Invalid(
            "Boolean operations need the solid extra: pip install manifold3d numpy"
        ) from None
    children = d.get("children")
    require(
        isinstance(children, list) and 2 <= len(children) <= 32, "Boolean needs 2–32 solid operands"
    )
    for child in children:
        require(
            isinstance(child, dict)
            and isinstance(child.get("type"), str)
            and child["type"] in SHAPES
            and "repeat" not in child,
            "Use simple, unrepeated solids as boolean operands",
        )
        require("material" not in child, "Set material on the boolean result")
    operands = compile_scene({"objects": children}, default_segments=segments)
    require(operands.triangles <= 100000, "Boolean exceeds 100000 input triangles")
    items = []
    for part in operands.parts:
        data = mf.Mesh(
            np.asarray(transform(part.world, part.mesh.p), dtype=np.float32),
            np.asarray(part.mesh.faces, dtype=np.uint32),
        )
        data.merge()
        solid = mf.Manifold(data)
        require(
            solid.status() == mf.Error.NoError and solid.volume() > 0,
            "Each operand must be a closed, outward-facing solid",
        )
        items.append(solid)
    operation = dict(zip(OPS, [mf.OpType.Add, mf.OpType.Subtract, mf.OpType.Intersect]))[d["type"]]
    result = mf.Manifold.batch_boolean(items, operation)
    require(
        result.status() == mf.Error.NoError and not result.is_empty(),
        "Boolean produced an empty or invalid solid",
    )
    require(result.num_tri() <= 100000, "Boolean output exceeds 100000 triangles")
    raw = result.to_mesh()
    ps = raw.vert_properties[:, :3].tolist()
    m = Mesh()
    for a, b, c in raw.tri_verts:
        m.triangle(ps[a], ps[b], ps[c])
    return m


def compile_scene(scene, *, default_segments=None, allow_solids=True):
    fields(scene, ("name", "quality", "objects", "materials"))
    quality = scene.get("quality", "standard")
    require(
        isinstance(quality, str) and quality in QUALITIES, "quality must be draft, standard or high"
    )
    default_segments = default_segments or QUALITIES[quality]
    mats = scene.get("materials", {})
    require(isinstance(mats, dict) and len(mats) <= 256, "materials must be a map of up to 256 names")
    materials = {label(k): material(v) for k, v in mats.items()}
    asset = Asset(label(scene.get("name", "Asset")), materials)
    cache = {}

    def build(items, parent, depth, inherited):
        require(isinstance(items, list) and len(items) > 0, "Expected a nonempty list of objects")
        require(depth <= 12, "Group nesting exceeds 12")
        result = []
        for index, d in enumerate(items):
            try:
                require(isinstance(d, dict), "Expected an object")
                kind = d.get("type")
                require(
                    isinstance(kind, str) and (kind in SHAPES or kind in OPS or kind == "group"),
                    f"Unsupported type {str(kind)[:60]}. See the catalog",
                )
                extra = SHAPES[kind][1] if kind in SHAPES else {"children"}
                fields(d, COMMON | extra)
                name = label(d.get("name", f"{kind}_{index + 1}"))
                mat = label(d.get("material", inherited))
                if mat not in materials:
                    require(mat.startswith("#"), f"Undefined material {mat}")
                    materials[mat] = material(mat)
                seg = integer(d.get("segments", default_segments), "segments", 3, 128)
                pos = vector(d.get("position", [0] * 3), "position")
                rot = vector(d.get("rotation", [0] * 3), "rotation")
                scale = d.get("scale", 1)
                scale = vector(
                    [scale] * 3 if type(scale) in (int, float) else scale,
                    "scale",
                    low=0.0001,
                    high=1000,
                )
                local = frame(rot, pos, scale)
                rep = d.get("repeat", {})
                fields(rep, ("count", "offset", "rotation"))
                count = integer(rep.get("count", 1), "count", 1, 512)
                offset = vector(rep.get("offset", [0] * 3), "offset")
                spin = vector(rep.get("rotation", [0] * 3), "repeat.rotation")
                geo = None
                if kind != "group":
                    key = (
                        kind,
                        seg,
                        json.dumps(
                            {k: d[k] for k in extra if k in d}, sort_keys=True, separators=(",", ":")
                        ),
                    )
                    if key not in cache:
                        if kind in OPS:
                            require(allow_solids, "Boolean operations disabled on this endpoint")
                            cache[key] = boolean(d, seg)
                        else:
                            cache[key] = SHAPES[kind][0](d, seg)
                    geo = cache[key]
                    asset.triangles += count * len(geo.faces)
                    asset.vertices += count * len(geo.p)
                    require(
                        asset.triangles <= 1000000 and asset.vertices <= 1500000,
                        "Scene exceeds triangle or vertex limit. Reduce segments or repeats",
                    )
                for i in range(count):
                    asset.count += 1
                    require(asset.count <= 4096, "Scene exceeds 4096 nodes")
                    matrix = compose(frame(mul(spin, i), mul(offset, i)), local) if i else local
                    world = compose(parent, matrix)
                    require(
                        all(abs(x) < 1e8 for row in world for x in row),
                        "Transform exceeds scene range",
                    )
                    part = Part(name + (f"_{i + 1}" if count > 1 else ""), matrix, world, geo, mat)
                    if geo is not None:
                        asset.parts.append(part)
                    else:
                        part.children = build(d.get("children"), world, depth + 1, mat)
                    result.append(part)
            except Invalid as err:
                raise Invalid(f"objects[{index}] / {err}") from None
        return result

    asset.roots = build(scene.get("objects"), IDENTITY, 0, "#ccd2db")
    return asset
