# Realix × Forge3D V10

For ChatGPT and Gemini, [read the V10 guide](https://github.com/cityokara53-pixel/forge3d/blob/main/V10.md). Use [Realix sequences](SEQUENCES.md) for variables, repeated blocks, object animation and camera paths. Download the [animated GLB](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.glb) or [generate an MP4 in the browser](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.html?export=mp4). The older interfaces below remain available.

# Realix Studio 0.3

Open **Realix.html** for the standalone editor. No package installation is needed for the browser version. Select the folder in the top bar to try six projects. Drag to orbit, use the Code tab for .rlx and press Space to play. Start with **Cascade** to test physics.

- [Studio guide, syntax and fast native export](bench/guide.md)
- [Blood Browser and Chromium measurements](bench/benchmark.md)
- [AI authoring notes](FOR_AI.md)
- [Editable Atlas camera](bench/scenes/rangefinder.rlx)

## Demo gallery

[Physics video](https://github.com/mehak7080g-collab/realix/blob/a5a88b0f8ca636ebe4569b3d7261a33f637cb0a8/demos/Cascade-Final.mp4) · [4K character video](https://github.com/mehak7080g-collab/realix/blob/a5a88b0f8ca636ebe4569b3d7261a33f637cb0a8/demos/Sentinel-4K.mp4) · [8K orbital video](https://github.com/mehak7080g-collab/realix/blob/a5a88b0f8ca636ebe4569b3d7261a33f637cb0a8/demos/Orbit-8K.mp4) · [Atlas 35 model](https://github.com/mehak7080g-collab/realix/blob/a5a88b0f8ca636ebe4569b3d7261a33f637cb0a8/demos/Atlas-35.glb)

![Realix Studio showing the Atlas 35 camera](https://github.com/mehak7080g-collab/realix/blob/a5a88b0f8ca636ebe4569b3d7261a33f637cb0a8/demos/Realix-Studio.png)

For the latest object, material and physics syntax, use Realix.html or bench/fast.py. To feed a baked model to the Python tools, use node bench/compile.cjs bench/scenes/rangefinder.rlx atlas.r3d. The original Python command set and renderer are included below for compatibility.

---

# Realix 0.2 • Experimental cinematic scene language

An independent scene compiler, surface-of-revolution modeler and ray tracer for short product shots. The core runs without Forge3D, Blender or Three.js. The optional adapter reads Forge3D JSON using the user's portable Python module. No remote calls at runtime.

## First render

Use Linux x86-64, Python 3.10+, GNU Make, g++ with OpenMP, Bash and FFmpeg with libx264. Studio needs OpenGL 3.3 and headless EGL (Mesa or hardware driver). Run inside the extracted folder.

```sh
python3 -m pip install -r requirements.txt
make test
python3 studio.py radio.rlx radio.png
python3 studio.py sentinel.rlx sentinel.mp4 --size 4k
python3 studio.py gravity.rlx gravity.mp4
python3 studio.py macro.rlx rings.mp4 --size 8k
python3 realix.py vessel.rlx --check
./film vessel.rlx still
python3 realix.py vessel.rlx --model
./film pair.rlx
```

Expect vessel.png (1280×720), vessel.r3d and pair.mp4 (640×360 at 24 fps). The video is silent. FFmpeg refuses to overwrite an existing image or movie. The compiler replaces same-stem binary outputs on success. A failed check leaves any previous output unchanged. Check the exit code before consuming a binary. Use trusted local files only. The CLI reads relative paths and has no sandbox.

## AI authoring guide

Return plain .rlx text. Write one command per line with space-separated arguments. Use // for comments. Start from this runnable example.

```
material enamel 056979 0.34 0.21
lathe enamel 0:0 0.56:0.02 0.8:0.7 0.26:1.4 0.28:1.6
camera 30 -60 2
```

* material takes a unique name, six hex RGB digits, metallic 0–1 and roughness 0.03–1.
* lathe revolves at least three radius:height points around Y. Heights strictly increase. A nonzero endpoint leaves that end open. Two smoothing passes precede a 192-segment revolution. All geometry shares one world. The camera automatically frames the combined bounds.
* camera takes starting yaw and sweep in degrees, followed by duration in seconds (1–60). The default is 25 -45 2. A still uses the initial yaw.
* place takes a local .r3d file followed by X Y Z translation and a positive uniform scale. It expands a mesh copy at compile time. Relative paths resolve from the script directory. Filenames cannot contain spaces.
* forge takes one local JSON path. See below.
* quality cinematic and shadows on are optional assertions. Other values fail. Unknown commands fail. There are no switches for low detail or unlit shading. Imported meshes can still be coarse. The checks enforce settings and syntax, not the visual quality of an asset.

Run python3 realix.py scene.rlx --check. Read the JSON errors array, correct each indicated source line and repeat. RLX1001 means unknown command, RLX2001 invalid input, RLX2002 empty scene, RLX2003 scene too large and RLX3001 locked policy. The fix field gives expected syntax. RLX4001 comes from the native reader on stderr. See the asset effect syntax and repair command below.

## Optional Forge3D workflow

Use [Forge3D](https://github.com/cityokara53-pixel/forge3d) with portable/forge3d_ai.py and examples/scout.json available locally. Copy scout.rlx next to your own copy of scout.json or adjust its reference. From the Realix folder with scout.json alongside scout.rlx run

```sh
export PYTHONPATH=/absolute/path/to/forge3d/portable
python3 realix.py scout.rlx --check
./film scout.rlx
```

The adapter uses compile_scene, transform and normals. It requests high quality, raises explicit segment counts to at least the high preset and flattens transforms, normals, base color, metallic, roughness and emission. Coordinates are right-handed, Y up. Materials are opaque and two-sided in the renderer. No UV texture sampling, rigging or GLB parsing. These Python interfaces may change. Tested with portable file SHA256 1ab726fdb18a081c3d4443bf83839eec1019decada8e3768ab18628dfb874794. No Forge3D source or JSON is included.

## Binary layout v1

Little-endian uint32 indices and counts, float32 measurements. An .rbc scene starts with ASCII RLX1 and three camera floats. An .r3d model starts with ASCII R3D1 and omits the camera. Both then store vertex count, triangle count, all vertices (XYZ and normal XYZ), then all triangles (three zero-based indices, linear RGB, metallic, roughness, emission RGB). This format is baked geometry, with no executable instructions. Limit of five million vertices and five million faces. Loading large trusted files still requires enough RAM.

## Geometry and animation

All distances are in metres. The shot is framed from initial bounds. No key light, shadow or geometry detail switches are exposed.

| Syntax | Meaning |
| --- | --- |
| sphere mat x y z rx ry rz | Ellipsoid with positive radii |
| torus mat x y z major minor nx ny nz | Ring with a nonzero axis, major larger than minor |
| box mat x y z width height depth bevel | Six rounded patches. Bevel must be positive and below half the shortest side |
| sweep mat radius x:y:z x:y:z x:y:z x:y:z | Open tube around a cubic Bézier. Ends can be hidden in adjoining parts |
| drop mat x y z radius restitution | A falling ball above Y=0 with bounce factor from 0 to 1 |
| human sentinel wind | One stylized, armored figure. Wind from 0 to 15 |

Radio uses native primitives, with no imported models. Studio integrates gravity, floor impulses and contacts between drop spheres at 288 steps per second. Large speeds can cause tunneling. Drops ignore other geometry. The Sentinel cape uses distance constraints on a 33×33 grid. Hair uses 46 ribbons with anchored roots. Both use damped Verlet integration at 96 steps per second and a simple back plane. Arms, legs and face remain fixed. Intersections are possible.

## Checked asset loading and corrections

Run the following after generating vessel.r3d.

```sh
python3 realix.py safe.rlx --check
```

```
asset vessel edition.r3d fails MissingFile InvalidModel
place @vessel? 0 0 0 1 catch MissingFile vessel.r3d
```

A loader declares both possible failures. Append ? to propagate any uncaught failure as a typed JSON diagnostic. Without ? both failures need a catch and a fallback .r3d path. Failure to load a fallback aborts compilation. Direct place remains valid. Successfully validated model bytes are cached for the current compilation. RLX2101 carries the effect kind. This is a restricted Blood-inspired feature for model loading. There are no general-purpose functions or exception handlers.

Run python3 realix.py bad.rlx --repair to try deterministic spelling corrections and restore locked settings. The compiler validates all changes together and writes a separate bad.fixed.rlx only if validation succeeds. It refuses to overwrite that file. Review suggested changes before use. The repair logic uses no trained model.

## Two renderers

**Studio** uses an original GLSL microfacet shader via ModernGL, a 2048² filtered key shadow map, analytic studio reflections, two rim lights, a procedural floor and tone mapping. Choose hd, 1080, 4k or 8k. The default is 1920×1080. All output is silent, with 24 fps for video. New files are published only after encoding succeeds. RLX5001 rejects extreme exposure or flat frames, RLX5002 flags large average brightness changes between frames and RLX5003 checks scene bounds and visible subject samples. These checks operate on unencoded frames and cannot guarantee realism. They can reject intentional cuts. Reports include the actual graphics driver on stderr. Mesa llvmpipe executes GLSL on CPU. Physical GPU performance has not been tested.

**Native CPU** uses C++ and OpenMP. It builds one bounding volume hierarchy per shot. The renderer samples a thin lens, two jittered lights and up to two stochastic indirect bounces with approximate glossy and cosine-weighted diffuse transport. The result can look grainy. The film script retains the earlier preview resolutions and bypasses Studio checks. Only Studio animates cloth, hair and falling objects. Compilation to .rbc or .r3d freezes their initial geometry. Use the .rlx source to preserve dynamics.

## Limits of this release

This prototype does not provide photorealistic digital humans, facial performance, individual strand scattering, subsurface skin transport, general rigid or soft body simulation, skeletal animation, an interactive editor, distributed rendering or automatic artistic approval. A high pixel count cannot ensure detailed source geometry or natural motion. The Forge3D integration is an optional reader. Forge3D stays separate.
