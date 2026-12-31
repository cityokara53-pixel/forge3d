"""Optional adapter for a trusted Forge3D portable installation."""

import json
from pathlib import Path


def read(path):
    import forge3d_ai as forge

    scene = json.loads(Path(path).read_text())
    scene["quality"] = "high"

    def enforce(items):
        for item in items:
            if "segments" in item:
                item["segments"] = max(forge.QUALITIES["high"], item["segments"])
            enforce(item.get("children", []))

    enforce(scene["objects"])
    asset = forge.compile_scene(scene)
    for part in asset.parts:
        mat = asset.materials[part.mat]
        p = mat["pbrMetallicRoughness"]
        surface = (
            *p["baseColorFactor"][:3],
            p["metallicFactor"],
            p["roughnessFactor"],
            *mat["emissiveFactor"],
        )
        yield zip(
            forge.transform(part.world, part.mesh.p),
            forge.normals(part.world, part.mesh.n),
        ), part.mesh.faces, surface
