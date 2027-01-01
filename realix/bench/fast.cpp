// Realix tile rasterizer. Trusted local build stream from frames.cjs only.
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
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(float t) const { return {x * t, y * t, z * t}; }
  V operator*(V v) const { return {x * v.x, y * v.y, z * v.z}; }
};
const V Y{0, 1, 0}, W{1, 1, 1};
float sat(float x) { return clamp(x, 0.f, 1.f); }
float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
V unit(V a) { return a * (1 / sqrtf(max(1e-20f, dot(a, a)))); }
V cross(V a, V b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
float sq(float a) { return a * a; }
float fifth(float a) { return sq(sq(a)) * a; }
V mix(V a, V b, float t) { return a * (1 - t) + b * t; }
V polar(float a, float b) {
  a *= .01745329252f;
  b *= .01745329252f;
  return {sinf(a) * cosf(b), sinf(b), cosf(a) * cosf(b)};
}
struct Transform {
  float a[16];
  V axis(int k) const { return {a[k * 4], a[k * 4 + 1], a[k * 4 + 2]}; }
  V apply(V v) const {
    return axis(0) * v.x + axis(1) * v.y + axis(2) * v.z + axis(3);
  }
  V normal(V n) const {
    return unit(cross(axis(1), axis(2)) * n.x + cross(axis(2), axis(0)) * n.y +
                cross(axis(0), axis(1)) * n.z);
  }
};
struct View {
  V eye, z, x, y;
  int width, height;
  float scale;
  bool ortho;
  View(V look, V dir, float dist, int w, int h, float k, bool ortho)
      : eye(look + dir * dist), z(dir), x(unit(cross(Y, z))), y(cross(z, x)),
        width(w), height(h), scale(k), ortho(ortho) {}
  V project(V p) const {
    V v = p - eye;
    float d = -dot(z, v), k = ortho ? scale : scale / max(.00001f, d);
    return {width * .5f + dot(x, v) * k, height * .5f - dot(y, v) * k, d};
  }
};
struct Vertex {
  V pos, n;
  float u, v;
};
struct Point {
  V world, n, local;
  float u, v;
};
struct Surface {
  V base;
  float metal, rough;
};
struct Mesh {
  unsigned nv, ni, copies, finish, label;
  Surface style;
  vector<Vertex> vertices;
  vector<unsigned> indices;
  vector<Transform> transforms;
  int group;
  unsigned base;
};
struct Face {
  unsigned i, j, k, mesh;
};
struct Pixel {
  float z = 1e20f, u = 0, v = 0;
  int face = -1;
};
struct Mask {
  int width, height;
  vector<unsigned char> alpha;
};
vector<Mask> masks;
vector<Mesh> meshes;
vector<Face> faces;
vector<Point> points;
vector<Pixel> shadows;
constexpr int TILE = 32, S = 2048;
float span, lightPower;
ifstream input;
template <class T> void read(T &v) {
  if (!input.read(reinterpret_cast<char *>(&v), sizeof(v)))
    throw runtime_error("Incomplete frame stream");
}
template <class T> void arrayRead(vector<T> &a, unsigned n) {
  a.resize(n);
  if (!input.read(reinterpret_cast<char *>(a.data()), sizeof(T) * n))
    throw runtime_error("Missing geometry");
}
void update(const vector<Transform> &pose) {
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < (int)meshes.size(); k++) {
    auto &m = meshes[k];
    auto &t = pose[m.group];
    int i = m.base;
    for (auto &copy : m.transforms)
      for (auto &v : m.vertices) {
        V p = copy.apply(v.pos);
        points[i++] = {t.apply(p), t.normal(copy.normal(v.n)), p, v.u, v.v};
      }
  }
}
bool ink(int label, const Face &f, float x, float y) {
  auto &a = points[f.i];
  auto &b = points[f.j];
  auto &c = points[f.k];
  auto &mask = masks[label - 1];
  int u = (a.u + (b.u - a.u) * x + (c.u - a.u) * y) * mask.width,
      v = (a.v + (b.v - a.v) * x + (c.v - a.v) * y) * mask.height;
  return u >= 0 && v >= 0 && u < mask.width && v < mask.height &&
         mask.alpha[v * mask.width + u] > 100;
}
// Bin the triangle indices before rasterization so workers own disjoint pixels.
array<bool, (S / TILE) * (S / TILE)> occupied{};
void raster(const View &v, vector<Pixel> &buffer) {
  int w = v.width, h = v.height, cols = (w + TILE - 1) / TILE,
      rows = (h + TILE - 1) / TILE;
  vector<vector<int>> bins(cols * rows);
  vector<V> screen(points.size());
  // Clear shadow tiles only where the previous frame wrote a depth.
  if (v.ortho)
    buffer.resize(w * h);
  else
    buffer.assign(w * h, Pixel{});
  for (size_t i = 0; i < points.size(); i++)
    screen[i] = v.project(points[i].world);
  struct Setup {
    V a;
    float ux, uy, vx, vy;
    int x0, x1, y0, y1;
  };
  vector<Setup> work(faces.size());
  for (int i = 0; i < (int)faces.size(); i++) {
    auto f = faces[i];
    auto a = screen[f.i], b = screen[f.j], c = screen[f.k];
    if (min({a.z, b.z, c.z}) < .00001f)
      continue;
    float area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (abs(area) < 1e-7f)
      continue;
    int x0 = clamp(min({a.x, b.x, c.x}), 0.f, (float)w),
        x1 = clamp(max({a.x, b.x, c.x}), -1.f, w - 1.f);
    int y0 = clamp(min({a.y, b.y, c.y}), 0.f, (float)h),
        y1 = clamp(max({a.y, b.y, c.y}), -1.f, h - 1.f);
    if (x0 > x1 || y0 > y1)
      continue;
    work[i] = {a,
               (c.y - a.y) / area,
               (a.x - c.x) / area,
               (a.y - b.y) / area,
               (b.x - a.x) / area,
               x0,
               x1,
               y0,
               y1};
    for (int ty = y0 / TILE; ty <= y1 / TILE; ty++)
      for (int tx = x0 / TILE; tx <= x1 / TILE; tx++)
        bins[ty * cols + tx].push_back(i);
  }
#pragma omp parallel for schedule(dynamic, 8)
  for (int tile = 0; tile < (int)bins.size(); tile++) {
    int left = tile % cols * TILE, top = tile / cols * TILE;
    if (v.ortho) {
      if (occupied[tile])
        for (int r = top; r < top + TILE; r++)
          fill_n(buffer.data() + r * w + left, TILE, Pixel{});
      occupied[tile] = !bins[tile].empty();
    }
    for (int i : bins[tile]) {
      auto q = work[i];
      auto &f = faces[i];
      int tag = meshes[f.mesh].label;
      for (int y = max(top, q.y0); y <= min(q.y1, top + TILE - 1); y++)
        for (int x = max(left, q.x0); x <= min(q.x1, left + TILE - 1); x++) {
          float dx = x + .5f - q.a.x, dy = y + .5f - q.a.y;
          float u = q.ux * dx + q.uy * dy, t = q.vx * dx + q.vy * dy;
          if (u < -.000001f || t < -.000001f || u + t > 1.000001f)
            continue;
          float z;
          if (v.ortho)
            z = q.a.z * (1 - u - t) + u * screen[f.j].z + t * screen[f.k].z;
          else {
            float r = (1 - u - t) / q.a.z;
            u /= screen[f.j].z;
            t /= screen[f.k].z;
            z = 1 / (r + u + t);
            u *= z;
            t *= z;
          }
          Pixel &out = buffer[y * w + x];
          if (z < out.z && (!tag || ink(tag, f, u, t)))
            out = {z, u, t, i};
        }
    }
  }
}
float shadow(const View &lamp, V p, int radius) {
  V q = lamp.project(p);
  int x = q.x, y = q.y;
  if (x < radius || x >= S - radius || y < radius || y >= S - radius)
    return 1;
  if (!occupied[(y / TILE) * (S / TILE) + x / TILE]) {
    bool empty = true;
    for (int j = (y - radius) / TILE; j <= (y + radius) / TILE; j++)
      for (int i = (x - radius) / TILE; i <= (x + radius) / TILE; i++)
        empty = empty && !occupied[j * (S / TILE) + i];
    if (empty)
      return 1;
  }
  int sum = 0;
  for (int j = -radius; j <= radius; j++)
    for (int i = -radius; i <= radius; i++)
      sum += shadows[(y + j) * S + x + i].z < q.z - span * .0011f;
  return 1 - sum / sq(2 * radius + 1);
}
float randomGrain(V p) {
  unsigned i = unsigned(int(p.x * 630)) * 73856093u ^
               unsigned(int(p.y * 630)) * 19349663u ^
               unsigned(int(p.z * 630)) * 83492791u;
  i ^= i >> 13;
  i *= 0x85ebca6b;
  i ^= i >> 16;
  return (i & 65535) / 65535.f - .5f;
}
V shade(const View &view, const View &lamp, const Pixel &pix, int x, int y) {
  if (pix.face < 0) {
    V ray = view.x * (x + .5f - view.width * .5f) +
            view.y * (view.height * .5f - y - .5f) - view.z * view.scale;
    if (ray.y >= -.00001f || view.eye.y <= 0)
      return {.48, .56, .68};
    V p = view.eye - ray * (view.eye.y / ray.y);
    float r = dot(p, p) / sq(span);
    float vis = r > 6 ? 1 : shadow(lamp, p, 5);
    return mix({.48, .56, .68}, {1.19, 1.26, 1.39}, 1 / (1 + .61f * r)) *
           (.32f + .68f * vis);
  }
  auto &f = faces[pix.face];
  auto &m = meshes[f.mesh];
  auto &a = points[f.i];
  auto &b = points[f.j];
  auto &c = points[f.k];
  float u = pix.u, v = pix.v, w = 1 - u - v;
  V p = a.world * w + b.world * u + c.world * v,
    n = unit(a.n * w + b.n * u + c.n * v),
    obj = (a.local * w + b.local * u + c.local * v) * (1 / span);
  V eye = unit(view.eye - p);
  if (dot(n, eye) < 0)
    n = n * -1;
  float nv = sat(dot(n, eye));
  V refl = n * (2 * nv) - eye;
  auto [base, metal, r] = m.style;
  float g = randomGrain(obj);
  if (m.finish == 1) {
    float streak = randomGrain(obj * V{.09, 3.5, .31});
    base = base * (1 + .14f * streak + .07f * g);
    r += .07f * streak;
  }
  if (m.finish == 2 || m.finish == 4 || m.finish == 8) {
    float grain = randomGrain(obj * .44f);
    base = base * (1 + .38f * grain + .07f * g);
    n = unit(n + V{g, grain, g * grain} * (m.finish == 4 ? .055f : .20f));
  }
  if (m.finish == 3)
    base = base * (.81f +
                   .15f * sinf(obj.y * 822 + obj.z * 366 +
                               4 * sinf(obj.x * 40 + 2 * sinf(obj.y * 160))) +
                   .05f * g);
  if (m.finish == 7)
    r += .075f * sinf(sqrtf(sq(obj.x) + sq(obj.z)) * 2900);
  r = clamp(r, .035f, 1.f);
  V f0 = mix(W * .04f, base, metal), diff = base * (1 - metal);
  auto light = [&](V l) {
    float nl = sat(dot(n, l));
    V h = unit(l + eye);
    float nh = sat(dot(n, h)), k = sq(1 + r) * .125f, a2 = sq(sq(r));
    float d = a2 / max(1e-6f, sq(nh * nh * (a2 - 1) + 1) * 4.f *
                                  (nl * (1 - k) + k) * (nv * (1 - k) + k));
    return (diff + mix(f0, W, fifth(1 - sat(dot(eye, h)))) * min(d, 18.f)) * nl;
  };
  float vis = shadow(lamp, p + n * (span * .0006f), 1);
  float box = sat((dot(refl, V{-.59, .66, .46}) - .88f) * 28);
  float strip = sat((abs(refl.x) - .86f) * 12) * sat((refl.y + .28f) * 6);
  V env = V{.21, .24, .3} * (1 + refl.y * .78f) +
          W * ((box * 2.5f + strip * 1.75f) * (1 - r));
  V col = diff * (.37f + .19f * n.y) +
          env * mix(f0, W, fifth(1 - nv)) * (1 - .65f * r);
  col = col + light(lamp.z) * vis * lightPower +
        light({.664f, .374f, -.647f}) * V{.54, .61, .78};
  if (m.finish == 5) {
    float r0 =
        sqrtf(sq(obj.x + .019f * eye.x) + sq(obj.y + .019f * eye.y)) * 7.1f;
    V tint = mix({.015, .15, .10}, {.14, .031, .25}, sat(r0));
    col =
        col * .16f + env * (W * .043f + tint * .26f) +
        tint * (.03f + .026f * sq(sinf(26 * r0)) + .17f * sat((r0 - .45f) * 3));
    col = col +
          V{.88, .95, 1} *
              sat(2 - 260 * sq(refl.x + .32f) - 1350 * sq(refl.y - .52f)) *
              sat(refl.z * 4) +
          V{.08, .2, .23} *
              sat(1.5f - 650 * sq(refl.x + .65f) - 44 * sq(refl.y - .17f)) +
          V{.005, .06, .05} *
              sat(1 - 8 * sq(refl.x - .19f) - 3 * sq(refl.y + .3f));
  }
  if (m.finish == 9)
    col = col + base * 2;
  return col;
}
unsigned char encode(float v) {
  v = max(v, 0.f);
  return (unsigned char)(255 * sqrtf(sat(v * (2.51f * v + .03f) /
                                         (v * (2.43f * v + .59f) + .14f))));
}
int main(int argc, char **argv) try {
  if (argc != 3)
    return 2;
  input.open(argv[1], ios::binary);
  unsigned frames, groups, moving;
  V center;
  float yaw, pitch, dist, sweep, az, el;
  V target;
  read(frames);
  read(groups);
  read(moving);
  read(span);
  read(center);
  read(yaw);
  read(pitch);
  read(dist);
  read(target);
  read(sweep);
  read(az);
  read(el);
  read(lightPower);
  for (unsigned k = 0; k < groups; k++) {
    unsigned count;
    read(count);
    for (unsigned j = 0; j < count; j++) {
      Mesh m;
      m.group = k;
      read(m.nv);
      read(m.ni);
      read(m.copies);
      read(m.finish);
      read(m.label);
      read(m.style);
      arrayRead(m.vertices, m.nv);
      arrayRead(m.indices, m.ni);
      arrayRead(m.transforms, m.copies);
      m.base = points.size();
      points.resize(m.base + m.nv * m.copies);
      for (unsigned l = 0; l < m.copies; l++)
        for (unsigned i = 0; i < m.ni; i += 3) {
          unsigned offset = m.base + l * m.nv;
          faces.push_back({m.indices[i] + offset, m.indices[i + 1] + offset,
                           m.indices[i + 2] + offset, (unsigned)meshes.size()});
        }
      meshes.push_back(move(m));
    }
  }
  vector<Transform> pose;
  arrayRead(pose, groups);
  auto start = input.tellg();
  bool scripted = moving & 2;
  moving &= 1;
  input.seekg((moving ? frames - 1 : 0) * groups * sizeof(Transform), ios::cur);
  vector<array<float,6>> shots;
  if (scripted) arrayRead(shots, frames);
  unsigned count;
  read(count);
  masks.resize(count);
  for (auto &m : masks) {
    read(m.width);
    read(m.height);
    arrayRead(m.alpha, m.width * m.height);
  }
  input.seekg(start);
  int width = stoi(argv[2]), height = width * 9 / 16;
  vector<unsigned char> image(width * height * 3);
  vector<Pixel> data;
  View light(center, polar(az, el), span * 2, S, S, .405f * S / span, true);
  for (unsigned frame = 0; frame < frames; frame++) {
    if (!frame || moving) {
      if (frame)
        arrayRead(pose, groups);
      update(pose);
      raster(light, shadows);
    }
    if (!frame || moving || scripted || sweep != 0) {
      if (scripted) {
        const auto &k=shots[frame];
        yaw=k[0]; pitch=k[1]; dist=k[2]; sweep=0;
        target={k[3],k[4],k[5]};
      }
      View cam(target, polar(yaw + sweep * frame / max(1u, frames - 1), pitch),
               dist, width, height, .5f * height / tanf(.27925268f), false);
      raster(cam, data);
#pragma omp parallel for schedule(dynamic, 8)
      for (int y = 0; y < height; y++)
        for (int x = 0; x < width; x++) {
          int i = y * width + x;
          V c = shade(cam, light, data[i], x, y);
          image[i * 3] = encode(c.x);
          image[i * 3 + 1] = encode(c.y);
          image[i * 3 + 2] = encode(c.z);
        }
    }
    if (fwrite(image.data(), 1, image.size(), stdout) != image.size())
      return 1;
  }
} catch (exception &e) {
  fprintf(stderr, "%s\n", e.what());
  return 1;
}
