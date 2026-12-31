import json
import sys
from argparse import ArgumentParser

from .geometry import require
from .preview import MODES
from .tools import FORMATS, MAX_INPUT, catalog, job, parse


def emit(value):
    print(json.dumps(value, allow_nan=False, separators=(",", ":")), flush=True)


def error(e):
    return {"ok": False, "error": str(e)[:500]}


def read(path):
    if path == "-":
        return parse(sys.stdin.buffer.read(MAX_INPUT + 1))
    with open(path, "rb") as f:
        return parse(f.read(MAX_INPUT + 1))


def batch(out):
    for line in sys.stdin.buffer:
        try:
            request = parse(line)
            require(isinstance(request, dict) and "scene" in request, "Supply {scene, stem, formats}")
            require(
                set(request) <= {"scene", "stem", "formats", "yaw", "pitch", "size", "mode"},
                "Unsupported batch field",
            )
            emit({"ok": True, **job(out=out, **request)})
        except (ValueError, OSError, RecursionError) as e:
            emit(error(e))


def main(args=None):
    parser = ArgumentParser(prog="forge3d", description="Headless 3D asset compiler for agents")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("catalog", help="Return the machine-readable shape guide and example")
    for command in ["check", "build", "batch", "mcp", "api"]:
        p = sub.add_parser(command)
        if command in ("check", "build"):
            p.add_argument("scene", nargs="?", default="-", help="Scene JSON path or - for stdin")
        if command in ("build", "batch", "mcp"):
            p.add_argument("--out", default="out")
        if command == "build":
            p.add_argument("--formats", nargs="+", choices=FORMATS, default=["glb"])
            p.add_argument("--stem", default="asset")
            p.add_argument("--size", type=int, default=512)
            p.add_argument("--mode", choices=MODES, default="standard")
            p.add_argument("--yaw", type=float, default=28)
            p.add_argument("--pitch", type=float, default=18)
        if command == "api":
            p.add_argument("--port", type=int, default=8097)
    opts = vars(parser.parse_args(args))
    cmd = opts.pop("command")
    try:
        if cmd == "catalog":
            emit(catalog())
        elif cmd == "batch":
            batch(**opts)
        elif cmd == "mcp":
            from .server import mcp_server

            mcp_server(**opts).run(transport="stdio")
        elif cmd == "api":
            from .server import serve

            serve(**opts)
        else:
            scene = read(opts.pop("scene"))
            if cmd == "check":
                opts["formats"] = []
            emit({"ok": True, **job(scene, **opts)})
    except (ValueError, OSError, RecursionError, ImportError) as e:
        emit(error(e))
        return 1
    return 0
