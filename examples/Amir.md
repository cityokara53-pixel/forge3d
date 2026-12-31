# Amir

[Download Amir.glb](https://raw.githubusercontent.com/cityokara53-pixel/forge3d/main/examples/Amir.glb)

A fictional adult character in a dark field jacket, striped shirt, jeans and leather shoes. The GLB is a static pose, about 1.79 metres tall, facing +Z with +Y up. It has eight named meshes and embedded materials for the skin, eyes, eyelashes, eyebrows, teeth, clothing, boots and hair. The eyes, lashes, brows and hair use alpha blending. A renderer that ignores transparency may show dark rectangular patches.

## How it was made

This is a prepared asset. A custom pipeline combined the MakeHuman adult morphs, fitted the garments using their barycentric bindings, posed the arms and head with skinning weights, removed covered surfaces, and preserved the UV detail of the visible skin. The pose is baked into the meshes. Blender exported the GLB with normals, tangents and PBR maps. There is no skeleton or animation in this file. The GitHub version uses smaller texture maps and fewer subdivisions in the boots and eyes than the full-resolution studio export.

## Sources

- [MakeHuman Community MPFB](https://github.com/makehumancommunity/mpfb2/tree/master/src/mpfb/data) for the HM08 base mesh, adult body, face morph targets and game engine skin weights.
- [MakeHuman CC0 system assets](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) for male casual suit 05, shoes 01, short hair 01, eyebrow 003, eyelashes 01, high-poly brown eyes, base teeth and the adult male skin albedo.
- [Mindfront CC0 skin pack](https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip) for the Aksel skin normal map.
- [Asset pack catalog](https://static.makehumancommunity.org/assets/assetpacks.html) and [MakeHuman license guidance](https://static.makehumancommunity.org/mpfb/faq/build_other_chargen.html).

The source assets above are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). This attribution describes the model and its sources only.
