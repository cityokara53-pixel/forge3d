# Forge3D V10 × Realix

**For ChatGPT and Gemini** — Use the [V10 instructions](https://github.com/cityokara53-pixel/forge3d/blob/main/V10.md). Ask what to make if the request only supplies this URL. Design the requested asset in Realix or choose a preset. Return a clickable GLB URL and an HTML preview. Check the JSON report if tool access permits. For video return an HTML link with `export=mp4` and explain that the browser encodes it. Never include secrets in a link.

[Public API](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/) · [Animated human](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/amir.glb?motion=wave) · [HD portrait](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/amir.html?hd=1&camera=portrait) · [Rainy city](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/metropolis.html?weather=rain&sky=night) · [MP4 export](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.html?export=mp4) · [Offline and local tools](V10.md#run-without-the-hosted-service)

The public workflow requires a browser, with WebGL 2 for previews and H.264 WebCodecs for MP4. No Python installation is needed. See [V10 scope and limits](V10.md#release-boundary). Earlier routes and tools remain available below.

---

# Forge3D in Gemini

For ordinary chats use [Forge3D V10](V10.md). That mode needs no installation or code execution. If the host has Python already, the offline workflow below is also available.

## Offline mode

Use this tool for static 3D assets. Start by checking what the host can actually run. A Python 3.10+ runtime with access to the uploaded file is enough. You do not need Blender, a GPU, an API key or pip for local mesh export and portable PNG inspection.

## One file

If the host exposes the provided forge3d_ai.py as a local file, add its parent directory to sys.path. Use its actual path. In a checkout it is in portable/. If the host provides a configured tool instead, call asset_catalog and make_asset using the same arguments below.

```python
import json, sys
from pathlib import Path

module_path = Path("portable/forge3d_ai.py").resolve()
sys.path.insert(0, str(module_path.parent))
import forge3d_ai as f

print(f.asset_catalog())
scene = f.asset_catalog()["scene"]  # replace the demo with the requested design
spec = json.dumps(scene)
print(f.make_asset(spec, fmt="check"))
print(f.make_asset(spec, "front", fmt="png", mode="fast", size=320, yaw=24, pitch=12))
print(f.make_asset(spec, "back", fmt="png", mode="fast", size=320, yaw=155, pitch=18))
```

Inspect both images if the host can view them. Correct floating parts, visible gaps, asymmetry, clipping and proportions. Set a sensible triangle budget. Use small bevels and distinct roughness on different finishes. Name parts, use groups for local transforms and repeat for matching details. Build the deliverable from the corrected scene.

```python
scene["quality"] = "high"
spec = json.dumps(scene)
result = f.make_asset(spec, "item", fmt="bundle", mode="studio", size=512)
print(result)
```

The bundle writes out/item.glb, out/item.png and out/item.json. Return links to the actual files if the host supports attachments. Include size, triangle count and the returned renderer label. If a large scene exceeds preview limits, build GLB separately and use a lower-detail copy for inspection. Never claim a preview of that copy shows the full-resolution mesh.

## Other environments

- To select a writable folder, call `f.job(scene, out=folder, formats=["glb", "png"], mode="studio")`. Save the scene JSON alongside it.
- Without disk writes, call `report, files = f.run(scene, ["glb","png"])`. The host can send the bytes in files as attachments.
- With no NumPy or Pillow, automatic fallback uses a portable shaded PNG. The same JSON still produces the same GLB. Use simple primitives instead of optional solid operations when Manifold is unavailable.
- For Gemini CLI with MCP, call asset_catalog, check_asset and preview_asset before build_asset. Use revise_asset for named changes. The server saves output on the host.
- With no code execution, tool access or file access, supply a complete scene JSON and explain what the host still needs. Do not invent a download, test result or render.
