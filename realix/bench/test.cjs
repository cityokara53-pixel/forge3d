const fs = require("node:fs"),
  assert = require("node:assert/strict");
global.R = require("./core.js");
const exchange = require("./exchange.js");
function scene(k) {
  return R.parse(fs.readFileSync(__dirname + "/scenes/" + k + ".rlx", "utf8"));
}
for (let file of fs.readdirSync(__dirname + "/scenes")) {
  let s = scene(file.slice(0, -4)),
    m = R.bake(s);
  assert.equal(R.write(R.parse(R.write(s))), R.write(s));
  let w = new R.World(s, m);
  let data = exchange.binary(s, m, w);
  let ints = new Uint32Array(data),
    v = new Float32Array(data);
  assert.equal(data.byteLength, 12 + ints[1] * 24 + ints[2] * 44);
  assert(v.every(Number.isFinite));
  for (let i = 0; i < ints[1]; i++) {
    let off = 6 * i + 6;
    assert(Math.abs(Math.hypot(v[off], v[off + 1], v[off + 2]) - 1) < 1e-4);
  }
  if (!m.groups.some((g) => g.batches.some((b) => b.mesh.label))) {
    let glb = exchange.glb(s, m, w);
    assert.equal(new Uint32Array(glb.buffer)[2], glb.length);
  }
  w.advance(1);
  assert(w.list.every((b) => b.p.every(Number.isFinite)));
  console.log("OK", file, m.tris);
}
for (let text of [
  "quality low",
  "shadows off",
  "sphere x 0 0 0 1 1 1",
  "material hi 234567 1 0",
  "object Hi 1 2 3\nend",
  "gravity nan",
])
  assert.throws(() => R.parse(text));
let s = R.parse("material X ABCDEF 0 .5\ndrop X 0 2 0 .5 .5"),
  model = R.bake(s),
  w = new R.World(s, model);
w.advance(0.6);
assert(w.list[0].v[1] > 0);
w.advance(3);
assert(Math.abs(w.list[0].p[1] - 0.5) < 0.003);
let q = R.parse("material X ABCDEF 0 .5\nextrude X .2 0:0 1:0 1:1 .6:.5 0:1");
assert.equal(R.bake(q).tris, 16);
let again = R.bake(q);
assert.equal(
  again.groups[0].batches[0].mesh,
  R.bake(q).groups[0].batches[0].mesh,
);
console.log(
  "PASS • scene round trips, finite normals, binary sizes, gravity, reuse, concave extrusion, policy locks",
);
