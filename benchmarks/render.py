"""Time only the robot preview after loading the geometry and renderer."""

import json
import platform
import statistics
import struct
import sys
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from forge3d import compile_scene
from forge3d.preview import select_renderer

asset = compile_scene(json.loads((root / "examples" / "scout.json").read_bytes()))
modes = ["fast", "standard", "studio", "portable"]
results = {mode: [] for mode in modes if select_renderer(mode) == mode}
for i in range(6):
    for mode in list(results)[:: 1 if i % 2 else -1]:
        t = time.perf_counter()
        png = asset.preview(size=512, yaw=24, pitch=12, mode=mode)
        elapsed = (time.perf_counter() - t) * 1000
        assert png.startswith(b"\x89PNG") and struct.unpack(">II", png[16:24]) == (512, 512)
        if i:
            results[mode].append(round(elapsed, 2))
print(
    json.dumps(
        {
            "os": platform.system() + " " + platform.machine(),
            "python": platform.python_version(),
            "asset": asset.name,
            "triangles": asset.triangles,
            "size": 512,
            "yaw": 24,
            "pitch": 12,
            "scope": "Warm CPU preview including PNG encoding, excluding asset construction, library imports and file I/O. One warm-up then five runs per available mode.",
            "median_ms": {k: statistics.median(v) for k, v in results.items()},
            "samples_ms": results,
        },
        indent=2,
    )
)
