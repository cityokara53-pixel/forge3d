# Realix browser and export measurements

These numbers describe this Linux workspace with a four-core CPU quota and no hardware GPU. Browser or language speed in other workloads can be quite different.

## First draw in software WebGL 2

The benchmark used the same Atlas 35 camera, 255,950 triangles, the same 320 × 240 canvas, the same 2,048 × 2,048 shadow map, lighting and shader code. Each trial starts with a fresh browser process. The code times the draw call through synchronous pixel readback. Browser startup, page loading, parsing, mesh preparation and renderer initialization are excluded from that column. The midpoint sample is a simple sanity check. No claim of pixel-by-pixel equivalence is made.

| Engine | Draws completed | First draw in seconds | Changed camera in seconds |
|---|---:|---|---|
| Chromium 156.0.8078.79, ANGLE SwiftShader | 3/3 | 1.37, 1.20, 1.63 | 0.47, 0.46, 1.12 |
| Blood Browser 0.1.14, Blood software rasterizer | 2/3 | 4.55, 5.10, error | 2.49, 2.34, unavailable |

The third Blood trial returned a WebGL error. The harness stopped there and the remaining Chromium trial was run separately. See benchmark.jsonl for all measurements. The updated script reports the WebGL error number and continues through failed draws. An earlier exploratory trial with a different shader build had error 1285. We did not capture the number on the third recorded run.

Blood parsed the scene text in 4.2–5.8 ms. Chromium took 5.8–7.8 ms. Both are small relative to the draw. The camera orbit reuses shadows. The unchanged-frame measurement reuses a finished image and must not be treated as interactive frame throughput. These are small samples on shared hardware.

## Browser-free MP4

The native C++ renderer ran Cascade at 1280 × 720 with 168 different timeline frames, 24 fps and a seven-second duration. The measured run took 0.434 s to prepare the scene and 25.336 s to render and encode H.264, or 6.63 rendered frames/s. This excludes the one-time executable build. This is a different scene and shading implementation. The number cannot be compared directly with the 320 × 240 WebGL timing.

## Reproduction

Run the commands in guide.md. A local installation of [Blood Browser](https://github.com/context-dot-dev/blood-browser) is optional. Its published [benchmarks](https://github.com/context-dot-dev/blood-browser/blob/main/docs/BENCHMARKS.md) concern other tasks such as browsing and automation. WebGL is a graphics API. Both tested browsers supplied implementations of it. Loading the same scene twice in parallel would duplicate work. The editor uses a single graphics context.
