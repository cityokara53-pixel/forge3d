// Native bridge for extended scene files. Requires Node 18+.
const fs = require("node:fs");
global.R = require("./core.js");
const Exchange = require("./exchange.js");
async function compile() {
  let [input, output, time = "0"] = process.argv.slice(2);
  if (!input || !output || !/[.](r3d|rbc)$/.test(output))
    throw Error(
      "node bench/compile.cjs input.rlx output.r3d|output.rbc [seconds]",
    );
  const {sequence,sampleTrack}=await import("../sequence.mjs");
  const track=sequence(fs.readFileSync(input,"utf8"));
  let s = R.parse(track.source),
    model = R.bake(s),
    world = new R.World(s, model);
  if (!(+time >= 0 && +time <= s.duration)) throw Error("Invalid time");
  world.advance(+time);
  for(const name of track.keys.keys()) {
    if(!s.objects.some(o=>o.name===name&&!o.body&&!o.hidden))throw Error("Bad keyed object: "+name);
  }
  const pose={matrix(o){
    if(!track.keys.has(o.name)) return world.matrix(o);
    const v=sampleTrack(track.keys.get(o.name),+time);
    return R.trs(v.slice(0,3),R.rot(v.slice(3)),o.s);
  }};
  let data = Exchange.binary(s, model, pose, output.endsWith(".rbc"));
  fs.writeFileSync(output, new Uint8Array(data), { flag: "wx" });
  console.log(
    JSON.stringify({
      ok: true,
      objects: s.objects.length,
      bytes: data.byteLength,
      omitted: "surface textures and labels",
    }),
  );
}
compile().catch(e=>{
  console.error(JSON.stringify({ ok: false, error: e.message }));
  process.exitCode = 1;
});
