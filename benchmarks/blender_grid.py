"""Run with Blender in background mode via compare.py."""

import json
import sys
import time
from pathlib import Path

import bpy

assert bpy.app.background and "--factory-startup" in sys.argv, "Run only via compare.py"
output, runs = sys.argv[sys.argv.index("--") + 1 :]


def build():
    # Empty scene including the default camera and cube.
    bpy.data.batch_remove([*bpy.data.objects, *bpy.data.meshes, *bpy.data.materials])
    mat = bpy.data.materials.new("Paint")
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (1, 1, 1, 1)
    shader.inputs["Roughness"].default_value = 0.4
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.5)
    first = bpy.context.object
    first.data.materials.append(mat)
    for face in first.data.polygons:
        face.use_smooth = True
    for i in range(100):
        obj = first
        if i:
            obj = bpy.data.objects.new("Sphere", first.data)
            bpy.context.scene.collection.objects.link(obj)
        obj.location = ((i % 10) * 1.25, 0, (i // 10) * 1.25)
    bpy.ops.export_scene.gltf(
        filepath=str(Path(output).resolve()),
        export_format="GLB",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )


build()
times = []
for _ in range(int(runs)):
    t = time.perf_counter()
    build()
    times.append(1000 * (time.perf_counter() - t))
print("TIMES=" + json.dumps(times))
