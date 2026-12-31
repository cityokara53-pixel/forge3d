// Pack constant meshes once, followed by one lightweight transform track per object.
const fs = require("node:fs"),
  R = require("./core.js");
const [file, dest, mode, rate] = process.argv.slice(2);
const s = R.parse(fs.readFileSync(file, "utf8")),
  m = R.bake(s),
  world = new R.World(s, m);
const groups = m.groups.filter((g) => !g.o.hidden);
const frames = mode === "png" ? 1 : Math.round(s.duration * Number(rate));
const { size, center } = R.bounds(m),
  camera = s.camera || [s.orbit?.[0] ?? 24, 18, size * 2.08, ...center];
if (!groups.length) throw Error("Empty view");
const labels = [],
  out = fs.openSync(dest, "wx");
function write(data) {
  let start = 0;
  while (start < data.byteLength)
    start += fs.writeSync(out, data, start, data.byteLength - start);
}
const u = (...x) => write(new Uint32Array(x)),
  f = (...x) => write(new Float32Array(x));
const moving = groups.some(
  (g) => g.o.body?.[0] === "dynamic" || g.o.spin.some((n) => n),
);
u(frames, groups.length, +moving);
f(size, ...center, ...camera, s.orbit?.[1] ?? 0, ...s.light);
for (let { batches } of groups) {
  u(batches.length);
  for (let { mesh, part, instances } of batches) {
    let a = s.mats[part.mat];
    u(
      mesh.v.length / 8,
      mesh.i.length,
      instances.length,
      R.finishes.indexOf(a.finish),
      mesh.label ? labels.push(mesh.label) : 0,
    );
    f(
      ...a.color
        .slice(1)
        .match(/../g)
        .map((x) => (parseInt(x, 16) / 255) ** 2.2),
      a.metal,
      a.rough,
    );
    write(mesh.v);
    write(mesh.i);
    write(new Float32Array(instances.flat()));
  }
}
for (let frame = 0; frame < (moving ? frames : 1); frame++) {
  world.advance(frame / Number(rate));
  for (let { o } of groups) f(...world.matrix(o));
}
fs.closeSync(out);
fs.writeFileSync(dest + ".json", JSON.stringify(labels));
