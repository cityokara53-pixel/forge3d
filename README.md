# Forge3D for ChatGPT and Gemini

Create static 3D assets by writing a download link. The public Forge3D service builds the GLB when the link opens. No Python, app, account, API key or code execution is needed for link generation.

**For the assistant** — If the user has only sent the repository link, ask what to make. Otherwise, design the asset from their request and return a clickable Markdown link labeled **Download NAME.glb**. Use the exact service host below. Do not claim you rendered or tested a model unless you did. No installation steps are needed.

## Ready-made models

- [Amir, a clothed adult character](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/amir.glb) · [1.82 m, cool clothing tint](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/amir.glb?height=1.82&outfit=9fc6ff)
- [Scout, a 95-part robot](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/scout.glb) · [blue version](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/scout.glb?paint=2b64de)
- [Glazed vase](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/vase.glb) · [Push button](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/starter.glb)

Amir is one prepared static mesh character. Change height uniformly from 1.4 to 2.2 metres and multiply the clothing texture by a six-digit outfit tint. White keeps its original colors. There is no automatic generation of new faces or rigs. The other three models support a primary paint color.

## Design a new model

Choose a short filename made from ASCII letters, numbers, underscores or hyphens. Replace NAME and each PART below. Join parts with a tilde. Include the full URL without spaces or newlines.

```text
https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/NAME.glb?p=PART~PART
shape,HEX,x,y,z,width,height,depth
shape,HEX,x,y,z,width,height,depth,detail
shape,HEX,x,y,z,width,height,depth,detail,rx,ry,rz
shape,HEX,x,y,z,width,height,depth,detail,rx,ry,rz,metallic,roughness
```

Each part is centered at x,y,z. Units are metres with Y up and +Z facing forward. Use full dimensions before rotation, a six-digit sRGB hex color without #, decimal numbers, and XYZ rotations in degrees. For metal, try metallic 0.85 and roughness 0.24. Both range from 0 to 1.

| Shape | Code | Optional detail |
| --- | --- | --- |
| Rounded box | b | Edge radius in metres, at most half the smallest dimension |
| Cylinder | c | Edge radius in metres, same limit |
| Ellipsoid or sphere | s | 0 |
| Cone or tapered shade | k | Top diameter divided by base diameter, 0 to 4 |
| Capsule | p | 0. Height must cover the smaller horizontal diameter |
| Ring around Y | t | 0. Height is tube diameter and must be less than half the smaller outer diameter |

**Example** — [Download a seven-part brass and teal desk lamp](https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/lamp.glb?p=c,142e36,0,.04,0,.48,.08,.48,.024~c,d39b51,0,.09,0,.31,.03,.31,.009,0,0,0,.85,.23~c,d39b51,0,.38,0,.058,.6,.058,.003,0,0,0,.85,.23~s,ffefca,0,.71,0,.29,.29,.29~k,146462,0,.83,0,.63,.28,.63,.45~t,dcac65,0,.69,0,.64,.016,.64,0,0,0,0,.84,.24~c,d39b51,0,.986,0,.11,.04,.11,.012,0,0,0,.85,.21)

```text
https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/lamp.glb?p=c,142e36,0,.04,0,.48,.08,.48,.024~c,d39b51,0,.09,0,.31,.03,.31,.009,0,0,0,.85,.23~c,d39b51,0,.38,0,.058,.6,.058,.003,0,0,0,.85,.23~s,ffefca,0,.71,0,.29,.29,.29~k,146462,0,.83,0,.63,.28,.63,.45~t,dcac65,0,.69,0,.64,.016,.64,0,0,0,0,.84,.24~c,d39b51,0,.986,0,.11,.04,.11,.012,0,0,0,.85,.21
```

Design the silhouette first, then add details such as rims, seams, handles and feet. Put the lowest point at Y=0. Leave a small overlap at joins to avoid gaps. Check that contacting parts meet and place repeated features symmetrically. Prefer 8–30 purposeful parts. Keep links under 2,000 characters for chat compatibility. The service accepts up to 96 parts and 7,800 recipe characters subject to geometry limits.

Use only non-sensitive designs in URLs. Browsers and services can log URLs. ChatGPT or Gemini needs to read this README and send a link. If the chat cannot open GitHub, attach [CHAT.md](CHAT.md). Downloading needs an internet connection. Use a GLB viewer to inspect the file.

[HTTP and JavaScript reference](web/README.md) · [Amir sources](examples/Amir.md) · [Character portrait](examples/Amir-portrait.png)

<img src="examples/Amir.png" alt="Studio render of Amir in a dark field jacket and jeans" width="255"> <img src="examples/scout-studio.png" alt="Scout, an original 95-part robot" width="380">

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
