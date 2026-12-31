# Forge3D agent instructions

For ordinary chats, use Forge3D V3 with Realix 0.3. To get started, design and return a GLB download link using [CHAT.md](CHAT.md). That mode needs no installation or code execution. If the host has Python already, the offline workflow below is also available.

## Offline mode

Create static 3D assets with the Python runtime in this archive. Work without any GUI or network connection. Do not assume Blender or provider keys are installed.

If the host supplies a single forge3d_ai.py file, follow [GEMINI.md](GEMINI.md) or import forge3d_ai directly. This works in any supported Python host with file access.

## In a Python sandbox

Put the supplied ZIP itself on the module path. If the host extracts the ZIP, use the directory containing the forge3d package instead. Substitute the actual archive path and an allowed output directory.

```python
import sys, json
from pathlib import Path
sys.path.insert(0, "/mnt/data/Forge3D-AI.zip")
from forge3d.tools import catalog, job

print(json.dumps(catalog(), indent=2))
destination = Path("/mnt/data/out")
scene = catalog()["scene"]  # replace with a new description of the requested object
print(job(scene, formats=[]))
print(job(scene, out=destination, stem="item", formats=["glb"]))
(destination / "item.json").write_text(json.dumps(scene, indent=2), encoding="utf-8")
```

For a shaded preview call `job(scene, out=destination, stem="front", formats=["png"], yaw=20, pitch=12, size=512, mode="studio")` and inspect the PNG. A rear view at yaw 160 can reveal missing parts. Use another stem so the front view is preserved. Without NumPy and Pillow a built-in renderer returns a portable PNG. Use mode="fast" on a draft for quick iteration. If the preview is too large, still return the GLB.

## Asset design loop

1. Identify proportions, scale, silhouette, symmetry, moving parts and intended material finishes. Use metres and Y up. The front faces positive Z. Read the catalog first.
2. Arrange uniquely named parts in groups. Mix beveled solids, lathe profiles, extruded outlines and swept paths as needed. Detail exposed edges. Use repeat for identical parts. Give PBR materials distinct roughness and metalness.
3. Validate a draft with `formats=[]`. Check bounds and triangle counts. Inspect the intended viewpoints. Correct intersections, disconnected geometry or flipped faces. Validation alone cannot establish visual quality or printability.
4. Choose standard or high quality within the triangle budget. Build the final GLB. For OBJ keep its MTL beside it. For STL, coordinates remain in metres and materials are omitted.
5. Return links to the actual asset, editable JSON and preview when supported. Report the measured triangle count and dimensions. Never claim a tool ran if the environment lacks code execution.

With shell access the equivalent commands are `python forge3d.pyz catalog`, `python forge3d.pyz check scene.json` and `python forge3d.pyz build scene.json --stem item --formats glb`. In a source checkout substitute `python -m forge3d` for `python forge3d.pyz`.
