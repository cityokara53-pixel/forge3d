"""Register the two functions as Gemini tools. The host controls its own credentials."""

import json

from forge3d.tools import catalog, job, parse, run, write_files


def asset_catalog() -> dict:
    """Read this first to learn the Forge3D scene format and see an example."""
    return catalog()


def make_asset(
    scene_json: str,
    stem: str = "asset",
    fmt: str = "glb",
    mode: str = "standard",
    yaw: float = 28,
    pitch: float = 18,
    size: int = 512,
) -> dict:
    """Build in out/ using a complete JSON scene string. fmt can be check, glb, obj, stl, png or bundle (GLB + PNG + editable JSON). PNG modes are fast, standard, studio or portable. Camera angles are degrees."""
    try:
        scene = parse(scene_json)
        opts = dict(stem=stem, mode=mode, yaw=yaw, pitch=pitch, size=size)
        if fmt == "bundle":
            report, files = run(scene, formats=["glb", "png"], **opts)
            files[stem + ".json"] = json.dumps(scene, indent=2, allow_nan=False).encode()
            report["files"] = write_files("out", files)
            return report
        return job(scene, formats=[] if fmt == "check" else [fmt], **opts)
    except (ValueError, OSError, RecursionError) as e:
        return {"error": str(e)[:400]}
