// Pack constant meshes once, followed by one lightweight transform track per object.
const fs = require("node:fs"),
  R = require("./core.js");
const [file, dest, mode, rate] = process.argv.slice(2);
async function pack() {
const { sequence, sampleTrack } = await import("../sequence.mjs");
const tracks = sequence(fs.readFileSync(file, "utf8"));
const s = R.parse(tracks.source),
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
for (const key of tracks.keys.keys()) {
  const obj=groups.find(g=>g.o.name===key);
  if (!obj || obj.o.body) throw Error("Bad keyed object: "+key);
}
const moving = tracks.keys.size>0 || groups.some(
  (g) => g.o.body?.[0] === "dynamic" || g.o.spin.some((n) => n),
);
u(frames, groups.length, +moving | (tracks.shots.length ? 2 : 0));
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
  for (const {o} of groups) {
    const keys=tracks.keys.get(o.name);
    if(!keys) f(...world.matrix(o));
    else {
      const v=sampleTrack(keys,frame/Number(rate));
      f(...R.trs(v.slice(0,3),R.rot(v.slice(3)),o.s));
    }
  }
}
if(tracks.shots.length){
  for(let i=0;i<frames;i++) f(...sampleTrack(tracks.shots,i/Number(rate),true));
}
fs.closeSync(out);
fs.writeFileSync(dest + ".json", JSON.stringify(labels));
}
pack().catch(e=>{console.error(e.message);process.exitCode=1});
