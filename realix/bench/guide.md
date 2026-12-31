# Realix Studio 0.3

Open **Realix.html** in a recent Chromium browser with WebGL 2 enabled. The page contains its own scripts, studio light map, font and examples. It makes no network requests and does not need npm or a server. Use a trusted local copy. Save a .rlx file before switching projects. Storage availability varies for local files.

## Start with the camera

* Drag the space around Atlas 35 to orbit, Shift-drag to pan and scroll to zoom. Click a visible part to select its material. F frames the model.
* In Object, change the position, rotation, scale, shared material and finish. Click the copy button next to the material slot before editing if only the selected object should change. A swatch applies to the active material slot.
* G, R and S switch to move, rotate and scale. Drag in the viewport. O returns to orbit. World controls the camera and key light. Use **Save current view** to include an orbit angle or pan in your source.
* Use the project menu beside the logo to load Cascade or Impact test. Press Space to play, drag the timeline to inspect contacts and press the first-frame button to reset.
* **Code** opens the extended .rlx source. Press Run or Ctrl + Enter. Invalid changes leave the previous compiled scene in the viewport. Visual edits regenerate normalized source and remove comments. Use Ctrl + S for a file copy. Undo and redo retain up to 50 source states per session.
* Export offers editable RLX, a still PNG, a silent 24 fps WebM clip, a GLB model, or native R3D and RBC. A secure context with WebCodecs and VP8 encoding is required for WebM. WebM uses the timeline from the beginning regardless of the playhead. Static exports use the current frame. The image and video aspect ratio is 16:9.

## Extended scene language

Use one command per line. Dimensions are metres, Y is up, the front faces positive Z. The first part of an object defines its default material slot. All geometry coordinates inside a block are local to the object pivot. Keep object names unique. Numbers use a decimal point. Comments start with //.

```
title Falling enamel
view -25 16 8.4 0 1.4 0
light -38 52 1.1
duration 4
gravity 9.81
style Ocean { color: #007e8a; metal: 0.43; roughness: 0.2; finish: ceramic; }
style Oak { color: #995931; finish: wood; }
object Ball -0.5 2.6 0
  sphere Ocean 0 0 0 0.39 0.39 0.39
  body dynamic ball 1 0.6 0.37
end
object Ramp 0 0.78 0
  rotate 0 0 -11
  box Oak 0 0 0 3 0.19 1 0.05
  body fixed box 5 0.52 0.45
end
```

| Command | Meaning |
|---|---|
| view yaw pitch distance x y z | View from spherical angles in degrees toward the given target |
| camera yaw sweep seconds | Animated horizontal orbit. With view, its initial angle comes from view |
| light yaw elevation strength | Key light in addition to automatic fill and rim |
| style Name { color: #ffffff; metal: 0; roughness: 0.4; finish: smooth; } | A named surface. Supports smooth, brushed, leather, wood, rubber, glass, ceramic, groove, fabric and emissive |
| material name RRGGBB metal roughness [finish] | Compact alternative for a style |
| object name x y z | Begin an object block. Close with end |
| rotate x y z / scale x y z / spin x y z | XYZ Euler degrees, positive scale or degrees per second. Use one command per line |
| hidden | Exclude object from rendering, physics and mesh exports |
| box mat x y z width height depth bevel | Rounded box, bevel strictly positive and less than half the smallest dimension |
| sphere mat x y z rx ry rz | Ellipsoid |
| cylinder mat x y z radius height sides bevel | Y-axis beveled cylinder, 32 to 256 sides |
| torus mat x y z major minor nx ny nz | Ring normal determines axis |
| turn mat x y z axis r:h r:h … | Turn a piecewise linear cross-section around x, y or z. Close ends with zero radius |
| lathe mat r:h r:h … | Origin-centered turn around Y |
| extrude mat depth x:y x:y x:y … | Simple ordered polygon in XY, including concave shapes. No holes or crossing edges |
| sweep mat radius x:y:z x:y:z x:y:z x:y:z | Open circular tube following four cubic Bézier control points |
| label mat x y z height text | Front-facing lettering in local XY |
| array count dx dy dz geometry… | Repeat a primitive, including its first instance |
| radial count axis geometry… | Repeat around the local pivot. Try radial 48 y box Oak 0 0 1 0.05 0.3 0.05 0.008 inside a block |
| body fixed or dynamic, then box or ball, mass, bounce, friction | Example **body dynamic box 1 0.5 0.35**. Collider encloses the object's local bounds. Spin supplies initial angular speed for dynamic bodies |
| drop mat x y z radius bounce | Free-standing gravity sphere outside an object |
| spring objectA objectB length stiffness damping | Connect body centers with an invisible spring |

The editor supports arrays and radial repetitions from 2 to 360, up to 400 objects, 2,600 primitive instances and 3.5 million triangles subject to available memory. Physics uses 180 fixed steps per second and sequential impulses with friction and angular velocity. The plane at Y=0 is fixed. Extreme velocity can tunnel. Very stiff springs, compound outlines and deep stacks need care. There is no deformable-body solver in the browser.

## Fast native rendering

On Linux, install Node 18+, GNU Make, g++ with OpenMP, Python 3.10+, Pillow 10.1+ and FFmpeg with libx264. From the unzipped project run the following. Each export expects a new destination.

```sh
python3 bench/fast.py bench/scenes/marble.rlx cascade.mp4 --width 1280
python3 bench/fast.py bench/scenes/rangefinder.rlx atlas.png --width 1920
node bench/compile.cjs bench/scenes/desk.rlx record.r3d 1.5
node bench/compile.cjs bench/scenes/desk.rlx record.rbc
```

The Python command compiles a CPU renderer for the local machine. A single scene compilation shares geometry between frames. The rasterizer bins triangles into 32-pixel tiles and schedules workers over independent tiles. It reuses static shadow maps, skips unused shadow tiles and repeats encoded input pixels for unchanged shots. The output reports setup time and render plus encode time. Output widths are 1280, 1920, 3840 or 7680. Video rates are 24, 30 or 60. OMP_NUM_THREADS overrides the default of up to four workers. Use trusted local sources. The internal binary work stream is private to the build and must never be supplied from other sources.

The CPU backend uses an analytic environment, its own surface shading and a different label font. Browser frames use a studio panorama, screen-space ambient occlusion and WebGL 2. Expect lighting differences. Keep the subject in front of the camera. The native rasterizer skips triangles crossing its near plane. These are approximate materials. Glass is a tinted reflective surface with a lens detail effect. No physically accurate transmission or spectral simulation is claimed.

## Interchange and version boundaries

* GLB stores mesh instances, node transforms, labels and metallic-roughness values. Studio lighting, procedural surface patterns and motion stay in the source. R3D and RBC omit labels as well. Native RBC stores orbit camera parameters instead of the full editor camera.
* Use **bench/compile.cjs** for extended object blocks and CSS-like styles. The earlier Python compiler has its own .rlx subset. The older Forge3D, asset, place, Sentinel, repair and typed failure features still use the Python commands from the main README. These commands do not run in the browser. The bridge is one way into baked binary geometry.
* The browser and CPU backends have fixed shading policies. They reject commands that disable shadows or lower the quality setting. They cannot certify asset detail, anatomy, motion quality or photorealism. The 0.2 image-statistics checks apply only to studio.py.

## For AI agents

The page exports window.Realix with load(text), source(), inspect(), scene(exampleName), seek(seconds), render(), glb() and asynchronous frame(width,height). compile(text) parses a project. load(text) validates and builds geometry. Use realistic scale and fit the camera before exporting. The source is plain data. No script evaluation or third-party rendering engine is needed.

## Reproduce and test

```sh
python3 bench/build.py
node bench/test.cjs
make test
python3 bench/compare.py --blood /path/to/blood-browser --chromium /path/to/chromium --runs 3
```

The last command is optional. Install Python Playwright for Chromium. Use trusted browser binaries. The tool uses the same renderer, .rlx scene and canvas for each browser. It times the first draw, an unchanged cached frame and a camera change using readPixels to synchronize. Browser startup, page transfer and user interface are excluded. Results depend on machine, driver and workload. The cached check does no new rendering.

The studio includes [Studio Small 08](https://polyhaven.com/a/studio_small_08) from Poly Haven under CC0 and [Inter](https://rsms.me/inter/) under the SIL Open Font License in assets/Inter-OFL.txt. Both are embedded in the offline HTML.
