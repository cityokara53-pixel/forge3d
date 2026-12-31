"""Small tool contracts shared by local AI clients, MCP and the HTTP adapter."""

import json
import os
import re
import tempfile
from pathlib import Path
from time import perf_counter

from .core import OPS, QUALITIES, compile_scene
from .export import encode
from .geometry import SHAPES, Invalid, require
from .preview import MODES, select_renderer

MAX_INPUT = 2_000_000
FORMATS = ("glb", "obj", "stl", "png")


def catalog(solids=True):
    return {
        "purpose": "Make a static 3D asset. All dimensions in metres. Right handed, +Y up, +Z front.",
        "scene": {
            "name": "Button",
            "quality": "standard",
            "materials": {"paint": {"color": "#f37228", "metallic": 0.2, "roughness": 0.32}},
            "objects": [
                {"type": "box", "size": [1, 0.3, 1], "bevel": 0.08, "material": "paint"},
                {
                    "type": "cylinder",
                    "radius": 0.32,
                    "height": 0.2,
                    "position": [0, 0.2, 0],
                    "bevel": 0.04,
                    "material": "#314658",
                },
            ],
        },
        "quality": QUALITIES,
        "object": "type required. Optional name, material (name or #RRGGBB), position [x,y,z], rotation [X,Y,Z] in degrees, scale xyz or scalar > 0, segments 3..128. Scale then rotate XYZ then translate. Centered primitives.",
        "materials": "Map names to #RRGGBB or an object with color, metallic and roughness (0..1), emission (#RRGGBB), double_sided (boolean).",
        "repeat": {"count": 4, "rotation": [0, 90, 0], "offset": [0, 0, 0]},
        "repeat_order": "Copy i rotates around parent origin by i*rotation then adds i*offset. Count includes original.",
        "types": {k: sorted(v[1]) for k, v in SHAPES.items()} | {"group": ["children"]},
        "guidance": [
            "box size is [width,height,depth]. Bevel <= half shortest side. Cylinder and cone vertical, top is top radius. Cylinder bevel only on equal radii.",
            "capsule height includes end caps. Torus around Y, radius to tube center, tube is minor radius.",
            "lathe profile [[radius,y],...] from bottom to top. Begin and end at zero radius for caps. smooth defaults false.",
            "tube path [[x,y,z],...] is a polyline. Use closely spaced points on curves. extrude points [[x,y],...] simple polygon swept along Z by depth.",
            "mesh vertices xyz and faces are arrays of three zero-based indices with outward CCW winding. group children inherit material.",
            "Start at draft, check dimensions, preview from multiple angles, then export high. Reuse geometry with repeat.",
        ],
        "optional_booleans": list(OPS) if solids else [],
        "boolean_rules": "With solid extra, use children of 2–32 closed primitives without materials. Assign one material to the result.",
        "formats": list(FORMATS),
        "render_modes": list(MODES),
        "preview": "Use fast for inspection. For final views choose studio. Python automatically uses portable shading without NumPy and Pillow.",
        "limits": "2 MB input, 4096 nodes, 1M triangles, 12 group levels. PNG supports up to 450k triangles.",
    }


def parse(raw):
    require(isinstance(raw, (str, bytes)) and len(raw) <= MAX_INPUT, "Expected JSON up to 2 MB")
    try:
        return json.loads(raw)
    except (ValueError, RecursionError) as e:
        raise Invalid(f"Invalid JSON: {str(e)[:180]}") from None


def run(
    scene,
    formats=("glb",),
    *,
    stem="asset",
    size=512,
    yaw=28,
    pitch=18,
    mode="standard",
    allow_solids=True,
):
    require(
        isinstance(stem, str) and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}", stem),
        "Use 1–64 letters, digits, underscores or dashes in stem",
    )
    require(
        not re.fullmatch(r"(?i:con|prn|aux|nul|com[1-9]|lpt[1-9])", stem), "Reserved Windows filename"
    )
    require(
        isinstance(formats, (list, tuple))
        and len(formats) <= 4
        and all(f in FORMATS for f in formats),
        "formats must be a list of glb, obj, stl, png",
    )
    start = perf_counter()
    asset = compile_scene(scene, allow_solids=allow_solids)
    report = asset.report()
    files = {}
    for fmt in dict.fromkeys(formats):
        if fmt == "png":
            renderer = select_renderer(mode)
            start_png = perf_counter()
            files[stem + ".png"] = asset.preview(size=size, yaw=yaw, pitch=pitch, mode=renderer)
            report["renderer"] = renderer
            report["render_ms"] = round((perf_counter() - start_png) * 1000, 2)
        else:
            for ext, data in encode(asset, fmt, stem).items():
                files[stem + "." + ext] = data
    report["elapsed_ms"] = round((perf_counter() - start) * 1000, 2)
    report["bytes"] = {k: len(v) for k, v in files.items()}
    return report, files


def write_files(folder, files):
    folder = Path(folder).resolve()
    folder.mkdir(parents=True, exist_ok=True)
    paths = []
    for name, content in files.items():
        dest = folder / name
        require(not dest.is_symlink(), "Refusing symlink destination")
        with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
            path = Path(tmp.name)
            try:
                tmp.write(content)
            except BaseException:
                tmp.close()
                path.unlink(missing_ok=True)
                raise
        try:
            os.replace(path, dest)
        finally:
            path.unlink(missing_ok=True)
        paths.append(str(dest))
    return paths


def job(scene, out="out", formats=("glb",), **opts):
    report, files = run(scene, formats, **opts)
    if files:
        report["files"] = write_files(out, files)
    return report
