import sys, json, math, struct, argparse, difflib
from pathlib import Path
from assets import Library, ModelError


def lathe(points):
    # Chaikin corner cutting preserves monotone heights and nonnegative radii.
    for _ in range(2):
        smooth = [points[0]]
        for (r0, y0), (r1, y1) in zip(points, points[1:]):
            for t in (0.25, 0.75):
                smooth.append((r0 + t * (r1 - r0), y0 + t * (y1 - y0)))
        points = smooth + [points[-1]]
    rings = 192
    vertices = []
    faces = []
    for j, (r, y) in enumerate(points):
        a, b = points[max(0, j - 1)], points[min(len(points) - 1, j + 1)]
        dr, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dr, dy)
        if not length:
            raise ValueError("Profile points too close")
        for i in range(rings):
            t = i * math.tau / rings
            c, s = math.cos(t), math.sin(t)
            vertices.append(
                ((r * c, y, r * s), (dy * c / length, -dr / length, dy * s / length))
            )
            if j:
                u, v = j * rings + i, j * rings + (i + 1) % rings
                if points[j - 1][0]:
                    faces.append((u - rings, u, v - rings))
                if r:
                    faces.append((v - rings, u, v))
    return vertices, faces


def compile_scene(path, live=None):
    vertices, faces = [], []
    errors = []
    camera = (25.0, -45.0, 2.0)
    materials = {}
    library = Library(path.parent)
    seen = set()

    def error(code, message, fix):
        errors.append(
            dict(
                file=str(path),
                line=line,
                column=col,
                code=code,
                kind={
                    "RLX1001": "UnknownCommand",
                    "RLX2001": "InvalidArgument",
                    "RLX2002": "EmptyScene",
                    "RLX3001": "QualityViolation",
                    "RLX2003": "BudgetExceeded",
                }[code],
                message=message,
                fix=fix,
            )
        )

    def add(mesh, mat):
        vs, fs = mesh
        start = len(vertices)
        vertices.extend(struct.pack("<6f", *p, *n) for p, n in vs)
        faces.extend(
            struct.pack("<3I8f", start + a, start + b, start + c, *mat)
            for a, b, c in fs
        )

    def number(x, lo, hi):
        n = float(x)
        if not lo <= n <= hi:
            raise ValueError(f"{x} outside [{lo}, {hi}]")
        return n

    syntax = {
        "box": "box material x y z width height depth bevel",
        "sweep": "sweep material radius x:y:z x:y:z x:y:z x:y:z",
        "drop": "drop material x y z radius restitution",
        "sphere": "sphere material x y z rx ry rz",
        "torus": "torus material x y z major minor nx ny nz",
        "human": "human sentinel wind",
        "camera": "camera yaw sweep seconds",
        "material": "material name RRGGBB metallic roughness",
        "lathe": "lathe material radius:y radius:y ...",
        "asset": "asset name file.r3d fails MissingFile InvalidModel",
        "place": "place model.r3d x y z scale",
        "forge": "forge file.json",
        "quality": "quality cinematic",
        "shadows": "shadows on",
    }
    for line, raw in enumerate(path.read_text().splitlines(), 1):
        words = raw.split("//")[0].split()
        if not words:
            continue
        op, *args = words
        col = raw.index(op) + 1
        if op not in syntax:
            hint = difflib.get_close_matches(op, syntax, n=1)
            error(
                "RLX1001",
                f"Unknown command {op}",
                syntax[hint[0]] if hint else ", ".join(syntax),
            )
            continue
        try:
            if op in ("quality", "shadows"):
                if " ".join(words) != syntax[op]:
                    error("RLX3001", "Rendering policy locked", syntax[op])
            elif op in ("box", "sweep"):
                from geometry import beveled_box, sweep

                name, *params = args
                if name not in materials:
                    raise ValueError("Declare material first")
                if op == "box":
                    x, y, z, w, h, d, b = params
                    center = [number(v, -1000, 1000) for v in (x, y, z)]
                    size = [number(v, 0.001, 1000) for v in (w, h, d)]
                    bevel = number(b, 0.0001, min(size) * 0.4999)
                    mesh = beveled_box(center, size, bevel)
                else:
                    r, *control = params
                    curve = [
                        [number(v, -1000, 1000) for v in p.split(":")] for p in control
                    ]
                    if len(curve) != 4 or any(len(p) != 3 for p in curve):
                        raise ValueError("Four XYZ controls required")
                    mesh = sweep(curve, number(r, 0.0001, 1000))
                add(mesh, materials[name])
            elif op == "drop":
                from geometry import shape, Drop

                name, x, y, z, r, e = args
                if name not in materials:
                    raise ValueError("Declare material first")
                radius = number(r, 0.02, 100)
                center = (
                    number(x, -100, 100),
                    number(y, radius, 100),
                    number(z, -100, 100),
                )
                restitution = number(e, 0, 1)
                first = len(faces)
                add(shape("sphere", center, (radius,) * 3), materials[name])
                if live is not None:
                    live.append(Drop(first, len(faces), center, radius, restitution))
            elif op in ("sphere", "torus"):
                from geometry import shape

                name, x, y, z, *rest = args
                center = [number(v, -1000, 1000) for v in (x, y, z)]
                if name not in materials:
                    raise ValueError("Declare material first")
                if op == "sphere":
                    a, b, c = rest
                    mesh = shape(op, center, [number(v, 0.0001, 1000) for v in rest])
                else:
                    a, b, *direction = rest
                    radii = [number(v, 0.0001, 1000) for v in (a, b)]
                    axis = [number(v, -1000, 1000) for v in direction]
                    if (
                        len(axis) != 3
                        or sum(v * v for v in axis) < 1e-8
                        or radii[1] >= radii[0]
                    ):
                        raise ValueError("Use nonzero axis and minor < major")
                    mesh = shape(op, center, radii, axis)
                add(mesh, materials[name])
            elif op == "human":
                from geometry import suit, Wind

                preset, speed = args
                if preset != "sentinel" or op in seen:
                    raise ValueError("One sentinel per shot")
                wind = Wind(number(speed, 0, 15))
                seen.add(op)
                for mesh, mat in suit():
                    add(mesh, mat)
                if live is None:
                    for mesh, mat in wind.meshes():
                        add(mesh, mat)
                else:
                    live.append(wind)
            elif op == "asset":
                library.declare(*args)
            elif op == "place":
                filename, x, y, z, scale, *handlers = args
                offsets = [number(v, -10000, 10000) for v in (x, y, z)]
                scale = number(scale, 0.0001, 1000)
                blob = library.resolve(filename, handlers)
                magic, nv, nf = struct.unpack_from("<4sII", blob)
                stop = 12 + 24 * nv
                if magic != b"R3D1" or not nv or not nf or len(blob) != stop + 44 * nf:
                    raise ValueError("Invalid R3D1 model")
                start = len(vertices)
                for v in struct.iter_unpack("<6f", blob[12:stop]):
                    pos = [
                        number(a * scale + b if b else a * scale, -1e8, 1e8)
                        for a, b in zip(v, offsets)
                    ]
                    normal = [number(n, -1.01, 1.01) for n in v[3:]]
                    vertices.append(struct.pack("<6f", *pos, *normal))
                for a, b, c, *mat in struct.iter_unpack("<3I8f", blob[stop:]):
                    if max(a, b, c) >= nv or not all(0 <= x <= 1 for x in mat):
                        raise ValueError("Invalid R3D1 triangle")
                    faces.append(
                        struct.pack("<3I8f", start + a, start + b, start + c, *mat)
                    )
            elif op == "camera":
                if op in seen:
                    raise ValueError("Duplicate camera")
                yaw, sweep, duration = args
                camera = (
                    number(yaw, -360, 360),
                    number(sweep, -360, 360),
                    number(duration, 1, 60),
                )
                seen.add(op)
            elif op == "material":
                name, color, m, r = args
                if name in materials or len(color) != 6:
                    raise ValueError("Duplicate material or invalid RGB")
                materials[name] = (
                    *[(v / 255) ** 2.2 for v in bytes.fromhex(color)],
                    number(m, 0, 1),
                    number(r, 0.03, 1),
                    0,
                    0,
                    0,
                )
                if len(materials[name]) != 8:
                    raise ValueError("Invalid RGB")
            elif op == "lathe":
                name, *profile = args
                if name not in materials:
                    raise ValueError("Declare material first")
                points = [
                    (number(r, 0, 1000), number(y, -1000, 1000))
                    for r, y in (pair.split(":") for pair in profile)
                ]
                if (
                    len(points) < 3
                    or not any(r for r, y in points)
                    or any(a[1] >= b[1] for a, b in zip(points, points[1:]))
                ):
                    raise ValueError(
                        "Use 3+ points with increasing heights and positive width"
                    )
                add(lathe(points), materials[name])
            else:
                from forge_bridge import read

                (filename,) = args
                for vs, fs, mat in read(path.parent / filename):
                    add((vs, fs), mat)
        except ModelError as exc:
            error("RLX2001", str(exc), syntax[op])
            errors[-1].update(code="RLX2101", kind=exc.kind)
        except (
            ValueError,
            OSError,
            ImportError,
            KeyError,
            TypeError,
            OverflowError,
            AttributeError,
            struct.error,
            RecursionError,
        ) as exc:
            error("RLX2001", str(exc), syntax[op])
    if not faces and not errors:
        line = col = 1
        error("RLX2002", "Empty scene", syntax["lathe"])
    if max(len(vertices), len(faces)) > 5000000:
        error("RLX2003", "Scene exceeds memory budget", "Split into separate shots")
    if errors:
        return None, errors
    return (
        struct.pack("<4s3fII", b"RLX1", *camera, len(vertices), len(faces))
        + b"".join(vertices)
        + b"".join(faces),
        [],
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--model", action="store_true")
    parser.add_argument("--repair", action="store_true")
    args = parser.parse_args()
    try:
        data, errors = compile_scene(args.source)
        if args.repair and errors:
            lines = args.source.read_text().splitlines()
            for e in errors:
                i = e["line"] - 1
                if e["code"] == "RLX3001":
                    lines[i] = e["fix"]
                elif e["code"] == "RLX1001" and "," not in e["fix"]:
                    cmd = lines[i].split()[0]
                    if (
                        difflib.SequenceMatcher(None, cmd, e["fix"].split()[0]).ratio()
                        >= 0.8
                    ):
                        lines[i] = lines[i].replace(cmd, e["fix"].split()[0], 1)
            import tempfile

            # Preserve relative model paths by validating beside the source.
            with tempfile.NamedTemporaryFile(
                mode="w", dir=args.source.parent, suffix=".rlx"
            ) as tmp:
                tmp.write("\n".join(lines) + "\n")
                tmp.flush()
                data, remaining = compile_scene(Path(tmp.name))
                if not remaining:
                    repaired = args.source.with_suffix(".fixed.rlx")
                    with repaired.open("x") as f:
                        f.write(Path(tmp.name).read_text())
                    print(
                        json.dumps(
                            dict(ok=True, repaired=str(repaired), resolved=errors)
                        )
                    )
                    sys.exit(0)
        if not errors and not args.check and not args.repair:
            target = args.source.with_suffix(".r3d" if args.model else ".rbc")
            if args.model:
                data = b"R3D1" + data[16:]
            if target.resolve() == args.source.resolve():
                raise ValueError("Use .rlx source")
            target.write_bytes(data)
        print(json.dumps(dict(ok=not errors, errors=errors, bytes=len(data or b""))))
        sys.exit(int(bool(errors)))
    except (OSError, ValueError) as exc:
        print(
            json.dumps(dict(ok=False, errors=[dict(code="RLX0001", message=str(exc))]))
        )
        sys.exit(1)
