# Forge3D V10 × Realix

**For ChatGPT and Gemini** — Use the [V10 instructions](https://github.com/cityokara53-pixel/forge3d/blob/main/V10.md). Ask what to make if the request only supplies this URL. Design the requested asset in Realix or choose a preset. Return a clickable GLB URL and an HTML preview. Check the JSON report if tool access permits. For video return an HTML link with `export=mp4` and explain that the browser encodes it. Never include secrets in a link.

[Public API](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/) · [Animated human](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/amir.glb?motion=wave) · [HD portrait](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/amir.html?hd=1&camera=portrait) · [Rainy city](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/metropolis.html?weather=rain&sky=night) · [MP4 export](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.html?export=mp4) · [Offline and local tools](V10.md#run-without-the-hosted-service)

The public workflow requires a browser, with WebGL 2 for previews and H.264 WebCodecs for MP4. No Python installation is needed. See [V10 scope and limits](V10.md#release-boundary). Earlier routes and tools remain available below.

---

# Forge3D V3 × Realix

An AI assistant can design a 3D asset by writing a link. Forge3D runs Realix 0.3 on demand and returns a GLB. No local Python, Blender, packages, login or API key are needed to use the public links.

**For ChatGPT and Gemini** — If you have only the repository URL, ask what to create. For a described asset, return a clickable Markdown download link with the exact host below. Include a preview link when available. If your tools can fetch the JSON check, inspect it and fix errors first. Say when a link has not been tested. Never include sensitive data in public URLs.

**Example prompt** — Read https://github.com/cityokara53-pixel/forge3d and build a copper motor. Give me the GLB and a three-angle PNG using V3.

## Choose a starting model

| Model | Working links |
| --- | --- |
| Amir | [Rigged GLB](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/amir.glb) · [HD character with stubble](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/amir.glb?hd=1&pose=greet&smile=.4) · [HD mesh report](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/amir.json?hd=1) |
| Transport | [Car](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/car.glb) · [Orange car](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/car.glb?paint=Paint,ee6600) · [Bicycle](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/bike.glb) |
| Machines | [Motor](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/motor.glb?time=1) · [Camera](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/rangefinder.glb) · [Radio](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/radio.glb) |
| Architecture | [House](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/house.glb) · [City](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/city.glb) · [Furnished room with a 4K wood map](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/room.glb?texture=wood,wood) |
| Environment | [Trees](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/grove.glb) · [Custom height map](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/terrain.glb?map=00000~02420~04f40~02420~00000) |
| More Realix scenes | [Desk](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/desk.glb) · [Kinetic](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/kinetic.glb?time=1) · [Marbles](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/marble.glb?time=.3) · [Tower](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/tower.glb) |

## Make a custom asset

Write Realix lines using commas between tokens and a tilde between lines. Use ASCII names, six hex digits without #, metres, Y up, +Z front. Use a filename of 1–48 letters, digits, underscores or hyphens. Keep links short enough for the chat client. The server accepts 8,192 characters overall.

```text
https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/NAME.glb?rlx=material,M,178576,.4,.25~box,M,0,.5,0,1,1,1,.08
```

Replace the example commands with a design. Declare each material first. Use one of these forms per line.

```text
material,NAME,RRGGBB,metallic,roughness
box,NAME,x,y,z,width,height,depth,bevel
sphere,NAME,x,y,z,radiusX,radiusY,radiusZ
cylinder,NAME,x,y,z,radius,height,48,bevel
torus,NAME,x,y,z,majorRadius,tubeRadius,0,1,0
turn,NAME,x,y,z,y,0:0,.3:0,.36:.5,.22:.8,0:.8
array,4,.3,0,0,box,NAME,0,.1,0,.2,.2,.2,.02
```

Use positive bevels strictly below half the smallest dimension. Metal is 0–1, roughness .03–1. Use object blocks for local transforms, radial patterns and physics. Complex designs can be sent as plain text Realix through POST. No code execution is granted to a chat just by sending this link. If GitHub reading is unavailable, paste or attach this guide.

## Inspect, edit and render

Keep the query and change the extension. For example, [inspect the car](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/car.json), [read its Realix](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/car.rlx), [trace three angles](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/car.png?views=3) or [request a 4K WebGL frame](https://forge3d-assets.vec-studio-7376.chatgpt.site/v3/car.html?quality=4k). Use & between additional options.

- **.json** reports dimensions via bounds, parts, names, triangle counts and repairs. Use fix=1 to clamp invalid plain box bevels. The compiler drops zero-area triangles. This does not certify topology or appearance.
- **.glb** downloads PBR geometry. Choose paint=Material,ff7733 or edit=Object,move,0,.2,0. Move is relative. Rotate and scale set XYZ values. Repeat parameters to change several parts. Use time=.5 to sample physics in seconds. For one material add texture=Material,wood or choose fabric or brushed. These are tiling procedural 4096² maps.
- **.png** traces a small CPU inspection frame with shadows and one reflective bounce. Use angle=30 or views=3. Up to 100,000 triangles, so use .html for large scenes. PNG inspection approximates materials and omits labels.
- **.html** automatically renders a frame on WebGL 2 without editor controls. Use quality=4k for 3840 × 2160 and save=1 to request a PNG download. Browser support and download policy apply.
- **.rlx** returns editable source. POST a revised scene to the same GLB or PNG route. This edits recipes, not arbitrary uploaded meshes.
- **Amir** supports .glb and .json only. Optional settings include hd=1, height=1.83, width=1.05, hair=short|cropped|bald, beard=0 on HD, pose=stand|walk|greet, turn=-20, smile=.4, age=40, outfit=adcaff and boots=c1b3a5. Use rig=0 with a neutral pose for a static mesh. Skin, haircolor and eyes are multiplicative tints. Age 21–65 changes roughness and cheek shape slightly. This is one prepared adult identity with approximate joint weights and static poses. There is no motion clip or general-purpose human synthesis.
- **Image input** accepts a hex height grid using map=000~0f0~000. A tool-enabled assistant can POST an 8-bit, non-interlaced RGB, RGBA or grayscale PNG up to 2048 pixels per side and 4 MiB. Luminance controls depth. Output is an open relief, not reconstruction of an unseen back. A chat without upload tools can approximate a reference with Realix shapes or a grid.

A browser and internet access are needed to download. URL-based designs can appear in logs. The public service is headless. It accepts requests from any client and does not authenticate the caller as AI.

## Merged source

[Realix source and provenance](realix/MERGE.md) · [Realix syntax](realix/bench/guide.md) · [V3 implementation and limits](web/V3.md) · [Agent handoff](CHAT.md) · [Amir HD sources](examples/amir-hd/README.md)

![Three-angle traced inspection of the car](examples/v3-car.png)

## Legacy V1 and local tools

Existing /v1/ links remain supported. Use [the compact V1 grammar](web/V1-chat.md) for Scout, the vase, the button and box-based recipes. V1 scenes use their own syntax.

## Optional local runtime

Use the Python engine for offline generation, PNG inspection, extra geometry operations, MCP or OBJ and STL output. The core runs on Python 3.10+ with the standard library, without a display, GPU, model key or Blender installation.

[Standalone Python file](portable/forge3d_ai.py) · [Gemini instructions](GEMINI.md) · [Agent instructions](FOR_AI.md) · [Example scenes](examples/) · [Benchmark samples](benchmarks/linux.json)

### In a Python-enabled chat

Supply [forge3d_ai.py](https://raw.githubusercontent.com/cityokara53-pixel/forge3d/main/portable/forge3d_ai.py) and describe the desired asset. The host must expose the file to Python 3.10+ or provide a tool integration. The [Gemini guide](GEMINI.md) includes examples for a code sandbox, an MCP client and a host that only supports in-memory results.

```python
import json
import forge3d_ai as f

scene = f.asset_catalog()["scene"]
print(f.make_asset(json.dumps(scene), "demo", fmt="bundle", mode="studio"))
```

The bundle writes a GLB, PNG and editable JSON in out/. With no third-party packages the renderer automatically switches to portable mode. The GLB stays the same. Rebuild the standalone file from source with `python scripts/standalone.py`.

## Local quick start

In this source folder use Python 3.10 or newer. Substitute the Python launcher on the host, for example `py -3` on Windows or `python3` on Linux and macOS.

```sh
python -m forge3d catalog
python -m forge3d check examples/scout.json
python -m forge3d build examples/scout.json --out out --stem scout --formats glb obj stl
```

Each command prints one JSON response. A failed build returns exit code 1 and an error. Input defaults to stdin. GLB stores grouped nodes, shared geometry, normals, UVs and PBR materials. OBJ writes a companion MTL. STL stores triangles in metre coordinates without unit metadata. Check unit conversion in a slicer.

To make a single portable Python application, run `python scripts/bundle.py`. Then use `python dist/forge3d.pyz catalog`. To install the optional features into a dedicated Python environment, run the following from this directory.

```sh
python -m pip install ".[preview,solid,mcp,api]"
python -m forge3d build examples/bracket.json --formats glb png --stem bracket
python -m forge3d build examples/scout.json --formats png --stem scout --size 620 --yaw 24 --pitch 12
```

The portable preview uses the Python standard library for depth testing, vertex shading and PNG encoding. The preview extra uses NumPy and Pillow for an orthographic CPU rasterizer with interpolated normals, studio shading and approximate screen-space occlusion. Use it to inspect shape and placement. Lighting and the ground are only in the preview. The solid extra uses Manifold for union, intersection and difference.

### Preview modes

Use `--mode fast` for layout and `--mode studio` for final inspection. The mode controls PNG shading. The scene quality controls mesh resolution independently. Each PNG report includes the actual renderer and render_ms.

| Mode | Shading | 512 × 512 median |
| --- | --- | ---: |
| fast | Native resolution, six occlusion samples | 0.70 s |
| standard | Supersampling up to 768 px and 24 occlusion samples | 2.52 s |
| studio | Supersampling up to 768 px, 48 samples, projected ground shadow and contact shading | 2.22 s |
| portable | Standard library only, vertex lighting and a depth buffer | 1.38 s |

These are [five warm runs](benchmarks/render-linux.json) per mode on the standard Scout model on a shared Linux CPU. Timings include PNG encoding and exclude model construction, installation, imports and file I/O. Individual runs varied. Studio performs more work than standard even though its median happened to be lower in this run. Reproduce using `python benchmarks/render.py`. The Blender comparison below measures GLB creation only.

The image above uses [Scout](examples/scout.json) with quality changed to high, 186,360 triangles and a 768 px studio preview at yaw 24 and pitch 12. The standard scene has 54,072 triangles.

## Agent interfaces

| Host | Integration |
| --- | --- |
| Chat with Python execution and uploaded files | Supply the AI ZIP and ask the agent to read [FOR_AI.md](FOR_AI.md). It can import the package straight from the ZIP using Python's module search path. |
| Shell agent | Run `catalog` first. Use `check` before `build`, or keep a process open with `batch`. |
| Python agent | Import `compile_scene` for in-memory results or `forge3d.tools.job` to write files. |
| Local MCP client including Gemini CLI | Install the mcp extra and use [the stdio configuration](integrations/mcp.json). Replace python with the full interpreter path and out with a dedicated absolute output directory. |
| Gemini Python SDK | Install this project, then register the two functions in [gemini_tool.py](integrations/gemini_tool.py) as tools. The host runs them and supplies the resulting files. |
| Custom GPT Actions | Use the authenticated HTTP adapter described below. |

A model needs a host that can execute Python or invoke an attached tool. A text-only chat can generate the JSON for a separate agent to run. Forge3D does not contain a language model or make model API calls.

### Example scene

```json
{
  "name": "Hub",
  "quality": "standard",
  "materials": {
    "coat": {"color": "#037D85", "roughness": 0.32},
    "steel": {"color": "#B8C8D2", "metallic": 0.85}
  },
  "objects": [
    {"type":"cylinder","name":"Base","radius":0.6,"height":0.16,"bevel":0.04,"material":"coat"},
    {"type":"cylinder","name":"Bolt","radius":0.044,"height":0.055,"position":[0.45,0.09,0],
     "segments":6,"material":"steel","repeat":{"count":8,"rotation":[0,45,0]}}
  ]
}
```

Use right-handed coordinates, metres, Y up and positive Z forward. Object transforms apply scale, XYZ rotation in degrees and translation in that order. Repeat rotates each copy about the parent origin and then adds its offset. Groups pass their material to children unless overridden. A node's segments setting overrides the draft, standard or high quality default for that shape.

| Shape | Fields |
| --- | --- |
| box | size [width, height, depth], bevel |
| sphere, capsule | radius, capsule height including end caps |
| cylinder, cone | radius, height, top radius via top, cylinder bevel for equal radii |
| torus | radius to tube center, tube radius via tube |
| lathe | profile of [radius, y] points in order, optional smooth |
| tube | path of 3D points, radius |
| extrude | simple polygon of XY points, depth along Z |
| mesh | vertices and zero-based triangular faces with outward counterclockwise winding |
| group | children, optional inherited material and transform |
| union, difference, intersection | 2–32 closed primitive children and one result material, requires solid extra |

Use `python -m forge3d catalog` for the exact keys. [Tide](examples/vase.json) demonstrates a hollow lathe profile. [Scout](examples/scout.json) uses nested parts and [Mount](examples/bracket.json) demonstrates subtraction. Keep the JSON as the editable source.

### Python and batch jobs

```python
from forge3d import compile_scene
from forge3d.tools import job

scene = {"objects": [{"name": "Shell", "type": "box", "bevel": 0.08}]}
asset = compile_scene(scene)
print(asset.report())
glb_bytes = asset.export("glb")["glb"]
paths = job(scene, out="out", stem="shell", formats=["glb"])["files"]
```

Run `python -m forge3d batch --out out` and send one JSON object per line on stdin. Each line gets one flushed response, including invalid scenes. Choose different stems to keep different outputs.

```json
{"scene":{"objects":[{"type":"sphere"}]},"stem":"orb","formats":["glb"]}
```

### MCP and Gemini

`python -m forge3d mcp --out out` starts a stdio server. Give each client a separate working directory. Tools can replace files with the same stem. A build saves the editable JSON alongside the model. Named edits operate on the most recent successful build in that process.

| Tool | Purpose |
| --- | --- |
| asset_catalog | Get the JSON language, recommendations and a starter scene |
| check_asset | Validate and report counts, size and bounds |
| preview_asset | Return a PNG using the selected mode or portable fallback |
| build_asset | Write a GLB, OBJ or STL and the scene source |
| revise_asset | Change uniquely named source objects and rebuild |

Example revision arguments are `{"edits":[{"name":"Helmet","set":{"material":"#1670C5"}}]}`. An edit on a repeated source changes all its copies.

With the Gemini Python SDK, supply these tools in the host's generation configuration. Let the host handle its provider credentials, model choice and file delivery.

```python
from google.genai import types
from integrations.gemini_tool import asset_catalog, make_asset
config = types.GenerateContentConfig(tools=[asset_catalog, make_asset])
```

### GPT Actions

Install the api and preview extras. Set FORGE3D_TOKEN in the server environment to a random secret of at least 24 ASCII characters. Run `python -m forge3d api --port 8097`. The service listens on loopback. GET /catalog and POST /build require Bearer authentication. GET /openapi.json returns the schema. The build request accepts scene_json as a serialized JSON string, format as glb, obj, stl or png and an optional preview mode. The response includes inline base64 files in openaiFileResponse.

For a custom GPT, provide a reachable HTTPS reverse proxy with request limits, timeouts and resource isolation. Run `python scripts/actions_schema.py https://your-host.example` with the real HTTPS base URL, import dist/actions.json into Actions, and configure its Bearer secret privately. Do not put secrets in the schema, chat or repository. No public service is deployed by these commands. The HTTP adapter disables boolean operations, limits inline files to 7 MB combined and processes one build at a time. Client limits can be smaller.

## Performance

Linux x86-64, Python 3.12.14 and Blender 4.3.2, median of five runs on one cloud machine. Both programs generated a 10 × 10 grid of linked 32 × 16 UV spheres with one shared mesh, 96,000 instanced triangles, normals, UVs and a white material, then exported one GLB.

| Measurement | Forge3D | Blender | Blender time / Forge3D time |
| --- | ---: | ---: | ---: |
| Fresh process including startup and exit | 80.46 ms | 2,923.49 ms | 36.33× |
| Rebuild in a running process | 8.56 ms | 108.86 ms | 12.72× |

This is one synthetic repeated-geometry workload. It does not predict rendering, sculpting, complex meshes, other machines or other Blender versions. The GLBs were 34,936 and 30,716 bytes respectively. The benchmark warms filesystem caches, alternates startup order and verifies the instance count, shared mesh, triangle count and attributes. It includes Blender scene cleanup for in-process rebuilds. Reproduce it with `python benchmarks/compare.py` and Blender on PATH or set the BLENDER environment variable. The script uses a fresh background Blender process with factory settings. [Raw samples](benchmarks/linux.json)

## Scope and checks

Static asset generation only. No rigging, animation, sculpting, automatic texture generation, imported scene editing or GUI. Primitive UVs can overlap. Validate user-supplied mesh topology, lathe profiles and path intersections before manufacturing. Boolean results have flat shading. A successful check reports geometry metrics and validates supported fields, without certifying printability.

The CLI accepts up to 2 MB per scene, 4,096 nodes, 1 million triangles and 1.5 million vertices. Preview has a 450,000 triangle limit. Use isolated output directories, trusted inputs and OS-level resource limits for hosted workloads. The JSON language has no file references or code evaluation.

Build an uploadable ZIP with `python scripts/pack.py`. Run `python -m unittest discover -s tests -v`. Tests for unavailable extras skip automatically. The CI configuration includes Windows, macOS and Linux. The recorded benchmark and development tests ran on Linux.
