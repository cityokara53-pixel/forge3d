// Adapted from mehak7080g-collab/realix a5a88b0, bench/core.js + exchange.js. Per-request cache and hosted budgets.
// Right-handed coordinates. Column-major matrices, XYZ Euler angles in degrees.
const R = (() => {
  const pi = Math.PI,
    rad = pi / 180,
    { sin, cos, sqrt, abs, min, max } = Math;
  const add = (a, b) => a.map((x, i) => x + b[i]),
    sub = (a, b) => a.map((x, i) => x - b[i]),
    mul = (a, f) => a.map((x) => x * f),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len = (a) => Math.hypot(...a),
    unit = (a) => mul(a, 1 / (len(a) || 1)),
    cross = ([x, y, z], [u, v, w]) => [
      y * w - z * v,
      z * u - x * w,
      x * v - y * u,
    ],
    clamp = (x, a, b) => min(b, max(a, x));
  const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const mm = (a, b) =>
    b.map((_, i) => {
      let j = i & 3,
        k = i & 12;
      return (
        a[j] * b[k] +
        a[j + 4] * b[k + 1] +
        a[j + 8] * b[k + 2] +
        a[j + 12] * b[k + 3]
      );
    });
  const tx = (m, [x, y, z], w = 1) =>
    [0, 1, 2].map(
      (i) => x * m[i] + y * m[4 + i] + z * m[8 + i] + w * m[12 + i],
    );
  const vector = (m, v) => tx(m, v, 0);
  const axis = (a, degrees) => {
    let [x, y, z] = unit(a),
      c = cos(rad * degrees),
      s = sin(rad * degrees),
      t = 1 - c;
    return [
      x * x * t + c,
      y * x * t + z * s,
      z * x * t - y * s,
      0,
      x * y * t - z * s,
      y * y * t + c,
      z * y * t + x * s,
      0,
      x * z * t + y * s,
      y * z * t - x * s,
      z * z * t + c,
      0,
      0,
      0,
      0,
      1,
    ];
  };
  const X = [1, 0, 0],
    Y = [0, 1, 0],
    Z = [0, 0, 1],
    O = [0, 0, 0],
    axes = [X, Y, Z];
  const rot = ([x, y, z]) => mm(axis(Z, z), mm(axis(Y, y), axis(X, x)));
  function trs(p, r, s) {
    let m = [...r];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) m[i * 4 + j] *= s[i];
      m[12 + i] = p[i];
    }
    return m;
  }
  function normalMatrix(m) {
    let a = m.slice(0, 3),
      b = m.slice(4, 7),
      c = m.slice(8, 11);
    return [
      ...cross(b, c),
      0,
      ...cross(c, a),
      0,
      ...cross(a, b),
      0,
      0,
      0,
      0,
      1,
    ];
  }
  function view(eye, target) {
    let z = unit(sub(eye, target)),
      x = unit(cross(Y, z)),
      y = cross(z, x);
    return [
      x[0],
      y[0],
      z[0],
      0,
      x[1],
      y[1],
      z[1],
      0,
      x[2],
      y[2],
      z[2],
      0,
      -dot(x, eye),
      -dot(y, eye),
      -dot(z, eye),
      1,
    ];
  }
  function project(w, h, f, n, b) {
    let k = 1 / Math.tan((f * rad) / 2);
    return [
      (k * h) / w,
      0,
      0,
      0,
      0,
      k,
      0,
      0,
      0,
      0,
      (b + n) / (n - b),
      -1,
      0,
      0,
      (2 * b * n) / (n - b),
      0,
    ];
  }
  function demand(ok, msg) {
    if (!ok) throw Error(msg);
  }
  function num(x, lo = -1e4, hi = 1e4) {
    let v = Number(x);
    demand(
      x !== "" && v >= lo && v <= hi,
      "Expected " + lo + " … " + hi + ", got " + x,
    );
    return v;
  }
  const numbers = (a) => a.map((x) => num(x)),
    positive = (x) => num(x, 0.00001, 1000);
  function triple(s, n = 3) {
    let a = s.split(":");
    demand(a.length === n, "Expected " + n + " values separated by :");
    return numbers(a);
  }
  const finishes = [
    "smooth",
    "brushed",
    "leather",
    "wood",
    "rubber",
    "glass",
    "ceramic",
    "groove",
    "fabric",
    "emissive",
  ];
  const counts = {
    sphere: 6,
    box: 7,
    drop: 5,
    torus: 8,
    cylinder: 7,
    sweep: 5,
  };
  const fresh = (name, p = [0, 0, 0]) => ({
    name,
    p,
    r: [0, 0, 0],
    s: [1, 1, 1],
    spin: [0, 0, 0],
    hidden: false,
    body: null,
    parts: [],
  });
  const fmt = (n) => String(+n.toFixed(6));
  function parse(text) {
    let s = {
        title: "Untitled",
        mats: {},
        objects: [],
        gravity: 9.81,
        duration: 6,
        camera: null,
        light: [-38, 52, 1.1],
        joints: [],
      },
      o = null,
      id = 0,
      total = 0;
    let lines = text.split(/\r?\n/);
    function create(name, p) {
      demand(
        !s.objects.some((q) => q.name === name),
        "Duplicate object " + name,
      );
      demand(
        /^[\w-]{1,52}$/.test(name),
        "Use letters, digits, _ or - in object names",
      );
      let a = fresh(name, p);
      s.objects.push(a);
      return a;
    }
    function material(name, color, m, r, f = "smooth") {
      demand(
        /^[\w-]+$/.test(name) && !(name in s.mats),
        "Invalid or repeated material " + name,
      );
      color = color.replace(/^#/, "");
      demand(/^[\da-f]{6}$/i.test(color), "Use a six-digit hex color");
      demand(finishes.includes(f), "Unknown finish " + f);
      s.mats[name] = {
        color: "#" + color.toLowerCase(),
        metal: num(m, 0, 1),
        rough: num(r, 0.03, 1),
        finish: f,
      };
    }
    for (let i = 0; i < lines.length; i++) {
      let raw = lines[i].split("//")[0].trim();
      if (!raw) continue;
      try {
        let [op, ...a] = raw.split(/\s+/),
          n = (k) => demand(a.length === k, op + " needs " + k + " arguments"),
          v = () => numbers(a);
        if (op === "title") {
          s.title = a.join(" ").slice(0, 72);
          continue;
        }
        if (op === "material") {
          demand(
            [4, 5].includes(a.length),
            "material name RGB metal roughness [finish]",
          );
          material(...a);
          continue;
        }
        if (op === "style") {
          let spec = raw.match(/^style\s+([\w-]+)\s*\{(.+)\}$/);
          demand(
            spec,
            "style name { color: #abcdef; metal: 0.2; roughness: 0.3; finish: smooth; }",
          );
          let fields = {};
          for (let pair of spec[2].split(";").filter((x) => x.trim())) {
            let [k, q, ...more] = pair.split(":").map((x) => x.trim());
            demand(
              !more.length &&
                q &&
                ["color", "metal", "roughness", "finish"].includes(k) &&
                !(k in fields),
              "Invalid style property " + k,
            );
            fields[k] = q;
          }
          material(
            spec[1],
            fields.color || "#cccccc",
            fields.metal ?? 0,
            fields.roughness ?? 0.4,
            fields.finish,
          );
          continue;
        }
        if (op === "camera") {
          n(3);
          s.orbit = v();
          s.duration = num(a[2], 1, 60);
          continue;
        }
        if (op === "view") {
          n(6);
          s.camera = v();
          positive(a[2]);
          num(a[1], -87, 87);
          continue;
        }
        if (op === "light") {
          n(3);
          s.light = [num(a[0]), num(a[1], 10, 88), num(a[2], 0.15, 5)];
          continue;
        }
        if (op === "duration") {
          n(1);
          s.duration = num(a[0], 1, 60);
          continue;
        }
        if (op === "gravity") {
          n(1);
          s.gravity = num(a[0], 0, 50);
          continue;
        }
        if (op === "quality" || op === "shadows") {
          demand(
            raw === "quality cinematic" || raw === "shadows on",
            "RLX3001 • Cinematic quality and shadows are locked",
          );
          continue;
        }
        if (op === "spring") {
          n(5);
          s.joints.push([
            a[0],
            a[1],
            positive(a[2]),
            num(a[3], 0.01, 2000),
            num(a[4], 0, 50),
          ]);
          continue;
        }
        if (op === "object") {
          demand(!o, "Close the previous object with end");
          n(4);
          o = create(a[0], numbers(a.slice(1)));
          continue;
        }
        if (op === "end") {
          demand(o?.parts.length, "Expected geometry inside an object");
          o = null;
          continue;
        }
        if (["rotate", "scale", "spin", "hidden", "body"].includes(op)) {
          demand(o, "Put " + op + " in an object block");
          if (op === "hidden") {
            n(0);
            o.hidden = true;
          } else if (op === "body") {
            n(5);
            demand(
              ["fixed", "dynamic"].includes(a[0]) &&
                ["box", "ball"].includes(a[1]),
              "body fixed|dynamic box|ball mass bounce friction",
            );
            o.body = [
              a[0],
              a[1],
              num(a[2], 0.01, 1000),
              num(a[3], 0, 1),
              num(a[4], 0, 2),
            ];
          } else {
            n(3);
            o[{ rotate: "r", scale: "s", spin: "spin" }[op]] =
              op === "scale" ? a.map(positive) : v();
          }
          continue;
        }
        let rep = null;
        if (op === "array" || op === "radial") {
          let count = num(a[0], 2, 360);
          demand(Number.isInteger(count), "Copies must be a whole number");
          if (op === "array") {
            rep = [op, count, ...numbers(a.slice(1, 4))];
            a = a.slice(4);
          } else {
            demand(["x", "y", "z"].includes(a[1]), "Use x, y or z");
            rep = [op, count, a[1]];
            a = a.slice(2);
          }
          op = a.shift();
        }
        demand(
          Object.hasOwn(counts, op) ||
            ["turn", "lathe", "extrude", "label"].includes(op),
          "Unknown command " + op,
        );
        let mat = a.shift();
        demand(
          Object.hasOwn(s.mats, mat),
          "Declare material " + mat + " first",
        );
        if (Object.hasOwn(counts, op)) n(counts[op]);
        let q = o;
        if (op === "drop") {
          demand(!o && !rep, "drop goes outside objects");
          let [x, y, z, r, e] = v();
          q = create("Ball_" + ++id, [x, y, z]);
          q.body = ["dynamic", "ball", 1, num(e, 0, 1), 0.38];
          op = "sphere";
          a = [0, 0, 0, r, r, r];
        }
        if (op === "label") {
          demand(a.length >= 5, "label material x y z height text");
          numbers(a.slice(0, 3));
          positive(a[3]);
          demand(a.length < 32, "Label too long");
        } else if (op === "lathe" || op === "turn") {
          if (op === "lathe") {
            op = "turn";
            a = [0, 0, 0, "y", ...a];
          }
          demand(
            a.length >= 6 && a.length <= 132 && ["x", "y", "z"].includes(a[3]),
            "turn material x y z axis r:h r:h ...",
          );
          numbers(a.slice(0, 3));
          let profile = a.slice(4).map((p) => triple(p, 2));
          demand(
            profile.every(([r]) => r >= 0) && profile.some(([r]) => r > 0),
            "Radius must be nonnegative",
          );
        } else if (op === "extrude") {
          demand(
            a.length >= 4 && a.length <= 129,
            "extrude material depth x:y x:y x:y ...",
          );
          positive(a[0]);
          a.slice(1).forEach((x) => triple(x, 2));
        } else if (op === "sweep") {
          positive(a[0]);
          a.slice(1).forEach((x) => triple(x));
        } else {
          a = v();
          a.slice(3, op === "torus" ? 5 : undefined).forEach(positive);
          if (op === "box")
            demand(
              a[6] < min(...a.slice(3, 6)) * 0.5,
              "Reduce bevel below half the smallest dimension",
            );
          if (op === "cylinder")
            demand(
              a[6] < min(a[3], a[4] * 0.5) &&
                Number.isInteger(a[5]) &&
                a[5] >= 32 &&
                a[5] <= 256,
              "Use 32–256 sides and a smaller bevel",
            );
          if (op === "torus")
            demand(
              a[3] > a[4] && len(a.slice(5)) > 0.0001,
              "Ring radius must exceed tube radius. Axis must be nonzero",
            );
        }
        if (!q) {
          let p = O.slice();
          if (!["sweep", "extrude"].includes(op)) {
            p = numbers(a.slice(0, 3));
            a.splice(0, 3, 0, 0, 0);
          }
          q = create(op[0].toUpperCase() + op.slice(1) + "_" + ++id, p);
        }
        total += rep ? rep[1] : 1;
        demand(total <= 2600, "Too many parts (2600 maximum)");
        q.parts.push({ op, mat, a, rep, line: i + 1 });
      } catch (e) {
        throw Error("Line " + (i + 1) + " · " + e.message);
      }
    }
    demand(!o, "Missing end after " + o?.name);
    demand(s.objects.length && s.objects.length <= 400, "Use 1 to 400 objects");
    for (let [a, b] of s.joints)
      demand(
        a !== b &&
          [a, b].every((k) => s.objects.some((o) => o.name === k && o.body)),
        "Spring endpoints need separate physics bodies",
      );
    return s;
  }
  function write(s) {
    let lines = [
      "title " + s.title,
      "duration " + s.duration,
      "gravity " + s.gravity,
      "light " + s.light.map(fmt).join(" "),
    ];
    if (s.orbit)
      lines.push(
        "camera " + [...s.orbit.slice(0, 2), s.duration].map(fmt).join(" "),
      );
    if (s.camera) lines.push("view " + s.camera.map(fmt).join(" "));
    for (let [k, m] of Object.entries(s.mats))
      lines.push(
        "style " +
          k +
          " { color: " +
          m.color +
          "; metal: " +
          fmt(m.metal) +
          "; roughness: " +
          fmt(m.rough) +
          "; finish: " +
          m.finish +
          "; }",
      );
    for (let o of s.objects) {
      lines.push("", "object " + o.name + " " + o.p.map(fmt).join(" "));
      for (let [cmd, a] of [
        ["rotate", o.r],
        ["scale", o.s],
        ["spin", o.spin],
      ])
        if (a.some((n) => n !== (cmd === "scale" ? 1 : 0)))
          lines.push("  " + cmd + " " + a.map(fmt).join(" "));
      if (o.hidden) lines.push("  hidden");
      if (o.body) lines.push("  body " + o.body.join(" "));
      for (let p of o.parts)
        lines.push("  " + [...(p.rep || []), p.op, p.mat, ...p.a].join(" "));
      lines.push("end");
    }
    for (let j of s.joints) lines.push("spring " + j.join(" "));
    return lines.join("\n") + "\n";
  }
  // Indexed surfaces. Every vertex carries its own normal and two texture coordinates.
  const sincos = new Map();
  function circle(i, count) {
    if (!sincos.has(count))
      sincos.set(
        count,
        Array.from({ length: count + 1 }, (_, k) => [
          cos((k * 2 * pi) / count),
          sin((k * 2 * pi) / count),
        ]),
      );
    return sincos.get(count)[i];
  }
  function primitive(op, a) {
    let verts = [],
      idx = [];
    function point(p, n, u = 0, v = 0) {
      verts.push(...p, ...n, u, v);
    }
    function grid(w, h, fn) {
      let start = verts.length / 8;
      for (let j = 0; j <= h; j++)
        for (let i = 0; i <= w; i++) {
          fn(i / w, j / h, i, j);
          let k = start + j * (w + 1) + i;
          if (i && j) idx.push(k - w - 2, k - w - 1, k, k - w - 2, k, k - 1);
        }
    }
    let center = numbers(["sweep", "extrude"].includes(op) ? O : a.slice(0, 3));
    function revolve(profile, d, N = 96) {
      let up = unit(d),
        x = unit(cross(up, abs(up[2]) < 0.93 ? Z : X)),
        z = cross(x, up);
      let spokes = Array.from({ length: N + 1 }, (_, i) => {
        let [c, s] = circle(i, N);
        return sub(mul(x, c), mul(z, s));
      });
      let lastRing = null;
      for (let j = 1; j < profile.length; j++) {
        let first = profile[j - 1],
          last = profile[j],
          dr = last[0] - first[0],
          dy = last[1] - first[1],
          l = Math.hypot(dr, dy);
        if (l < 1e-10) continue;
        let start = lastRing ?? verts.length / 8;
        for (let k = lastRing === null ? 0 : 1; k <= 1; k++) {
          let [r, h, nr = dy / l, nh = -dr / l] = k ? last : first;
          for (let i = 0; i <= N; i++) {
            let [a, b, c] = spokes[i];
            verts.push(
              center[0] + up[0] * h + a * r,
              center[1] + up[1] * h + b * r,
              center[2] + up[2] * h + c * r,
              up[0] * nh + a * nr,
              up[1] * nh + b * nr,
              up[2] * nh + c * nr,
              i / N,
              (j - 1 + k) / profile.length,
            );
          }
        }
        for (let i = start; i < start + N; i++) {
          if (first[0]) idx.push(i, i + 1, i + N + 2);
          if (last[0]) idx.push(i, i + N + 2, i + N + 1);
        }
        lastRing = last.length === 4 ? verts.length / 8 - N - 1 : null;
      }
    }
    if (op === "sphere") {
      let r = a.slice(3);
      grid(64, 32, (u, v, i) => {
        let [ct, st] = circle(i, 64),
          b = pi * (v - 0.5),
          n = [ct * cos(b), sin(b), -st * cos(b)];
        point(
          add(
            center,
            n.map((x, i) => x * r[i]),
          ),
          unit(n.map((x, i) => x / r[i])),
          u,
          v,
        );
      });
    } else if (op === "torus") {
      let [r, b, ...d] = a.slice(3);
      let profile = Array.from({ length: 33 }, (_, i) => {
        let t = (2 * pi * i) / 32;
        return [r + b * cos(t), b * sin(t), cos(t), sin(t)];
      });
      revolve(profile, d);
    } else if (op === "cylinder") {
      let [r, h, N, b] = a.slice(3),
        p = [[0, -h / 2, 0, -1]];
      for (let sign of [-1, 1])
        for (let i = 0; i <= 6; i++) {
          let q = ((i / 6 + (sign - 1) / 2) * pi) / 2;
          p.push([
            r - b + b * cos(q),
            sign * (h / 2 - b) + b * sin(q),
            cos(q),
            sin(q),
          ]);
        }
      p.push([0, h / 2, 0, 1]);
      revolve(p, Y, N);
    } else if (op === "turn")
      revolve(
        a.slice(4).map((x) => triple(x, 2)),
        axes["xyz".indexOf(a[3])],
        128,
      );
    else if (op === "box") {
      let b = a[6],
        half = a.slice(3, 6).map((x) => x / 2),
        inner = half.map((x) => x - b),
        k = b < 0.014 ? 2 : 5;
      function sample(d, i) {
        return i <= k
          ? -half[d] + (b * i) / k
          : inner[d] + (b * (i - k - 1)) / k;
      }
      for (let d = 0; d < 3; d++)
        for (let side of [-1, 1])
          grid(2 * k + 1, 2 * k + 1, (u, v, i, j) => {
            let h = (d + 1) % 3,
              l = (d + 2) % 3;
            let u0 = side * sample(h, i),
              v0 = sample(l, j),
              u1 = clamp(u0, -inner[h], inner[h]),
              v1 = clamp(v0, -inner[l], inner[l]);
            let norm = b / sqrt(b * b + (u0 - u1) ** 2 + (v0 - v1) ** 2);
            let t = verts.length;
            verts.push(0, 0, 0, 0, 0, 0, u, v);
            verts[t + d] = center[d] + side * (inner[d] + b * norm);
            verts[t + h] = center[h] + u1 + (u0 - u1) * norm;
            verts[t + l] = center[l] + v1 + (v0 - v1) * norm;
            verts[t + d + 3] = side * norm;
            verts[t + h + 3] = ((u0 - u1) * norm) / b;
            verts[t + l + 3] = ((v0 - v1) * norm) / b;
          });
    } else if (op === "sweep") {
      let [A, B, C, D] = a.slice(1).map((s) => triple(s)),
        prev;
      let c, x, y;
      grid(32, 72, (u, t, i) => {
        if (i === 0) {
          let k = 1 - t;
          c = add(
            add(mul(A, k * k * k), mul(B, 3 * t * k * k)),
            add(mul(C, 3 * t * t * k), mul(D, t * t * t)),
          );
          let tangent = unit(
            add(
              add(mul(sub(B, A), k * k), mul(sub(C, B), 2 * t * k)),
              mul(sub(D, C), t * t),
            ),
          );
          demand(len(tangent) > 0.9, "Curve has a stationary tangent");
          prev ??= abs(tangent[0]) < 0.9 ? X : Y;
          y = unit(cross(tangent, prev));
          x = prev = cross(y, tangent);
        }
        let n = add(mul(x, cos(u * 2 * pi)), mul(y, sin(u * 2 * pi)));
        point(add(c, mul(n, +a[0])), n, u, t);
      });
    } else if (op === "extrude") {
      let p = a.slice(1).map((x) => triple(x, 2)),
        z = +a[0] / 2,
        N = p.length;
      const area = (a, b, c) =>
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (p.reduce((s, q, i) => s + area(O, q, p[(i + 1) % N]), 0) < 0)
        p.reverse();
      for (let side of [-1, 1])
        for (let q of p) point([...q, side * z], [0, 0, side], ...q);
      let loop = p.map((_, i) => i);
      while (loop.length > 2) {
        let cut = false;
        for (let i = 0; i < loop.length; i++) {
          let a = loop[(i + loop.length - 1) % loop.length],
            b = loop[i],
            c = loop[(i + 1) % loop.length];
          if (
            area(p[a], p[b], p[c]) <= 1e-10 ||
            loop.some(
              (j) =>
                ![a, b, c].includes(j) &&
                [
                  [a, b],
                  [b, c],
                  [c, a],
                ].every(([k, l]) => area(p[k], p[l], p[j]) >= -1e-10),
            )
          )
            continue;
          idx.push(a, c, b, a + N, b + N, c + N);
          loop.splice(i, 1);
          cut = true;
          break;
        }
        demand(cut, "Use a simple, non-degenerate polygon");
      }
      p.forEach((q, i) => {
        let r = p[(i + 1) % N],
          n = unit([r[1] - q[1], q[0] - r[0], 0]);
        grid(1, 1, (u, v) => point([...(u ? r : q), v ? z : -z], n, u, v));
      });
    } else if (op === "label") {
      let size = +a[3],
        w = size * a.slice(4).join(" ").length * 0.7;
      grid(1, 1, (u, v) =>
        point(add(center, [w * (u - 0.5), size * (v - 0.5), 0]), Z, u, 1 - v),
      );
    }
    return { verts, idx };
  }

  function bake(s) {
    const cache = new Map();
    let tris = 0,
      unique = 0;
    let groups = s.objects.map((o) => {
      let batches = [],
        lo = [Infinity, Infinity, Infinity],
        hi = mul(lo, -1);
      for (let p of o.parts) {
        let key = JSON.stringify([p.op, ...p.a]);
        if (!cache.has(key)) {
          let g = primitive(p.op, p.a);
          unique += g.idx.length / 3;
          demand(unique < 175000, "Mesh budget exceeded");
          cache.set(key, {
            v: new Float32Array(g.verts),
            i: new Uint32Array(g.idx),
            label: p.op === "label" ? p.a.slice(4).join(" ") : null,
          });
        }
        let mesh = cache.get(key),
          n = p.rep?.[1] || 1;
        tris += (mesh.i.length / 3) * n;
        demand(tris <= 550000, "Scene exceeds 550000 triangles");
        let instances = [];
        for (let j = 0; j < n; j++) {
          let m = !p.rep
            ? I()
            : p.rep[0] === "array"
              ? trs(mul(p.rep.slice(2), j), I(), [1, 1, 1])
              : axis(axes["xyz".indexOf(p.rep[2])], (360 * j) / n);
          instances.push(m);
          if (!mesh.box) {
            let v = mesh.v,
              a = [Infinity, Infinity, Infinity],
              b = mul(a, -1);
            for (let k = 0; k < v.length; k += 8)
              for (let d = 0; d < 3; d++) {
                a[d] = min(a[d], v[k + d]);
                b[d] = max(b[d], v[k + d]);
              }
            mesh.box = Array.from({ length: 8 }, (_, i) =>
              a.map((x, k) => (i & (1 << k) ? b[k] : x)),
            );
          }
          for (let corner of mesh.box) {
            let pos = tx(m, corner);
            for (let d = 0; d < 3; d++) {
              lo[d] = min(lo[d], pos[d]);
              hi[d] = max(hi[d], pos[d]);
            }
          }
        }
        batches.push({ mesh, instances, part: p });
      }
      return { o, batches, lo, hi };
    });

    return { groups, tris, unique };
  }
  function matrix(o, t = 0, state = null) {
    if (state)
      return trs(sub(state.p, vector(state.R, state.offset)), state.R, o.s);
    return trs(o.p, rot(add(o.r, mul(o.spin, t))), o.s);
  }
  function bounds(model) {
    let lo = [Infinity, Infinity, Infinity],
      hi = mul(lo, -1);
    for (let { o, lo: a, hi: b } of model.groups)
      if (!o.hidden) {
        let m = matrix(o);
        for (let k = 0; k < 8; k++) {
          let v = tx(
            m,
            a.map((x, i) => (k & (1 << i) ? b[i] : x)),
          );
          lo = lo.map((x, i) => min(x, v[i]));
          hi = hi.map((x, i) => max(x, v[i]));
        }
      }
    if (!isFinite(lo[0]))
      return { lo: [-1, 0, -1], hi: [1, 2, 1], center: [0, 1, 0], size: 2 };
    return {
      lo,
      hi,
      center: mul(add(lo, hi), 0.5),
      size: max(0.05, ...sub(hi, lo)),
    };
  }
  // Sequential impulses with a fixed timestep. Linear and angular velocities use world coordinates.
  const columns = (m) => [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)];
  const local = (m, v) => columns(m).map((a) => dot(a, v));
  function body({ o, lo, hi }) {
    if (!o.body || o.hidden) return null;
    let [mode, type, m, e, f] = o.body,
      r = rot(o.r),
      half = mul(sub(hi, lo), 0.5).map((x, i) => max(0.001, x * o.s[i])),
      off = mul(add(hi, lo), 0.5).map((x, i) => x * o.s[i]);
    let im = mode === "fixed" ? 0 : 1 / m,
      ball = type === "ball",
      radius = ball ? max(...half) : len(half);
    return {
      o,
      half,
      im,
      ball,
      radius,
      e,
      f,
      offset: off,
      R: r,
      p: add(o.p, vector(r, off)),
      w: im ? mul(o.spin, rad) : O.slice(),
      v: O.slice(),
      inertia: half.map(
        (x, i) =>
          im /
          (ball
            ? 0.4 * radius ** 2
            : (half[(i + 1) % 3] ** 2 + half[(i + 2) % 3] ** 2) / 3),
      ),
    };
  }
  const ground = { im: 0, e: 1, f: 0.7, p: O, v: O, w: O };
  function inv(b, t) {
    if (!b.im) return O;
    return vector(
      b.R,
      local(b.R, t).map((v, i) => v * b.inertia[i]),
    );
  }
  function impulse(b, r, j) {
    if (b.im) {
      b.v = add(b.v, mul(j, b.im));
      b.w = add(b.w, inv(b, cross(r, j)));
    }
  }
  function vertices(b) {
    let out = [];
    for (let i = 0; i < 8; i++)
      out.push(
        add(
          b.p,
          vector(
            b.R,
            b.half.map((x, k) => (i & (1 << k) ? x : -x)),
          ),
        ),
      );
    return out;
  }
  function ballBox(a, b) {
    let p = local(b.R, sub(a.p, b.p)),
      q = p.map((x, i) => clamp(x, -b.half[i], b.half[i])),
      d = sub(q, p),
      l = len(d);
    if (l >= a.radius) return null;
    if (l > 1e-8)
      return [unit(vector(b.R, d)), a.radius - l, add(b.p, vector(b.R, q))];
    let gaps = b.half.map((h, i) => h - abs(p[i])),
      k = gaps.indexOf(min(...gaps)),
      n = mul(columns(b.R)[k], p[k] > 0 ? -1 : 1);
    return [n, a.radius + gaps[k], sub(a.p, mul(n, gaps[k]))];
  }
  function collision(a, b) {
    let diff = sub(b.p, a.p),
      l = len(diff);
    if (l >= a.radius + b.radius) return null;
    if (a.ball && b.ball) {
      let n = l > 1e-8 ? unit(diff) : Y;
      return [n, a.radius + b.radius - l, add(a.p, mul(n, a.radius))];
    }
    if (a.ball) return ballBox(a, b);
    if (b.ball) {
      let h = ballBox(b, a);
      return h ? [mul(h[0], -1), h[1], h[2]] : null;
    }
    let A = columns(a.R),
      B = columns(b.R),
      depth = Infinity,
      n;
    const width = (axes, half, u) =>
      axes.reduce((r, x, i) => r + abs(dot(x, u)) * half[i], 0);
    for (let d of [
      ...A,
      ...B,
      ...A.flatMap((x) => B.map((y) => cross(x, y))),
    ]) {
      if (len(d) < 1e-7) continue;
      let u = unit(d),
        proj = dot(diff, u),
        over = width(A, a.half, u) + width(B, b.half, u) - abs(proj);
      if (over <= 0) return null;
      if (over < depth) {
        n = proj < 0 ? mul(u, -1) : u;
        depth = over;
      }
    }
    const inside = (x, b) =>
      local(b.R, sub(x, b.p)).every((t, i) => abs(t) <= b.half[i] + 1e-6);
    let points = [
      ...vertices(a).filter((x) => inside(x, b)),
      ...vertices(b).filter((x) => inside(x, a)),
    ];
    if (!points.length) points.push(mul(add(a.p, b.p), 0.5));
    return [n, depth, ...points];
  }
  function solve(a, b, n, p, bounce) {
    let ra = sub(p, a.p),
      rb = sub(p, b.p);
    const rel = () => sub(add(b.v, cross(b.w, rb)), add(a.v, cross(a.w, ra)));
    const mass = (t) =>
      a.im +
      b.im +
      dot(
        t,
        add(cross(inv(a, cross(ra, t)), ra), cross(inv(b, cross(rb, t)), rb)),
      );
    const push = (j) => {
      impulse(a, ra, mul(j, -1));
      impulse(b, rb, j);
    };
    let speed = dot(rel(), n);
    if (speed >= 0) return;
    let j =
      (-speed * (1 + (bounce && speed < -0.45 ? min(a.e, b.e) : 0))) / mass(n);
    push(mul(n, j));
    let v = rel(),
      t = sub(v, mul(n, dot(v, n)));
    if (len(t) > 1e-7) {
      let d = unit(t);
      push(mul(d, -min(j * sqrt(a.f * b.f), len(t) / mass(d))));
    }
  }
  class World {
    constructor(scene, model) {
      this.time = 0;
      this.gravity = scene.gravity;
      this.list = model.groups.map(body).filter(Boolean);
      this.map = new Map(this.list.map((b) => [b.o.name, b]));
      this.links = scene.joints
        .map(([a, b, ...q]) => [this.map.get(a), this.map.get(b), ...q])
        .filter(([a, b]) => a && b);
    }
    step(dt = 1 / 180) {
      this.time += dt;
      for (let [a, b, L, k, c] of this.links) {
        let x = sub(b.p, a.p),
          n = unit(x),
          j = mul(n, (k * (len(x) - L) + c * dot(sub(b.v, a.v), n)) * dt);
        impulse(a, O, j);
        impulse(b, O, mul(j, -1));
      }
      let contacts = [];
      function contact(a, b, n, d, ...pts) {
        let delta = mul(n, (max(0, d - 0.00015) * 0.8) / (a.im + b.im));
        if (a.im) a.p = sub(a.p, mul(delta, a.im));
        if (b.im) b.p = add(b.p, mul(delta, b.im));
        contacts.push([a, b, n, pts]);
      }
      for (let a of this.list)
        if (a.im) {
          a.v[1] -= this.gravity * dt;
          a.p = add(a.p, mul(a.v, dt));
          a.w = mul(a.w, Math.exp(-0.23 * dt));
          if (len(a.w) > 1e-6) a.R = mm(axis(a.w, (len(a.w) * dt) / rad), a.R);
          let bottom = a.ball ? [sub(a.p, mul(Y, a.radius))] : vertices(a);
          let pts = bottom.filter((p) => p[1] < 0);
          if (pts.length)
            contact(ground, a, Y, -min(...pts.map((p) => p[1])), ...pts);
        }
      for (let i = 0; i < this.list.length; i++)
        for (let j = 0; j < i; j++) {
          let a = this.list[i],
            b = this.list[j];
          if (!a.im && !b.im) continue;
          let hit = collision(a, b);
          if (hit) contact(a, b, ...hit);
        }
      for (let i = 0; i < 6; i++)
        for (let [a, b, n, pts] of contacts)
          for (let p of pts) solve(a, b, n, p, !i);
    }
    advance(t) {
      while (this.time + 1 / 360 < t) this.step();
    }
    matrix(o) {
      return matrix(o, this.time, this.map.get(o.name));
    }
  }
  return {
    parse,
    write,
    primitive,
    bake,
    fmt,
    fresh,
    finishes,
    bounds,
    view,
    project,
    I,
    trs,
    tx,
    mm,
    axis,
    rot,
    unit,
    cross,
    dot,
    sub,
    add,
    mul,
    len,
    clamp,
    vector,
    normalMatrix,
    axes,
    X,
    Y,
    Z,
    O,
    World,
    matrix,
    collision,
    body,
    rad,
    columns,
  };
})();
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
              name: mid, extras:{finish:mat.finish},
              pbrMetallicRoughness: pbr,
              doubleSided: true,
            };
            if (mat.finish === "emissive") definition.emissiveFactor = rgb(mat);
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
export { R, Exchange };
