"""Optional local bridge. Run with Blender 4.3 --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/exchange.py -- input.glb output.fbx"""
import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def args():
    p = argparse.ArgumentParser(description="Convert trusted files, produce LODs or render in Cycles")
    p.add_argument("source", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--ratio", type=float, default=1, help="retained triangle fraction")
    p.add_argument("--subdivide", type=int, choices=range(4), default=0)
    p.add_argument("--mirror", choices="xyz")
    p.add_argument("--solidify", type=float, default=0)
    p.add_argument("--unwrap", action="store_true")
    p.add_argument("--weld", type=float, default=0)
    p.add_argument("--fill", type=int, default=0, help="maximum hole sides")
    p.add_argument("--samples", type=int, default=32)
    p.add_argument("--device", choices=["auto","cpu","gpu"], default="auto")
    p.add_argument("--width", type=int, default=1920)
    p.add_argument("--height", type=int, default=1080)
    p.add_argument("--frames", type=int, default=96)
    p.add_argument("--fps", type=int, choices=[24,30,60], default=24)
    p.add_argument("--dof", type=float)
    p.add_argument("--hdri", type=Path)
    p.add_argument("--motion-blur", action="store_true")
    p.add_argument("--alpha", action="store_true")
    p.add_argument("--orbit", type=float, default=0)
    return p.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else None)


def run(operator, **options):
    if "FINISHED" not in operator(**options):
        raise RuntimeError("Blender operation failed")


def process(mesh, a):
    if not any((a.ratio<1, a.subdivide, a.mirror, a.solidify, a.unwrap, a.weld, a.fill)):
        return
    if mesh.data.shape_keys or mesh.find_armature():
        raise ValueError("Use a static, unrigged mesh for topology edits")
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active=mesh
    if mesh.data.users>1:
        mesh.data=mesh.data.copy()
    if a.fill or a.weld:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        if a.weld:
            run(bpy.ops.mesh.remove_doubles, threshold=a.weld)
        if a.fill:
            run(bpy.ops.mesh.fill_holes, sides=a.fill)
        bpy.ops.object.mode_set(mode="OBJECT")
    def mod(kind, **params):
        m=mesh.modifiers.new("Forge "+kind, kind)
        for key,val in params.items():
            setattr(m,key,val)
        run(bpy.ops.object.modifier_apply,modifier=m.name)
    if a.mirror:
        mod("MIRROR",use_axis=[i==a.mirror for i in "xyz"])
    if a.solidify:
        mod("SOLIDIFY",thickness=a.solidify)
    if a.subdivide:
        mod("SUBSURF",levels=a.subdivide)
    if a.ratio<1:
        mod("DECIMATE",ratio=a.ratio)
    if a.unwrap:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        run(bpy.ops.uv.smart_project,island_margin=.012)
        bpy.ops.object.mode_set(mode="OBJECT")


def device(scene,requested):
    scene.cycles.device="CPU"
    if requested=="cpu":
        return
    pref=bpy.context.preferences.addons["cycles"].preferences
    for backend in ["OPTIX","CUDA","HIP","METAL","ONEAPI"]:
        try:
            pref.compute_device_type=backend
            pref.refresh_devices()
        except (TypeError,RuntimeError):
            continue
        cards=[d for d in pref.devices if d.type==backend]
        if cards:
            for d in pref.devices:
                d.use=d.type==backend
            scene.cycles.device="GPU"
            print("Cycles",backend,[d.name for d in cards])
            return
    if requested=="gpu":
        raise RuntimeError("No supported Cycles GPU found")


def render(scene,objects,a):
    bpy.context.view_layer.update()
    points=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box]
    low=Vector(map(min,zip(*points)))
    high=Vector(map(max,zip(*points)))
    target=(low+high)*.5
    radius=max((high-low).length/2,.01)
    scene.render.engine="CYCLES"
    device(scene,a.device)
    scene.cycles.samples=a.samples
    scene.cycles.use_adaptive_sampling=True
    import _cycles
    scene.cycles.use_denoising=bool(getattr(_cycles,"with_openimagedenoise",False))
    scene.render.use_motion_blur=a.motion_blur
    scene.render.resolution_x=a.width
    scene.render.resolution_y=a.height
    scene.render.resolution_percentage=100
    scene.render.fps=a.fps
    scene.render.film_transparent=a.alpha
    scene.frame_start=1
    scene.frame_end=a.frames
    scene.world=bpy.data.worlds.new("Studio")
    scene.world.use_nodes=True
    nodes=scene.world.node_tree.nodes
    bg=nodes.get("Background")
    bg.inputs["Color"].default_value=(.15,.2,.28,1)
    if a.hdri:
        env=nodes.new('ShaderNodeTexEnvironment')
        env.image=bpy.data.images.load(str(a.hdri.resolve()))
        scene.world.node_tree.links.new(env.outputs['Color'],bg.inputs['Color'])
    for m in bpy.data.materials:
        if m.name.startswith("Skin") and m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type=="BSDF_PRINCIPLED":
                    n.inputs["Subsurface Weight"].default_value=.23
                    n.inputs["Subsurface Scale"].default_value=.0024
    def point(o,offset):
        o.location=target+offset*radius
        o.rotation_euler=(-offset).to_track_quat("-Z","Y").to_euler()
    for where,tint,strength in [((-2,-2,3),(1,.83,.68),150),((2,-1,1),(.64,.79,1),55),((1,2,2),(.95,.93,1),230)]:
        bpy.ops.object.light_add(type="AREA")
        lamp=bpy.context.object
        point(lamp,Vector(where))
        lamp.data.color=tint
        lamp.data.energy=radius*radius*strength
        lamp.data.size=radius*2
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    cam.data.clip_start=radius*.005
    cam.data.clip_end=radius*60
    dist=3.3*max(a.width/a.height,a.height/a.width)
    if a.dof:
        cam.data.dof.use_dof=True
        cam.data.dof.focus_distance=radius*dist
        cam.data.dof.aperture_fstop=a.dof
    for i in range(a.frames if a.orbit else 1):
        angle=math.radians(22+a.orbit*i/max(1,a.frames-1))
        point(cam,Vector((math.sin(angle),-math.cos(angle),.24)).normalized()*dist)
        if a.orbit:
            for field in ("location","rotation_euler"):
                cam.keyframe_insert(data_path=field,frame=i+1)
    scene.frame_set(1)
    movie=a.output.suffix.lower()==".mp4"
    if movie:
        scene.render.image_settings.file_format="FFMPEG"
        scene.render.ffmpeg.format="MPEG4"
        scene.render.ffmpeg.codec="H264"
    else:
        scene.render.image_settings.file_format="PNG"
    scene.render.filepath=str(a.output.resolve())
    run(bpy.ops.render.render,write_still=not movie,animation=movie)


def main(a):
    if a.output.exists() or not a.source.is_file():
        raise ValueError("Expected existing input and new output")
    if not 0<a.ratio<=1 or not 0<=a.fill<=128 or not 0<=a.weld<=1:
        raise ValueError("Invalid edit limits")
    if not all(16<=v<=8192 for v in (a.width,a.height)) or not 1<=a.frames<=3600 or a.samples<1:
        raise ValueError("Invalid render settings")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source=a.source.suffix.lower().lstrip(".")
    dest=a.output.suffix.lower().lstrip(".")
    usd=("usd","usda","usdc","usdz")
    if source in usd or dest in usd:
        if not bpy.app.build_options.usd:
            raise ValueError("This build of Blender lacks USD support")
    if "abc" in (source,dest) and not bpy.app.build_options.alembic:
        raise ValueError("This build of Blender lacks Alembic support")
    fmt={"glb":"gltf","gltf":"gltf","obj":"obj","stl":"stl","ply":"ply","fbx":"fbx","abc":"alembic",**dict.fromkeys(usd,"usd")}
    def op(ext,mode):
        method=fmt[ext]
        if method in ("fbx","gltf"):
            return getattr(getattr(bpy.ops,mode+"_scene"),method)
        return getattr(bpy.ops.wm,method+"_"+mode)
    if source=="blend":
        run(bpy.ops.wm.open_mainfile,filepath=str(a.source.resolve()),load_ui=False,use_scripts=False)
    else:
        run(op(source,"import"),filepath=str(a.source.resolve()))
    scene=bpy.context.scene
    objects=[o for o in scene.objects if o.type=="MESH"]
    if not objects:
        raise ValueError("No polygon mesh")
    for o in objects:
        process(o,a)
    path=str(a.output.resolve())
    if dest=="blend":
        run(bpy.ops.wm.save_as_mainfile,filepath=path)
    elif dest in ("mp4","png"):
        render(scene,objects,a)
    else:
        settings={"gltf":{"export_format":"GLTF_EMBEDDED"},"glb":{"export_format":"GLB"},"abc":{"as_background_job":False}}
        run(op(dest,"export"),filepath=path,**settings.get(dest,{}))
    if not a.output.is_file() or not a.output.stat().st_size:
        raise RuntimeError("No output written")
    print(json.dumps({"meshes":len(objects),"output":path,"bytes":a.output.stat().st_size}))


if __name__=="__main__":
    main(args())
