"""Headless OpenGL studio. Compiles once and updates moving vertices per frame."""

from pathlib import Path
import argparse, json, subprocess, struct, sys, tempfile, os
import moderngl as gl
import numpy as np
from PIL import Image
from geometry import unit, surface, Drop, Wind, integrate
from realix import compile_scene

VERT = """#version 330
in vec3 pos,norm,color,emission;
in vec2 material;
out vec3 P,N,C,E;
out vec2 M;
uniform mat4 vp;
void main(){
 P=pos; N=norm; C=color; E=emission; M=material;
 gl_Position=vp*vec4(pos,1.);
}"""
SHADOW = """#version 330
in vec3 pos;
uniform mat4 vp;
void main(){gl_Position=vp*vec4(pos,1.);}"""


def view(eye, target):
    z = unit(eye - target)
    x = unit(np.cross([0, 1, 0], z))
    m = np.eye(4)
    m[:3, :3] = [x, np.cross(z, x), z]
    m[:3, 3] = -m[:3, :3] @ eye
    return m


def unpack(data):
    count, faces = struct.unpack_from("<II", data, 16)
    verts = np.frombuffer(data, "<f4", count * 6, 24).reshape(-1, 6)
    triangles = np.frombuffer(
        data, [("indices", "<u4", 3), ("mat", "<f4", 8)], faces, 24 + count * 24
    )
    return np.concatenate(
        [verts[triangles["indices"].ravel()], np.repeat(triangles["mat"], 3, 0)], 1
    )


def expand(meshes):
    parts = []
    for (vs, fs), mat in meshes:
        v = np.asarray(vs).reshape(-1, 6)[np.asarray(fs).ravel()]
        parts.append(np.column_stack((v, np.broadcast_to(mat, (len(v), 8)))))
    return np.concatenate(parts).astype("f4")


def inspect(rgb, prev=None):
    # Sample the image for empty frames, blown exposure and large cuts.
    sample = rgb[::4, ::4].mean(axis=2)
    if sample.std() < 4 or (sample > 250).mean() > 0.7 or (sample < 4).mean() > 0.85:
        raise ValueError("RLX5001 exposure or empty frame")
    if prev is not None and abs(sample - prev).mean() > 55:
        raise ValueError("RLX5002 abrupt frame change")
    return sample


def draw(data, live, width, still):
    wind = next((obj for obj in live if isinstance(obj, Wind)), None)
    bodies = [obj for obj in live if isinstance(obj, Drop)]
    ctx = gl.create_standalone_context(backend="egl", require=330)
    print(json.dumps(dict(driver=ctx.info["GL_RENDERER"])), file=sys.stderr)
    ctx.enable(gl.DEPTH_TEST)
    height = width * 9 // 16
    scene = ctx.program(
        vertex_shader=VERT,
        fragment_shader=Path(__file__).with_name("studio.frag").read_text(),
    )
    depth = ctx.program(
        vertex_shader=SHADOW, fragment_shader="#version 330\nvoid main(){}"
    )
    shadow = ctx.depth_texture((2048, 2048))
    shadow.repeat_x = shadow.repeat_y = False
    lightbuffer = ctx.framebuffer(depth_attachment=shadow)
    output = ctx.simple_framebuffer((width, height), components=4)
    solid = unpack(data)
    lo = solid[:, :3].min(0)
    hi = solid[:, :3].max(0)
    if bodies:
        lo[1] = min(0, lo[1])
    origin = (lo + hi) / 2
    origin[1] = lo[1]
    if not np.isfinite(solid).all() or max(hi - lo) < 1e-7:
        raise ValueError("RLX5003 Empty bounds")
    scale = 2 / max(hi - lo)
    solid[:, :3] = (solid[:, :3] - origin) * scale
    aim = np.array([0.0, (hi[1] - lo[1]) * scale * 0.5, 0.0])

    def batch(arr):
        buf = ctx.buffer(arr)
        return (
            buf,
            ctx.vertex_array(depth, [(buf, "3f 44x", "pos")]),
            ctx.vertex_array(
                scene,
                [
                    (
                        buf,
                        "3f 3f 3f 2f 3f",
                        "pos",
                        "norm",
                        "color",
                        "material",
                        "emission",
                    )
                ],
            ),
        )

    def dynamic():
        arr = expand(wind.meshes())
        arr[:, :3] = (arr[:, :3] - origin) * scale
        return arr

    original = solid[:, :3].copy() if bodies else None
    objects = [batch(solid)]
    if wind:
        for _ in range(32):
            wind.step(1 / 96)
        objects.append(batch(dynamic()))
    grid = np.array([[[-80.0, 0, 80], [80, 0, 80]], [[-80, 0, -80], [80, 0, -80]]])
    floor = batch(expand([(surface(grid), (0, 0, 0, -1, 0.42, 0, 0, 0))]))
    key = unit(np.array([-0.72, 1.0, -0.64]))
    light = np.diag([0.36, 0.36, -0.16, 1]) @ view(key * 4 + aim, aim)
    light[2, 3] -= 0.64
    scene["key"].value = tuple(key)
    scene["light"].write(light.T.astype("f4").tobytes())
    depth["vp"].write(light.T.astype("f4").tobytes())
    scene["depthMap"].value = 0
    yaw, sweep, dur = struct.unpack_from("<3f", data, 4)
    frames = 1 if still else round(dur * 24)
    projection = np.array(
        [
            [2.9 * 9 / 16, 0, 0, 0],
            [0, 2.9, 0, 0],
            [0, 0, -1.002, -0.2002],
            [0, 0, -1, 0],
        ]
    )
    for i in range(frames):
        if i and wind:
            for _ in range(4):
                wind.step(1 / 96)
            objects[-1][0].write(dynamic())
        if i and bodies:
            for _ in range(12):
                integrate(bodies, 1 / 288)
            for body in bodies:
                section = body.span
                solid[section, :3] = original[section] + (body.p - body.start) * scale
                objects[0][0].write(solid[section], offset=section.start * 56)
        if not i or wind or bodies:
            lightbuffer.use()
            lightbuffer.clear(depth=1.0)
            for _, vao, _ in objects:
                vao.render()
        a = np.radians(yaw + sweep * i / max(1, frames - 1))
        eye = aim + np.array([np.sin(a) * 4.0, 1.62, np.cos(a) * 4.0])
        scene["eye"].value = tuple(eye)
        scene["vp"].write((projection @ view(eye, aim)).T.astype("f4").tobytes())
        output.use()
        output.clear(0.04, 0.08, 0.11, 1.0)
        shadow.use(0)
        floor[2].render()
        visibility = ctx.query(samples=True)
        with visibility:
            for _, _, vao in objects:
                vao.render()
        if visibility.samples < width * height * 0.001:
            raise ValueError("RLX5003 Subject missing or too small")
        yield np.frombuffer(output.read(components=3, alignment=1), np.uint8).reshape(
            height, width, 3
        )[::-1].copy()
    ctx.release()


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--size", choices=["hd", "1080", "4k", "8k"], default="1080")
    args = cli.parse_args()
    dest = args.output
    if dest.exists() or dest.suffix not in (".mp4", ".png"):
        raise ValueError("Choose a new .mp4 or .png path")
    live = []
    data, errors = compile_scene(args.source, live)
    if errors:
        print(json.dumps(dict(ok=False, errors=errors)))
        sys.exit(1)
    width = {"hd": 1280, "1080": 1920, "4k": 3840, "8k": 7680}[args.size]
    still = dest.suffix == ".png"
    with tempfile.TemporaryDirectory(dir=dest.parent) as folder:
        tmp = Path(folder) / dest.name
        proc = None
        prev = None
        try:
            if not still:
                proc = subprocess.Popen(
                    [
                        "ffmpeg",
                        "-loglevel",
                        "error",
                        "-f",
                        "rawvideo",
                        "-pix_fmt",
                        "rgb24",
                        "-s",
                        f"{width}x{width*9//16}",
                        "-r",
                        "24",
                        "-i",
                        "-",
                        "-c:v",
                        "libx264",
                        "-threads",
                        "4",
                        "-preset",
                        "veryfast",
                        "-crf",
                        "15",
                        "-pix_fmt",
                        "yuv420p",
                        "-movflags",
                        "+faststart",
                        str(tmp),
                    ],
                    stdin=subprocess.PIPE,
                )
            for count, frame in enumerate(draw(data, live, width, still), 1):
                prev = inspect(frame, prev)
                if still:
                    Image.fromarray(frame).save(tmp)
                else:
                    proc.stdin.write(frame.tobytes())
        finally:
            if proc:
                try:
                    proc.stdin.close()
                finally:
                    status = proc.wait()
        if proc and status:
            raise ValueError("Encoder failed")
        os.link(tmp, dest)
    print(json.dumps(dict(ok=True, frames=count, width=width, file=str(dest))))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, gl.Error) as e:
        print(json.dumps(dict(ok=False, error=str(e))))
        sys.exit(1)
