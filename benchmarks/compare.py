"""Measure process-to-file and warm, shared-geometry asset generation. No network."""

import json
import os
import platform
import statistics
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from forge3d.tools import job

scene = {
    "objects": [
        {
            "type": "sphere",
            "segments": 32,
            "position": [i % 10 * 1.25, i // 10 * 1.25, 0],
            "material": "#ffffff",
        }
        for i in range(100)
    ]
}


def verify(file):
    raw = file.read_bytes()
    assert raw[:4] == b"glTF" and struct.unpack_from("<I", raw, 8)[0] == len(raw)
    doc = json.loads(raw[20 : 20 + struct.unpack_from("<I", raw, 12)[0]])
    meshes = [doc["meshes"][n["mesh"]] for n in doc["nodes"] if "mesh" in n]
    tris = sum(doc["accessors"][p["indices"]]["count"] // 3 for m in meshes for p in m["primitives"])
    assert len(meshes) == 100 and tris == 96000 and len(doc["meshes"]) == 1, (len(meshes), tris)
    assert all(
        set(["NORMAL", "POSITION", "TEXCOORD_0"]) <= p["attributes"].keys()
        for m in meshes
        for p in m["primitives"]
    )
    return len(raw)


def measure(argv):
    t = time.perf_counter()
    proc = subprocess.run(argv, capture_output=True, text=True, cwd=root)
    elapsed = (time.perf_counter() - t) * 1000
    if proc.returncode:
        raise RuntimeError(proc.stdout[-800:] + proc.stderr[-800:])
    return elapsed, proc.stdout


def run(folder, reps=5):
    folder = Path(folder)
    scene_path = folder / "grid.json"
    scene_path.write_text(json.dumps(scene))
    blender = os.environ.get("BLENDER", "blender")

    def bcmd(n):
        return [
            blender,
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "1",
            "--python",
            str(root / "benchmarks" / "blender_grid.py"),
            "--",
            str(folder / "blender.glb"),
            str(n),
        ]

    fc = [
        sys.executable,
        "-m",
        "forge3d",
        "build",
        str(scene_path),
        "--out",
        str(folder),
        "--stem",
        "forge3d",
    ]
    result = {
        "os": platform.system() + " " + platform.machine(),
        "python": platform.python_version(),
        "blender_version": measure([blender, "--version"])[1].splitlines()[0],
        "workload": "100 linked UV spheres, 32 by 16, 96,000 triangles, GLB with UVs, normals and one material",
    }
    times = {
        "fresh_process_ms": {"forge3d": [], "blender": []},
        "in_process_ms": {"forge3d": [], "blender": []},
    }
    # Warm file system caches for each executable, then alternate order.
    measure(fc)
    measure(bcmd(0))
    cmds = [("forge3d", fc), ("blender", bcmd(0))]
    for i in range(reps):
        for name, cmd in cmds[:: 1 if i % 2 == 0 else -1]:
            ms, _ = measure(cmd)
            times["fresh_process_ms"][name].append(ms)

    def build():
        job(json.loads(scene_path.read_text()), folder, stem="forge3d")

    build()
    for i in range(reps):
        t = time.perf_counter()
        build()
        times["in_process_ms"]["forge3d"].append((time.perf_counter() - t) * 1000)
    log = measure(bcmd(reps))[1]
    times["in_process_ms"]["blender"] = json.loads(
        next(s[6:] for s in log.splitlines() if s.startswith("TIMES="))
    )
    result["bytes"] = {name: verify(folder / (name + ".glb")) for name, _ in cmds}
    for mode, data in times.items():
        medians = {k: round(statistics.median(v), 2) for k, v in data.items()}
        result[mode] = {
            "median": medians,
            "blender_over_forge3d": round(medians["blender"] / medians["forge3d"], 2),
            "samples": {k: [round(x, 2) for x in v] for k, v in data.items()},
        }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as path:
        run(path)
