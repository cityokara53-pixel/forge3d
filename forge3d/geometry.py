"""Indexed triangle surfaces in right-handed Y-up coordinates."""

from dataclasses import dataclass, field
from math import atan2, cos, isfinite, pi, sin, sqrt, tau


class Invalid(ValueError):
    """An actionable error in an asset description."""


def require(ok, msg):
    if not ok:
        raise Invalid(msg)


def number(x, name="number", low=-10000, high=10000):
    require(
        type(x) in (float, int) and low <= x <= high and isfinite(x),
        f"{name} must be a finite number in [{low}, {high}]",
    )
    return float(x)


def vector(x, name="vector", n=3, low=-10000, high=10000):
    require(isinstance(x, (tuple, list)) and len(x) == n, f"{name} must have {n} numbers")
    return tuple(number(y, name, low, high) for y in x)


def integer(x, name, low, high):
    require(type(x) is int and low <= x <= high, f"{name} must be an integer in [{low}, {high}]")
    return x


def add(a, b):
    return a[0] + b[0], a[1] + b[1], a[2] + b[2]


def sub(a, b):
    return a[0] - b[0], a[1] - b[1], a[2] - b[2]


def mul(a, s):
    return a[0] * s, a[1] * s, a[2] * s


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a, b):
    x, y, z = a
    i, j, k = b
    return y * k - z * j, z * i - x * k, x * j - y * i


def norm(a):
    length = sqrt(dot(a, a))
    require(
        length > 1e-13, "Degenerate geometry. Check for repeated points, zero area or a reversed path"
    )
    return mul(a, 1 / length)


@dataclass
class Mesh:
    p: list = field(default_factory=list)
    n: list = field(default_factory=list)
    uv: list = field(default_factory=list)
    faces: list = field(default_factory=list)

    def point(self, p, n, uv):
        self.p.append(p)
        self.n.append(n)
        self.uv.append(uv)
        return len(self.p) - 1

    def grid(self, start, width, height=1):
        for j in range(height):
            for i in range(width):
                a = start + j * (width + 1) + i
                b = a + width + 1
                self.faces.extend(((a, a + 1, b), (b, a + 1, b + 1)))

    def triangle(self, a, b, c):
        normal = norm(cross(sub(b, a), sub(c, a)))
        i = len(self.p)
        for p, uv in zip((a, b, c), ((0, 0), (1, 0), (0, 1))):
            self.point(p, normal, uv)
        self.faces.append((i, i + 1, i + 2))


def circle(n):
    return [(sin(tau * (i % n) / n), cos(tau * (i % n) / n)) for i in range(n + 1)]


def box(d, segments):
    size = vector(d.get("size", [1] * 3), "size", low=0.0001)
    radius = number(d.get("bevel", 0), "bevel", 0, min(size) / 2)
    m = Mesh()
    half = [v / 2 for v in size]

    # The six patches meet on matching vertices along each bevel.
    def steps(h):
        if not radius:
            return [-h, h]
        k = max(1, segments // 8)
        vals = [h - radius + radius * i / k for i in range(k + 1)]
        return [-v for v in reversed(vals) if v > 0] + vals

    for i in range(3):
        for sign in (-1, 1):
            u, v = (i + sign) % 3, (i - sign) % 3
            xs, ys = steps(half[u]), steps(half[v])
            start = len(m.p)
            for y in ys:
                for x in xs:
                    p = [0.0] * 3
                    p[i], p[u], p[v] = half[i] * sign, x, y
                    if radius:
                        inner = tuple(min(h - radius, max(radius - h, s)) for s, h in zip(p, half))
                        normal = norm(sub(p, inner))
                        p = add(inner, mul(normal, radius))
                    else:
                        normal = [0] * 3
                        normal[i] = sign
                    m.point(tuple(p), tuple(normal), (0.5 + x / size[u], 0.5 - y / size[v]))
            m.grid(start, len(xs) - 1, len(ys) - 1)
    return m


def revolve(rows, n):
    # Rows are (radius, y, radial normal, vertical normal). Repeated rings
    # support sharp edges, coincident poles never produce zero-area triangles.
    m = Mesh()
    ring = circle(n)
    lengths = [0.0]
    for a, b in zip(rows, rows[1:]):
        lengths.append(lengths[-1] + sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2))
    require(lengths[-1] > 0, "Profile must have nonzero length")
    prev = None
    for (r, y, nr, ny), length in zip(rows, lengths):
        base = len(m.p)
        for i, (s, c) in enumerate(ring):
            m.point((r * s, y, r * c), (nr * s, ny, nr * c), (i / n, 1 - length / lengths[-1]))
        if prev and (r, y) != prev:
            start = base - n - 1
            for j in range(n):
                a, b = start + j, base + j
                if prev[0]:
                    m.faces.append((a, a + 1, b))
                if r:
                    m.faces.append((b, a + 1, b + 1))
        prev = r, y
    return m


def round_shape(d, n):
    kind = d["type"]
    r = number(d.get("radius", 0.5), "radius", 0.0001)
    if kind in ("sphere", "capsule"):
        h = (
            number(d.get("height", 2 * r + 1), "height", 2 * r, 30000) / 2 - r
            if kind == "capsule"
            else 0
        )
        k = max(2, n // 4)
        rows = []
        for i in range(-k, k + 1):
            a = pi * i / (2 * k)
            c = 0 if abs(i) == k else cos(a)
            rows.append((r * c, r * sin(a) + (-h if i <= 0 else h), c, sin(a)))
            if h and i == 0:
                rows.append((r, h, 1, 0))
    elif kind == "torus":
        t = number(d.get("tube", r * 0.25), "tube", 0.00001, r * 0.99999)
        rows = [(r + t * c, t * s, c, s) for s, c in circle(max(6, n // 2))]
    else:
        h = number(d.get("height", 1), "height", 0.0001) / 2
        top = number(d.get("top", 0 if kind == "cone" else r), "top", 0)
        b = number(d.get("bevel", 0), "bevel", 0, min(h, r, top))
        if b:
            require(top == r, "Bevel requires equal cylinder radii")
            k = max(2, n // 8)
            rows = [(0, -h, 0, -1)]
            for side in (-1, 1):
                for i in range(k + 1):
                    a = pi / 2 * ((i / k - 1) if side == -1 else i / k)
                    c = 0.0 if abs(a) == pi / 2 else cos(a)
                    rows.append((r - b + b * c, side * (h - b) + b * sin(a), c, sin(a)))
            rows.append((0, h, 0, 1))
        else:
            a = atan2(r - top, 2 * h)
            rows = [(0, -h, 0, -1), (r, -h, 0, -1), (r, -h, cos(a), sin(a)), (top, h, cos(a), sin(a))]
            if top:
                rows.extend([(top, h, 0, 1), (0, h, 0, 1)])
    return revolve(rows, n)


def points(d, key, dim, minimum, limit):
    arr = d.get(key)
    require(
        isinstance(arr, list) and minimum <= len(arr) <= limit,
        f"{key} needs {minimum} to {limit} points",
    )
    return [vector(p, key, dim) for p in arr]


def lathe(d, n):
    profile = points(d, "profile", 2, 2, 256)
    smooth = d.get("smooth", False)
    require(type(smooth) is bool, "smooth must be true or false")
    require(all(r >= 0 for r, y in profile), "Radii must be nonnegative")
    rows = []
    for i, ((r, y), (u, v)) in enumerate(zip(profile, profile[1:])):
        require(r + u > 0, "Consecutive profile radii cannot both be zero")
        normal = norm((v - y, r - u, 0))[:2]
        if i and smooth:
            avg = norm((rows[-1][2] + normal[0], rows[-1][3] + normal[1], 0))
            rows[-1] = (r, y, *avg[:2])
        else:
            rows.append((r, y, *normal))
        rows.append((u, v, *normal))
    return revolve(rows, n)


def tube(d, n):
    path = points(d, "path", 3, 2, 256)
    r = number(d.get("radius", 0.05), "radius", 0.0001)
    directions = [norm(sub(q, p)) for p, q in zip(path, path[1:])]
    m = Mesh()
    ring = circle(n)
    # Parallel transport a stable local frame along the path.
    u = min(((1, 0, 0), (0, 1, 0), (0, 0, 1)), key=lambda a: abs(dot(a, directions[0])))
    prev = None
    for j, p in enumerate(path):
        t = norm(add(directions[max(0, j - 1)], directions[min(j, len(directions) - 1)]))
        if prev:
            k = cross(prev, t)
            require(1 + dot(prev, t) > 1e-9, "Path cannot turn back on itself")
            u = add(u, add(cross(k, u), mul(cross(k, cross(k, u)), 1 / (1 + dot(prev, t)))))
        v = norm(cross(t, u))
        u = cross(v, t)
        prev = t
        for i, (s, c) in enumerate(ring):
            normal = add(mul(u, c), mul(v, s))
            m.point(add(p, mul(normal, r)), normal, (i / n, j / (len(path) - 1)))
    m.grid(0, n, len(path) - 1)
    for bottom in (True, False):
        center = path[0] if bottom else path[-1]
        normal = mul(directions[0], -1) if bottom else directions[-1]
        base = 0 if bottom else (len(path) - 1) * (n + 1)
        start = m.point(center, normal, (0.5, 0.5))
        for i, (s, c) in enumerate(ring):
            m.point(m.p[base + i], normal, (0.5 + c / 2, 0.5 + s / 2))
            if i:
                a, b = start + i, start + i + 1
                m.faces.append((start, b, a) if bottom else (start, a, b))
    return m


def turn(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])


def extrude(d, n):
    poly = points(d, "points", 2, 3, 128)
    h = number(d.get("depth", 0.2), "depth", 0.0001) / 2
    if poly[0] == poly[-1]:
        poly.pop()
    area = sum(turn((0, 0), a, b) for a, b in zip(poly, poly[1:] + poly[:1]))
    require(abs(area) > 1e-12, "Invalid polygon area")
    if area < 0:
        poly.reverse()
    m = Mesh()
    for i, b in enumerate(poly):
        a = poly[i - 1]
        for j, dest in enumerate(poly):
            src = poly[j - 1]
            if not set((a, b)).intersection((src, dest)):
                require(
                    not (
                        turn(a, b, src) * turn(a, b, dest) < 0
                        and turn(src, dest, a) * turn(src, dest, b) < 0
                    ),
                    "Polygon crosses itself",
                )
        m.triangle((*a, -h), (*b, -h), (*b, h))
        m.triangle((*a, -h), (*b, h), (*a, h))
    # Ear clipping handles simple concave outlines.
    while len(poly) >= 3:
        for i, b in enumerate(poly):
            a, c = poly[i - 1], poly[(i + 1) % len(poly)]
            if turn(a, b, c) <= 1e-13:
                continue
            if any(
                min(turn(a, b, p), turn(b, c, p), turn(c, a, p)) >= 0
                for p in poly
                if p not in (a, b, c)
            ):
                continue
            m.triangle((*a, h), (*b, h), (*c, h))
            m.triangle((*c, -h), (*b, -h), (*a, -h))
            poly.pop(i)
            break
        else:
            raise Invalid("Use a simple polygon without duplicate points or crossings")
    return m


def custom(d, n):
    vertices = points(d, "vertices", 3, 3, 30000)
    faces = d.get("faces")
    require(
        isinstance(faces, list) and 1 <= len(faces) <= 50000, "Expected 1 to 50000 triangular faces"
    )
    m = Mesh()
    for f in faces:
        require(isinstance(f, list) and len(f) == 3, "Expected triangular faces")
        m.triangle(*(vertices[integer(i, "face index", 0, len(vertices) - 1)] for i in f))
    return m


SHAPES = {
    "box": (box, {"size", "bevel"}),
    "sphere": (round_shape, {"radius"}),
    "capsule": (round_shape, {"radius", "height"}),
    "cylinder": (round_shape, {"radius", "height", "top", "bevel"}),
    "cone": (round_shape, {"radius", "height", "top"}),
    "torus": (round_shape, {"radius", "tube"}),
    "lathe": (lathe, {"profile", "smooth"}),
    "tube": (tube, {"radius", "path"}),
    "extrude": (extrude, {"points", "depth"}),
    "mesh": (custom, {"vertices", "faces"}),
}
