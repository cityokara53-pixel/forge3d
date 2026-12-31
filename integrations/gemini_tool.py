"""Register make_asset as a Gemini Python SDK function. No credentials are read here."""

from forge3d.tools import catalog, job, parse


def asset_catalog() -> dict:
    """Read this first to learn the Forge3D scene format and see an example."""
    return catalog()


def make_asset(scene_json: str, stem: str = "asset", fmt: str = "glb") -> dict:
    """Build a static 3D asset in the local out directory. Supply a complete JSON string and a unique filename stem. Use glb, obj, stl or png."""
    try:
        return job(parse(scene_json), stem=stem, formats=[fmt])
    except (ValueError, OSError, RecursionError) as e:
        return {"error": str(e)[:400]}
