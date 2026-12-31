# Amir v2

This static, fully clothed character is approximately 1.79 metres tall. Use the GLB in a viewer with PBR materials and alpha blending. The Blender file includes the studio lights and camera. The reference renders were made by importing the GLB into Blender and using Cycles.

This revision adds procedural stubble and hair strands, regional variation in skin color and roughness of the surface, and adjustments to the eyes, brows and mouth. The strands add geometry. This model contains no rig or animation.

## Sources

- [MakeHuman Community MPFB](https://github.com/makehumancommunity/mpfb2/tree/master/src/mpfb/data) for the HM08 base mesh, adult body, face morph targets and game engine skin weights.
- [MakeHuman CC0 system assets](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) for male casual suit 05, shoes 01, short hair 01, eyebrow 003, eyelashes 01, high-poly brown eyes, base teeth and the adult male skin albedo.
- [Mindfront CC0 skin pack](https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip) for the Aksel skin normal map.
- [Asset pack catalog](https://static.makehumancommunity.org/assets/assetpacks.html) and [MakeHuman license guidance](https://static.makehumancommunity.org/mpfb/faq/build_other_chargen.html).

The source assets above are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). This attribution describes the model and its sources only.

The web service joins the four ordered binary parts of the full-resolution GLB. To reconstruct the same file from a checkout, run the following from this directory.

```sh
node -e "const fs=require('fs');fs.writeFileSync('Amir-HD.glb',Buffer.concat(['aa','ab','ac','ad'].map(k=>fs.readFileSync('model.'+k))))"
```
