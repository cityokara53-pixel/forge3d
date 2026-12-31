"""Render extended Realix scenes via the native tiled rasterizer, without a browser."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse, json, os, struct, subprocess, tempfile, time

here = Path(__file__).resolve().parent


def prepare(source, stream, still, fps):
    subprocess.run(
        [
            "node",
            here / "frames.cjs",
            source,
            stream,
            "png" if still else "mp4",
            str(fps),
        ],
        check=True,
    )
    labels = json.loads(Path(str(stream) + ".json").read_text())
    with stream.open("ab") as out:
        out.write(struct.pack("<I", len(labels)))
        for label in labels:
            try:
                font = ImageFont.truetype("DejaVuSans-Bold.ttf", 82)
            except OSError:
                font = ImageFont.load_default(size=82)
            image = Image.new("L", (70 * len(label), 100))
            ImageDraw.Draw(image).text(
                (image.width / 2, 50), label, font=font, fill=255, anchor="mm"
            )
            out.write(struct.pack("<II", *image.size) + image.tobytes())
    with stream.open("rb") as f:
        return struct.unpack("<I", f.read(4))[0]


def render(source, dest, width=1920, fps=24):
    if dest.exists() or dest.suffix not in (".mp4", ".png"):
        raise ValueError("Use a new .png or .mp4 file")
    still = dest.suffix == ".png"
    subprocess.run(
        ["make", "-C", str(here.parent), "bench/fast"],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    start = time.monotonic()
    with tempfile.TemporaryDirectory(dir=dest.parent) as folder:
        tmp = Path(folder) / dest.name
        data = Path(folder) / "data"
        count = prepare(source, data, still, fps)
        begin = time.monotonic()
        encode = [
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
            str(fps),
            "-i",
            "-",
        ]
        encode += (
            ["-frames:v", "1"]
            if still
            else [
                "-c:v",
                "libx264",
                "-threads",
                "3",
                "-preset",
                "veryfast",
                "-crf",
                "15",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
            ]
        )
        env = dict(os.environ)
        env.setdefault("OMP_NUM_THREADS", str(min(4, os.cpu_count() or 2)))
        env.setdefault("OMP_WAIT_POLICY", "PASSIVE")
        proc = subprocess.Popen(
            [here / "fast", data, str(width)], stdout=subprocess.PIPE, env=env
        )
        try:
            subprocess.run(encode + [tmp], stdin=proc.stdout, check=True)
        finally:
            proc.stdout.close()
            status = proc.wait()
        if status:
            raise ValueError("Rasterizer failed")
        end = time.monotonic()
        os.link(tmp, dest)
        return dict(
            file=str(dest),
            frames=count,
            compile_seconds=round(begin - start, 3),
            render_encode_seconds=round(end - begin, 3),
            fps=round(count / (end - begin), 2),
        )


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("scene", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument(
        "--width", type=int, choices=[1280, 1920, 3840, 7680], default=1920
    )
    cli.add_argument("--fps", type=int, choices=[24, 30, 60], default=24)
    a = cli.parse_args()
    try:
        print(json.dumps(render(a.scene, a.output, a.width, a.fps)))
    except (ValueError, OSError, subprocess.CalledProcessError) as e:
        cli.error(str(e))
