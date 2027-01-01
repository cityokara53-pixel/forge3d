# Realix sequences for Forge3D V10

The native frame compiler and the [V10 API](https://github.com/cityokara53-pixel/forge3d/blob/main/V10.md) share this language extension. Use the original [0.3 commands](bench/guide.md) for geometry, then extend them with the following lines. The old standalone Studio and Python 0.2 parser still use their original grammars.

| Statement | Effect |
| --- | --- |
| `let h 3` or `let x $h * 2` | Bind a finite number. One operation per line. Operators are `+ - * / % min max < > ==`. Comparisons produce 1 or 0. |
| `repeat i 8` … `done` | Expand with a zero-based counter. Write `Wheel$i` for distinct names. |
| `when $enabled` … `done` | Include the block if the numeric argument is nonzero. |
| `define post x` … `done` and `use post 3` | Reuse a block with numeric parameters in a local scope. |
| `key Name t x y z rx ry rz` | Absolute pivot translation in metres and XYZ rotation in degrees. Place keys on visible objects without physics bodies. Keep object scale. |
| `shot t yaw pitch distance x y z` | Eased camera track with a look-at point. Overrides the orbit in native and browser video. |

Times are in seconds. Keys sort by time, interpolate linearly and hold their first and last poses outside the keyed interval. Duplicate times are an error. The browser viewer consumes shot data in scene extras. Generic GLB viewers play node motion and may ignore the camera path. The static R3D bridge samples object keys at the requested time. The WebGL and native renderers use different lighting.

The compiler limits source and expanded geometry text to 48,000 characters each, 128 repeats per loop, 12 nested calls, 6,000 expansion steps and 1,024 key and camera records. Treat native files as trusted local inputs.

Try the [pendulum source](pendulum.rlx) or [browser clip](https://forge3d-assets.vec-studio-7376.chatgpt.site/v10/pendulum.html). For local output, run these commands from the Realix directory with the [native prerequisites](bench/guide.md).

```sh
node bench/compile.cjs pendulum.rlx sample.r3d 1.5
python3 bench/fast.py pendulum.rlx brass.mp4 --width 1280
```

The pendulum example uses keyframes to stage the impacts. For calculated rigid-body animation see [Cascade](bench/scenes/marble.rlx).
