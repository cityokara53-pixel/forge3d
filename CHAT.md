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
