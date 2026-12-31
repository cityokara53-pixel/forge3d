# V1 compatibility service

Start with [Forge3D V3](V3.md) for Realix.

For ChatGPT or Gemini with ordinary chat access, follow [the download link guide](V1-chat.md). The HTTP service returns GLB bytes directly. The root provides a machine-readable description.

## Web endpoints

- GET [/](https://forge3d-assets.vec-studio-7376.chatgpt.site/) returns JSON instructions.
- GET `/v1/NAME.glb?p=...` compiles the compact recipe. Omit p for a named preset. On generated shapes, optional `quality` accepts draft, standard and high (default).
- GET `/v1/amir.glb` loads a fixed, versioned [CC0-based character](../examples/Amir.md) from GitHub. Optional height and outfit parameters adjust scale and clothing tint. If GitHub is unreachable, the server returns HTTP 502.
- POST `/v1/NAME.glb` accepts a JSON scene up to 96 KiB. The response is a binary GLB with separate nodes, reusable indexed meshes, UVs, normals and PBR materials. Pass application/json and a simple 1–48 character ASCII filename stem.
- Unsupported requests return JSON errors. Keep proprietary or personal data out of public requests.

From a terminal in this repository, test a complete JSON scene with

```sh
curl --fail --header 'Content-Type: application/json' --data-binary @examples/scout.json 'https://forge3d-assets.vec-studio-7376.chatgpt.site/v1/robot.glb' --output robot.glb
```

### Web scene format

See [Scout](../examples/scout.json), [Tide](../examples/vase.json) and [Starter](../examples/starter.json). POST supports box, sphere, capsule, cylinder, cone, torus, lathe and nested group objects. Use metres, Y up, centered primitives and degrees for XYZ rotation. Materials take #RRGGBB color, roughness, metallic and optional emission. Repeats support offset and rotation about the parent origin. For the lathe, specify an ordered array of [radius,y] points from the bottom up and optional smooth shading. Cap the ends with radius zero.

This endpoint implements a subset of the local engine. Mesh imports, CSG, sweeps, extrusion, unit conversion, PNG rendering and OBJ/STL export are outside that subset. Unrecognized properties can be ignored, so check the generated asset. Up to 80 segments per part, 100 copies per repeat, 12 levels of nodes, 398 nodes total, 155,000 unique vertices and 750,000 instanced triangles are allowed. Use lower quality or fewer distinct dimensions for heavy scenes.

## Source and local tests

Use Node 22.12 or newer for the following developer commands. No package installation is required.

```sh
node --test web/test.mjs
node web/build.mjs worker.mjs
```

The build produces one self-contained Worker ES module with a default fetch handler. The JS geometry compiler works on its own in a browser, agent sandbox or Node. The character endpoint needs network access to the pinned GitHub model. The tests use the checked-in copy without making a network request.

```js
import { generate } from './web/mesh.mjs';
import { recipe } from './web/links.mjs';
const bytes = generate(recipe('Marble', 's,45afbf,0,.5,0,1,1,1'));
// bytes is a Uint8Array containing the complete GLB
```

This repository also has a separate local Python runtime. The CLI benchmark in the main README measures that runtime. It does not measure web latency, general rendering speed or the time to author a character.
