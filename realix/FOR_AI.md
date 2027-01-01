# Realix × Forge3D V10

For ChatGPT and Gemini, [read the V10 guide](https://github.com/cityokara53-pixel/forge3d/blob/main/V10.md). Use [Realix sequences](SEQUENCES.md) for variables, repeated blocks, object animation and camera paths. Download the [animated GLB](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.glb) or [generate an MP4 in the browser](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.html?export=mp4). The older interfaces below remain available.

# Authoring for Realix Studio 0.3

For new designs, use [the extended grammar](bench/guide.md) and start from the six editable projects under bench/scenes. Use window.Realix.load(text) in the app or node bench/compile.cjs shot.rlx shot.r3d for validation and a baked mesh. Use python3 bench/fast.py shot.rlx clip.mp4 for native export. To preserve animation, save the original source. Test the frame at multiple times. Never promise physical realism based on output resolution.

For the Python 0.2 compiler, use only the subset below. It has a different command set.

# Directing a shot in Realix 0.2

Write a .rlx file with one command per line. Use only the grammar in README.md. Choose Studio for finished clips. Keep shadows on. Use English identifiers with no spaces. Put every material before its first use. Work in metres with Y up. Use a camera yaw near zero to see the front at positive Z. The second camera argument is a relative rotation in degrees. The third is a duration in seconds from 1 to 60. The camera tracks the initial bounding box center.

1. Select an example. Use radio.rlx for product design, orbit.rlx for rings, vessel.rlx for a revolved profile, gravity.rlx for sphere collisions and sentinel.rlx for cape motion.
2. Write the desired geometry and camera. Use studio.py for moving elements. The CPU film script freezes physics. A human command supports only the named sentinel preset. Explain unsupported requests to the director.
3. Run python3 realix.py shot.rlx --check. Read the JSON diagnostics and correct the source. Optionally run python3 realix.py shot.rlx --repair and review the validated shot.fixed.rlx. Never render a stale binary after a failure.
4. Run python3 studio.py shot.rlx frame.png --size 1080. Inspect framing, contact, geometry and material highlights. Adjust the source when necessary.
5. Run python3 studio.py shot.rlx movie.mp4 --size 4k. Use a new output name for every run. Verify frame count, dimensions and several decoded frames before delivery. Report the actual driver and any visible shortcomings.

The compiler has no internet lookup or automatic asset synthesis beyond the documented commands. Use a trusted local Forge3D installation only for explicitly supplied JSON assets. When placing an external model, make a .r3d via the compiler's --model option first. Treat all binaries as trusted project inputs.
