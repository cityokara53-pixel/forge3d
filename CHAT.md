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

Use only non-sensitive designs in URLs. Browsers and services can log URLs. A chat must be able to read these instructions and return a link. If it cannot open GitHub, paste this guide into the chat. Opening a link requires internet access. A compatible viewer is needed to inspect the downloaded GLB.
