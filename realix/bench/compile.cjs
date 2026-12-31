// Native bridge for extended scene files. Requires Node 18+.
const fs = require("node:fs");
global.R = require("./core.js");
const Exchange = require("./exchange.js");
try {
  let [input, output, time = "0"] = process.argv.slice(2);
  if (!input || !output || !/[.](r3d|rbc)$/.test(output))
    throw Error(
      "node bench/compile.cjs input.rlx output.r3d|output.rbc [seconds]",
    );
  let s = R.parse(fs.readFileSync(input, "utf8")),
    model = R.bake(s),
    world = new R.World(s, model);
  if (!(+time >= 0 && +time <= s.duration)) throw Error("Invalid time");
  world.advance(+time);
  let data = Exchange.binary(s, model, world, output.endsWith(".rbc"));
  fs.writeFileSync(output, new Uint8Array(data), { flag: "wx" });
  console.log(
    JSON.stringify({
      ok: true,
      objects: s.objects.length,
      bytes: data.byteLength,
      omitted: "surface textures and labels",
    }),
  );
} catch (e) {
  console.error(JSON.stringify({ ok: false, error: e.message }));
  process.exitCode = 1;
}
