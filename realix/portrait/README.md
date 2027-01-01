# Last Light

Harun is a custom variant of the Forge3D V3 Amir HD character. He turns his head and glances across the camera as it moves past him. The shot lasts six seconds at 24 fps. It is silent.

## Files

- Harun.glb contains the complete rigged figure in a standing pose. The facial performance lives in the renderer.
- Evening.rlx defines the Realix setting, lights and camera parameters. Its compiled scene is lights.dat.
- portrait.cpp extends the Realix CPU rasterizer in realix.h with texture sampling, skin and hair shading, soft lighting, a moving portrait camera, breathing, glances, eyelid motion and facial expressions. Blurred architecture and lamp discs come from the projected Realix scene at 768 × 432. The subject is rasterized at 5120 × 2880 and the finished frames are filtered to 3840 × 2160.
- This experiment uses a local extension. Opening the GLB alone in a viewer will give that viewer’s own lighting and shading. The public generator does not render this film.

## Reproduce the shot

Playback of the MP4 requires only a player that supports 4K H.264. To rerender from the included files, use a Linux shell with Node 22+, Python 3, Pillow, NumPy, g++ with OpenMP and FFmpeg with libx264. Work in the extracted directory. The importer and binary readers are specific to these trusted project files.

```bash
bash prepare.sh
python3 convert.py
bash build
bash check 960 '0 49 95 143'
bash poster.sh
bash render.sh
```

The renderer caches lighting in bake.dat. Move that file aside if changing the character or illumination. The converter filters out geometry below the portrait framing. The complete body is preserved in the GLB.

## Sources

- [MakeHuman Community MPFB](https://github.com/makehumancommunity/mpfb2/tree/master/src/mpfb/data) for the HM08 base mesh, adult body, face morph targets and game engine skin weights.
- [MakeHuman CC0 system assets](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) for male casual suit 05, shoes 01, short hair 01, eyebrow 003, eyelashes 01, high-poly brown eyes, base teeth and the adult male skin albedo.
- [Mindfront CC0 skin pack](https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip) for the Aksel skin normal map.
- [Asset pack catalog](https://static.makehumancommunity.org/assets/assetpacks.html) and [MakeHuman license guidance](https://static.makehumancommunity.org/mpfb/faq/build_other_chargen.html).

The source assets above are [CC0](https://creativecommons.org/publicdomain/zero/1.0/). This attribution describes the model and its sources only.
