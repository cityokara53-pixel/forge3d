const Exchange = (() => {
  const rgb = (style) =>
    style.color
      .slice(1)
      .match(/../g)
      .map((x) => (parseInt(x, 16) / 255) ** 2.2);
  function binary(s, model, world, rbc = false) {
    let total = 0,
      faces = 0,
      entries = [];
    for (let { o, batches } of model.groups)
      if (!o.hidden)
        for (let { mesh, instances, part } of batches)
          if (!mesh.label)
            for (let local of instances) {
              total += mesh.v.length / 8;
              faces += mesh.i.length / 3;
              if (total > 5000000 || faces > 5000000)
                throw Error("Native mesh budget exceeded");
              entries.push([
                mesh,
                R.mm(world.matrix(o), local),
                s.mats[part.mat],
              ]);
            }
    if (!faces) throw Error("No visible surfaces");
    const header = rbc ? 24 : 12,
      buffer = new ArrayBuffer(header + total * 24 + faces * 44),
      u = new Uint32Array(buffer),
      f = new Float32Array(buffer);
    new Uint8Array(buffer).set(new TextEncoder().encode(rbc ? "RLX1" : "R3D1"));
    if (rbc)
      f.set(
        [s.camera?.[0] ?? s.orbit?.[0] ?? 24, s.orbit?.[1] ?? 0, s.duration],
        1,
      );
    u.set([total, faces], header / 4 - 2);
    let vertex = 0,
      face = header / 4 + total * 6;
    for (let [{ v, i }, m, mat] of entries) {
      let base = vertex,
        n = R.normalMatrix(m),
        c = rgb(mat),
        style = [
          ...c,
          mat.metal,
          mat.rough,
          ...(mat.finish === "emissive" ? c : [0, 0, 0]),
        ];
      for (let j = 0; j < v.length; j += 8) {
        let p = R.tx(m, [v[j], v[j + 1], v[j + 2]]),
          normal = R.unit(R.vector(n, [v[j + 3], v[j + 4], v[j + 5]]));
        f.set(p, header / 4 + vertex * 6);
        f.set(normal, header / 4 + vertex * 6 + 3);
        vertex++;
      }
      for (let k = 0; k < i.length; k += 3) {
        u.set([base + i[k], base + i[k + 1], base + i[k + 2]], face);
        f.set(style, face + 3);
        face += 11;
      }
    }
    return buffer;
  }
  function glb(s, model, world) {
    let doc = {
        asset: { version: "2.0", generator: "Realix Studio" },
        scene: 0,
        scenes: [{ nodes: [] }],
        nodes: [],
        meshes: [],
        materials: [],
        bufferViews: [],
        accessors: [],
        buffers: [{}],
      },
      pieces = [],
      size = 0;
    const view = (data, attrs = {}) => {
      let v = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      pieces.push([size, v]);
      let n =
        doc.bufferViews.push({
          buffer: 0,
          byteOffset: size,
          byteLength: v.byteLength,
          ...attrs,
        }) - 1;
      size += Math.ceil(v.byteLength / 4) * 4;
      return n;
    };
    const accessor = (v, off, count, type, componentType = 5126, extra = {}) =>
      doc.accessors.push({
        bufferView: v,
        byteOffset: off,
        componentType,
        count,
        type,
        ...extra,
      }) - 1;
    const mapping = new Map(),
      materialIDs = new Map();
    for (let { o, batches } of model.groups)
      if (!o.hidden) {
        let parent = { name: o.name, matrix: world.matrix(o), children: [] };
        doc.scenes[0].nodes.push(doc.nodes.push(parent) - 1);
        for (let { mesh, part, instances } of batches) {
          let { v, i, label } = mesh,
            mid = part.mat + (label ? " " + label : "");
          if (!materialIDs.has(mid)) {
            let mat = s.mats[part.mat],
              pbr = {
                baseColorFactor: [...rgb(mat), 1],
                metallicFactor: mat.metal,
                roughnessFactor: mat.rough,
              };
            let definition = {
              name: mid,
              pbrMetallicRoughness: pbr,
              doubleSided: true,
            };
            if (mat.finish === "emissive") definition.emissiveFactor = rgb(mat);
            if (label) {
              doc.images ??= [];
              doc.textures ??= [];
              let png = Renderer.textMap(label)
                .toDataURL("image/png")
                .split(",")[1];
              let source =
                doc.images.push({
                  mimeType: "image/png",
                  bufferView: view(
                    Uint8Array.from(atob(png), (x) => x.charCodeAt(0)),
                  ),
                }) - 1;
              pbr.baseColorTexture = {
                index: doc.textures.push({ source }) - 1,
              };
              definition.alphaMode = "MASK";
              definition.alphaCutoff = 0.3;
            }
            materialIDs.set(mid, doc.materials.push(definition) - 1);
          }
          if (!mapping.has(mesh)) {
            let lo = [Infinity, Infinity, Infinity],
              hi = lo.map((x) => -x);
            for (let k = 0; k < v.length; k += 8)
              for (let d = 0; d < 3; d++) {
                lo[d] = Math.min(lo[d], v[k + d]);
                hi[d] = Math.max(hi[d], v[k + d]);
              }
            let vertex = view(v, { byteStride: 32, target: 34962 }),
              count = v.length / 8;
            let attributes = {
              POSITION: accessor(vertex, 0, count, "VEC3", 5126, {
                min: lo,
                max: hi,
              }),
              NORMAL: accessor(vertex, 12, count, "VEC3"),
            };
            if (label)
              attributes.TEXCOORD_0 = accessor(vertex, 24, count, "VEC2");
            mapping.set(mesh, {
              attributes,
              indices: accessor(
                view(i, { target: 34963 }),
                0,
                i.length,
                "SCALAR",
                5125,
              ),
            });
          }
          let id =
            doc.meshes.push({
              primitives: [
                { ...mapping.get(mesh), material: materialIDs.get(mid) },
              ],
            }) - 1;
          for (let m of instances)
            parent.children.push(doc.nodes.push({ mesh: id, matrix: m }) - 1);
        }
      }
    if (!doc.meshes.length) throw Error("No visible objects");
    doc.buffers[0].byteLength = size;
    let j = new TextEncoder().encode(JSON.stringify(doc)),
      h = 4 * Math.ceil(j.length / 4),
      out = new Uint8Array(28 + h + size);
    new Uint32Array(out.buffer, 0, 5).set([
      0x46546c67,
      2,
      out.length,
      h,
      0x4e4f534a,
    ]);
    out.fill(32, 20, 20 + h);
    out.set(j, 20);
    new Uint32Array(out.buffer, 20 + h, 2).set([size, 0x004e4942]);
    for (let [p, b] of pieces) out.set(b, 28 + h + p);
    return out;
  }
  return { binary, glb };
})();
if (typeof module !== "undefined") module.exports = Exchange;
