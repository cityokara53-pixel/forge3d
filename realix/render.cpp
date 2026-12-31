#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <stdexcept>
#include <vector>
using namespace std;
struct V {
  float x, y, z;
  float operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
  V operator+(V v) const { return {x + v.x, y + v.y, z + v.z}; }
  V operator-(V v) const { return {x - v.x, y - v.y, z - v.z}; }
  V operator*(float s) const { return {x * s, y * s, z * s}; }
  V operator*(V v) const { return {x * v.x, y * v.y, z * v.z}; }
};
float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
V cross(V a, V b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
V unit(V a) { return a * (1 / sqrtf(max(1e-20f, dot(a, a)))); }
V white{1, 1, 1};
struct Vertex {
  V p, n;
};
struct Surface {
  V color;
  float metal, rough;
  V emit;
};
struct Face {
  unsigned a, b, c;
  Surface mat;
};
static_assert(sizeof(Vertex) == 24 && sizeof(Face) == 44);
vector<Vertex> points;
vector<Face> faces;
struct Node {
  V lo = white * 1e30f, hi = white * -1e30f;
  int begin = 0, end = 0, left = 0, right = 0, axis = 0;
  void grow(V p) {
    lo = {min(p.x, lo.x), min(p.y, lo.y), min(p.z, lo.z)};
    hi = {max(p.x, hi.x), max(p.y, hi.y), max(p.z, hi.z)};
  }
};
vector<Node> tree;
int build(int a, int b) {
  Node n;
  int id = tree.size();
  tree.emplace_back();
  for (int i = a; i < b; i++) {
    auto &f = faces[i];
    for (auto j : {f.a, f.b, f.c})
      n.grow(points[j].p);
  }
  if (b - a <= 6) {
    n.begin = a;
    n.end = b;
  } else {
    V d = n.hi - n.lo;
    int k = n.axis = d.x > d.y ? (d.x > d.z ? 0 : 2) : (d.y > d.z ? 1 : 2);
    auto center = [k](const Face &f) {
      return points[f.a].p[k] + points[f.b].p[k] + points[f.c].p[k];
    };
    int mid = (a + b) / 2;
    nth_element(
        faces.begin() + a, faces.begin() + mid, faces.begin() + b,
        [&](const Face &l, const Face &r) { return center(l) < center(r); });
    n.left = build(a, mid);
    n.right = build(mid, b);
  }
  tree[id] = n;
  return id;
}
struct Ray {
  V o, d, inv;
  Ray(V o, V d)
      : o(o), d(d), inv{1 / (d.x ? d.x : 1e-25f), 1 / (d.y ? d.y : 1e-25f),
                        1 / (d.z ? d.z : 1e-25f)} {}
};
struct Hit {
  float t = 1e20f, u = 0, v = 0;
  int face = -1;
};
bool trace(int id, const Ray &r, Hit &hit, bool shadow = false) {
  auto &n = tree[id];
  V a = (n.lo - r.o) * r.inv, b = (n.hi - r.o) * r.inv;
  if (max({.00002f, min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)}) >
      min({hit.t, max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)}))
    return false;
  if (n.left) {
    bool rev = r.d[n.axis] < 0;
    bool first = trace(rev ? n.right : n.left, r, hit, shadow);
    if (first && shadow)
      return true;
    return trace(rev ? n.left : n.right, r, hit, shadow) || first;
  }
  bool found = false;
  for (int i = n.begin; i < n.end; i++) {
    auto &f = faces[i];
    V p = points[f.a].p, e = points[f.b].p - p, g = points[f.c].p - p;
    V h = cross(r.d, g);
    float det = dot(e, h);
    if (fabsf(det) < 1e-12f)
      continue;
    V s = r.o - p;
    float u = dot(s, h) / det;
    if (u < 0 || u > 1)
      continue;
    V q = cross(s, e);
    float v = dot(r.d, q) / det;
    if (v < 0 || v + u > 1)
      continue;
    float t = dot(g, q) / det;
    if (t > .00002f && t < hit.t) {
      hit = {t, u, v, i};
      found = true;
      if (shadow)
        return true;
    }
  }
  return found;
}
thread_local unsigned seed;
float rnd() {
  seed ^= seed << 13;
  seed ^= seed >> 17;
  seed ^= seed << 5;
  return (seed & 65535) / 65535.f - .5f;
}
V jitter() { return {rnd(), rnd(), rnd()}; }
V sky(V d) {
  float strip = powf(max(0.f, dot(d, unit({-.6f, .42f, -.7f}))), 22);
  return V{.16, .27, .46} * (.45f + max(d.y, 0.f)) + white * (strip * 4);
}
// Cosine-weighted hemisphere sample for diffuse transport.
V diffuseDirection(V n) {
  float radius = sqrtf(rnd() + .5f), phi = (rnd() + .5f) * 6.2831853f;
  V u = unit(cross(n, abs(n.y) < .9f ? V{0, 1, 0} : V{1, 0, 0}));
  return unit(u * (radius * cosf(phi)) + cross(n, u) * (radius * sinf(phi)) +
              n * sqrtf(max(0.f, 1 - radius * radius)));
}
V shade(Ray r, int depth) {
  Hit h;
  if (r.d.y < 0 && r.o.y > 0)
    h.t = -r.o.y / r.d.y;
  trace(0, r, h);
  if (h.t > 1e10f)
    return depth ? sky(r.d) : V{.025, .065, .13};
  V p = r.o + r.d * h.t, n{0, 1, 0};
  Surface m{{.045, .068, .105}, .35, .26, {}};
  if (h.face >= 0) {
    auto &f = faces[h.face];
    m = f.mat;
    n = unit(points[f.a].n * (1 - h.u - h.v) + points[f.b].n * h.u +
             points[f.c].n * h.v);
    if (dot(n, r.d) > 0)
      n = n * -1;
  }
  V origin = p + n * .00015f;
  V base = m.color * (1 - m.metal),
    spec = white * (.04f * (1 - m.metal)) + m.color * m.metal;
  V color = m.emit;
  auto light = [&](V l, V energy) {
    l = unit(l + jitter() * .28f);
    float nl = dot(n, l);
    Hit block;
    if (nl <= 0 || trace(0, {origin, l}, block, true))
      return;
    V half = unit(l - r.d);
    float nh = max(0.f, dot(n, half)), nv = max(.001f, -dot(n, r.d));
    float alpha = max(.012f, m.rough * m.rough), a2 = alpha * alpha;
    float denom = 1 + nh * nh * (a2 - 1), k = (m.rough + 1) * (m.rough + 1) / 8;
    float dist =
        a2 / (denom * denom * 4 * (nv * (1 - k) + k) * (nl * (1 - k) + k));
    V fresnel = spec + (white - spec) * powf(1 - max(0.f, dot(half, l)), 5);
    color = color + (base + fresnel * dist) * energy * nl;
  };
  light({-.7, 1, .65}, {1.65, 1.32, 1.03});
  light({.8, .55, -.8}, {.48, 1.02, 1.8});
  if (depth < 2) {
    // Choose a lobe and compensate by its selection probability.
    float prob = m.metal == 1.f ? 1.f : .22f + .65f * m.metal;
    if (rnd() + .5f >= prob) {
      if (m.metal < 1.f)
        color = color + shade({origin, diffuseDirection(n)}, depth + 1) * base *
                            (1.f / (1 - prob));
    } else {
      V bounce =
          unit(r.d - n * (2 * dot(n, r.d)) + jitter() * (m.rough * m.rough));
      V fresnel =
          spec + (white - spec) * powf(1 + clamp(dot(n, r.d), -1.f, 0.f), 5);
      if (dot(bounce, n) > 0)
        color = color + shade({origin, bounce}, depth + 1) * fresnel *
                            ((1 - .5f * m.rough) / prob);
    }
  }
  if (h.face < 0) {
    float fog = 1 - expf(-.035f * dot(p, p));
    color = color * (1 - fog) + V{.025, .065, .13} * fog;
  }
  return color;
}
int main(int argc, char **argv) try {
  if (argc < 2 || argc > 3 || (argc == 3 && string(argv[2]) != "still"))
    throw runtime_error("render scene.rbc [still]");
  ifstream file(argv[1], ios::binary);
  auto read = [&](void *p, size_t size) {
    if (!file.read((char *)p, size))
      throw runtime_error("truncated scene");
  };
  char magic[4];
  read(magic, 4);
  if (string(magic, 4) != "RLX1")
    throw runtime_error("format");
  float yaw, sweep, seconds;
  unsigned nv, nf;
  read(&yaw, 4);
  read(&sweep, 4);
  read(&seconds, 4);
  read(&nv, 4);
  read(&nf, 4);
  if (!nv || !nf || nv > 5000000 || nf > 5000000 ||
      !(seconds >= 1 && seconds <= 60 && abs(yaw) <= 360 && abs(sweep) <= 360))
    throw runtime_error("limits");
  points.resize(nv);
  faces.resize(nf);
  read(points.data(), nv * 24);
  read(faces.data(), nf * 44);
  Node bounds;
  for (auto v : points) {
    for (int k = 0; k < 3; k++)
      if (!(abs(v.p[k]) <= 1e8f && abs(v.n[k]) <= 1.01f))
        throw runtime_error("vertex");
    bounds.grow(v.p);
  }
  for (auto &f : faces) {
    if (max({f.a, f.b, f.c}) >= nv)
      throw runtime_error("index");
    for (float x : {f.mat.color.x, f.mat.color.y, f.mat.color.z, f.mat.metal,
                    f.mat.rough, f.mat.emit.x, f.mat.emit.y, f.mat.emit.z})
      if (!(x >= 0 && x <= 1))
        throw runtime_error("material");
  }
  V mid = (bounds.lo + bounds.hi) * .5f;
  mid.y = bounds.lo.y;
  V size = bounds.hi - bounds.lo;
  float scale = max({size.x, size.y, size.z});
  if (scale < 1e-7f)
    throw runtime_error("empty bounds");
  for (auto &v : points)
    v.p = (v.p - mid) * (2 / scale);
  build(0, nf);
  bool still = argc == 3;
  int w = still ? 1280 : 640, h = w * 9 / 16,
      frames = still ? 1 : round(seconds * 24), samples = still ? 32 : 6;
  vector<unsigned char> buf(w * h * 3);
  for (int frame = 0; frame < frames; frame++) {
    float angle = (yaw + sweep * frame / max(1, frames - 1)) * .017453293f;
    V target{0, size.y / scale, 0},
        eye = target + V{sinf(angle) * 4, 1.05f, cosf(angle) * 4},
        forward = unit(target - eye), right = unit(cross(forward, {0, 1, 0})),
        up = cross(right, forward);
#pragma omp parallel for schedule(dynamic, 4)
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        seed = (y * w + x + 1) * 2654435761u;
        V sum{};
        for (int i = 0; i < samples; i++) {
          V d =
              unit(forward * (h * 1.48f) + right * (x + .5f - w * .5f + rnd()) +
                   up * (h * .5f - y - .5f + rnd()));
          // Thin lens focused on the plane through the center of the subject.
          float phi = 6.2831853f * (rnd() + .5f),
                radius = .024f * sqrtf(rnd() + .5f);
          V lens =
              eye + right * (radius * cosf(phi)) + up * (radius * sinf(phi));
          V focal = eye + d * (dot(target - eye, forward) / dot(d, forward));
          sum = sum + shade({lens, unit(focal - lens)}, 0);
        }
        for (int k = 0; k < 3; k++) {
          float c = sum[k] / samples;
          float mapped =
              c * (2.51f * c + .03f) / (c * (2.43f * c + .59f) + .14f);
          buf[(y * w + x) * 3 + k] =
              255 * powf(clamp(mapped, 0.f, 1.f), 1 / 2.2f);
        }
      }
    if (fwrite(buf.data(), 1, buf.size(), stdout) != buf.size())
      return 1;
  }
} catch (exception &e) {
  fprintf(stderr, "RLX4001 %s\n", e.what());
  return 1;
}
