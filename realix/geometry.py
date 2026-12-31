"""Parametric geometry and position-based fabric/strand dynamics. Y is up."""

import numpy as np
from math import sin, cos, pi


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def surface(p, n=None):
    h, w = p.shape[:2]
    if n is None:
        n = unit(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))
    i = (np.arange(h - 1)[:, None] * w + np.arange(w - 1)).ravel()
    faces = np.concatenate(
        [np.stack((i, i + 1, i + w), 1), np.stack((i + w, i + 1, i + w + 1), 1)]
    )
    return (
        list(zip(p.reshape(-1, 3).tolist(), n.reshape(-1, 3).tolist())),
        faces.tolist(),
    )


def shape(kind, center, radii, axis=(0, 1, 0)):
    y = unit(np.array(axis, float))
    z = unit(np.cross([1, 0, 0] if abs(y[0]) < 0.95 else [0, 0, 1], y))
    basis = np.stack((np.cross(y, z), y, z))
    a, b = np.meshgrid(np.linspace(0, 2 * pi, 65), np.linspace(-pi / 2, pi / 2, 33))
    if kind == "torus":
        b *= 2
        n = np.stack([np.cos(a) * np.cos(b), np.sin(b), -np.sin(a) * np.cos(b)], -1)
        ring = np.stack([np.cos(a), 0 * a, -np.sin(a)], -1)
        p = ring * radii[0] + n * radii[1]
    else:
        n = np.stack([np.cos(a) * np.cos(b), np.sin(b), -np.sin(a) * np.cos(b)], -1)
        p = n * radii
        n = unit(n / radii)
    return surface(p @ basis + center, n @ basis)


def suit():
    skin = (0.34, 0.135, 0.072, 0, 0.52, 0, 0, 0)
    armor = (0.035, 0.062, 0.09, 0.73, 0.29, 0, 0, 0)
    joint = (0.014, 0.019, 0.027, 0.16, 0.58, 0, 0, 0)
    gold = (0.82, 0.38, 0.08, 0.86, 0.23, 0, 0, 0)
    dark = (0.029, 0.012, 0.009, 0.03, 0.42, 0, 0, 0)

    def part(c, r, m, axis=(0, 1, 0)):
        return shape("sphere", c, r, axis), m

    def limb(a, b, w, m):
        d = np.subtract(b, a)
        return part(np.add(a, b) / 2, (w, np.linalg.norm(d) * 0.61, w), m, d)

    yield part((0, 1.21, 0), (0.202, 0.313, 0.135), joint)
    yield part((0, 1.36, 0.008), (0.245, 0.211, 0.153), armor)
    yield part((0, 1.025, 0), (0.188, 0.164, 0.132), armor)
    yield part((0, 1.115, 0), (0.199, 0.045, 0.148), gold)
    yield part((0, 1.552, 0), (0.073, 0.118, 0.074), skin)
    yield part((0, 1.717, 0), (0.113, 0.15, 0.122), skin)
    yield part((0, 1.766, -0.025), (0.123, 0.126, 0.127), dark)
    yield part((0, 1.694, 0.115), (0.019, 0.036, 0.02), skin)
    yield part(
        (0, 1.653, 0.103), (0.035, 0.005, 0.009), (0.26, 0.053, 0.039, 0, 0.6, 0, 0, 0)
    )
    yield part((0, 1.509, 0), (0.163, 0.051, 0.135), gold)
    for s in (-1, 1):
        yield part((s * 0.046, 1.725, 0.11), (0.022, 0.008, 0.007), dark)
        yield part((s * 0.046, 1.748, 0.106), (0.03, 0.005, 0.009), dark)
        yield part((s * 0.111, 1.70, 0), (0.018, 0.034, 0.02), skin)
        hip, knee, ankle = (
            (s * 0.099, 1.01, 0),
            (s * 0.152, 0.553, 0.018),
            (s * 0.202, 0.118, -0.01),
        )
        shoulder, elbow, wrist = (
            (s * 0.237, 1.43, 0),
            (s * 0.301, 1.156, -0.027),
            (s * 0.339, 0.911, 0.06),
        )
        for a, b, w, m in [
            (hip, knee, 0.104, joint),
            (knee, ankle, 0.082, armor),
            (shoulder, elbow, 0.078, joint),
            (elbow, wrist, 0.064, armor),
        ]:
            yield limb(a, b, w, m)
        yield part(shoulder, (0.103, 0.103, 0.13), armor)
        yield part((s * 0.237, 1.468, 0), (0.106, 0.041, 0.134), gold)
        yield part(elbow, (0.069, 0.075, 0.071), joint)
        yield part(wrist, (0.057, 0.047, 0.057), gold)
        yield part((s * 0.34, 0.838, 0.069), (0.048, 0.086, 0.055), joint)
        yield part(knee, (0.087, 0.094, 0.09), joint)
        yield part((s * 0.152, 0.553, 0.066), (0.087, 0.093, 0.056), gold)
        yield part((s * 0.202, 0.087, 0.054), (0.086, 0.087, 0.164), joint)
        yield part((s * 0.202, 0.172, 0), (0.084, 0.037, 0.09), gold)


class Wind:
    def __init__(self, strength):
        self.wind = strength
        v, u = np.mgrid[0:1:33j, -1:1:33j]
        self.cloth = np.stack(
            (
                u * (0.245 + 0.125 * v),
                1.51 - v * 1.11,
                -0.099 - 0.34 * v + 0.024 * np.cos(14 * u),
            ),
            -1,
        )
        a = np.linspace(0.12, pi - 0.12, 46)
        t = np.linspace(0, 1, 14)[:, None]
        self.hair = np.stack(
            (
                0.112 * np.cos(a) + 0.012 * np.sin(7 * t + a),
                1.79 - 0.398 * t + 0.015 * np.sin(21 * a),
                -0.04 - 0.088 * np.sin(a) - 0.22 * t,
            ),
            -1,
        )
        self.prev = [self.cloth.copy(), self.hair.copy()]
        self.time = 0
        self.rest = []
        for k, p in enumerate((self.cloth, self.hair)):
            links = []
            for axis in range(1 if k else 2):
                for gap in (1, 2):
                    a, b = self.ends(p, axis, gap)
                    links.append(
                        (axis, gap, np.linalg.norm(a - b, axis=2, keepdims=True))
                    )
            self.rest.append(links)

    @staticmethod
    def ends(p, axis, gap):
        q = p.swapaxes(0, axis)
        return q[:-gap], q[gap:]

    def step(self, dt):
        self.time += dt
        for k, p in enumerate((self.cloth, self.hair)):
            old = p.copy()
            wind = self.wind * (
                1 + 0.36 * np.sin(5 * self.time + p[..., 1] * 5 + p[..., 0] * 7)
            )
            p[1:] += 0.96 * (p - self.prev[k])[1:]
            p[1:, :, 1] -= 9.81 * dt * dt
            p[1:, :, 0] += wind[1:] * dt * dt
            p[1:, :, 2] -= (3 + wind[1:] * 0.58) * dt * dt
            self.prev[k] = old
            for _ in range(7):
                for axis, gap, length in self.rest[k]:
                    a, b = self.ends(p, axis, gap)
                    d = b - a
                    corr = 0.42 * (d - length * unit(d))
                    a += corr
                    b -= corr
                p[0] = old[0]
                p[1:, :, 2] = np.minimum(p[1:, :, 2], -0.156 if not k else -0.15)

    def meshes(self):
        yield surface(self.cloth), (0.44, 0.013, 0.022, 0.09, 0.48, 0, 0, 0)
        for i, line in enumerate(self.hair.transpose(1, 0, 2)):
            width = np.linspace(0.008, 0.001, len(line))[:, None] * np.array(
                [1.0, 0, 0.18 * sin(i)]
            )
            yield surface(np.stack([line - width, line + width], 1)), (
                0.041 + 0.018 * sin(i),
                0.015,
                0.008,
                0.02,
                0.39,
                0,
                0,
                0,
            )


class Drop:
    """Unit density spheres. Position in metres, velocity in metres per second."""

    def __init__(self, first, last, center, radius, bounce):
        self.span = slice(3 * first, 3 * last)
        self.start = np.array(center, float)
        self.p = self.start.copy()
        self.v = np.zeros(3)
        self.r = radius
        self.bounce = bounce


def integrate(bodies, dt):
    for b in bodies:
        b.v[1] -= 9.81 * dt
        b.p += b.v * dt
    for _ in range(4):
        for i, b in enumerate(bodies):
            for a in bodies[:i]:
                delta = b.p - a.p
                distance = np.linalg.norm(delta)
                overlap = a.r + b.r - distance
                if overlap <= 0:
                    continue
                normal = (
                    delta / distance if distance > 1e-9 else np.array([0.0, 1.0, 0.0])
                )
                share = b.r**3 / (a.r**3 + b.r**3)
                a.p -= normal * overlap * share
                b.p += normal * overlap * (1 - share)
                speed = min(0.0, np.dot(b.v - a.v, normal))
                impulse = -(1 + min(a.bounce, b.bounce)) * speed * normal
                a.v -= impulse * share
                b.v += impulse * (1 - share)
            if b.p[1] < b.r:
                b.p[1] = b.r
                if b.v[1] < 0:
                    b.v[1] = -b.v[1] * b.bounce if b.v[1] < -0.15 else 0
                    b.v[::2] *= 0.99


def beveled_box(center, size, radius):
    half = np.array(size) * 0.5
    inner = half - radius
    vertices, triangles = [], []

    def samples(k):
        t = np.linspace(0, 1, 14)
        end = inner[k] + radius * t
        return np.concatenate([-end[::-1], end])

    for k in range(3):
        for sign in (-1, 1):
            i, j = (k + 1) % 3, (k + 2) % 3
            u, v = np.meshgrid(samples(i) * sign, samples(j))
            cube = np.empty((*u.shape, 3))
            cube[..., k] = sign * half[k]
            cube[..., i] = u
            cube[..., j] = v
            closest = np.clip(cube, -inner, inner)
            normal = unit(cube - closest)
            vs, fs = surface(center + closest + radius * normal, normal)
            base = len(vertices)
            vertices.extend(vs)
            triangles.extend((a + base, b + base, c + base) for a, b, c in fs)
    return vertices, triangles


def sweep(points, radius):
    """Circular section transported along a cubic Bezier centerline."""
    a, b, c, d = np.asarray(points)
    t = np.linspace(0, 1, 97)[:, None]
    p = (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t**3 * d
    delta = np.gradient(p, axis=0)
    if (np.linalg.norm(delta, axis=1) < 1e-9).any():
        raise ValueError("Degenerate curve tangent")
    tangent = unit(delta)
    right = np.zeros_like(tangent)
    prev = np.eye(3)[np.argmin(abs(tangent[0]))]
    for i, n in enumerate(tangent):
        u = prev - n * np.dot(prev, n)
        if np.linalg.norm(u) < 1e-8:
            raise ValueError("Curve reverses too sharply")
        right[i] = prev = unit(u)
    angle = np.linspace(0, 2 * pi, 49)[None, :, None]
    normal = right[:, None] * np.cos(angle) + np.cross(tangent, right)[
        :, None
    ] * np.sin(angle)
    return surface(p[:, None, :] + normal * radius, normal)
