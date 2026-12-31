(() => {
  const $ = (id) => document.getElementById(id),
    all = (q, p = document) => [...p.querySelectorAll(q)];
  const paths = {
    cube: "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10",
    code: "M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18",
    undo: "M9 5l-6 6 6 6 M3 11h12q6 0 6 8",
    redo: "M15 5l6 6-6 6 M21 11H9q-6 0-6 8",
    save: "M4 3h12l5 5v12H3V3zM8 3v6h8V3M7 20v-7h10v7",
    out: "M12 16V2m-5 5 5-5 5 5M4 14v6h16v-6",
    plus: "M12 4v16M4 12h16",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
    fit: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
    play: "M6 4l13 8-13 8z",
    pause: "M7 4v16M17 4v16",
    start: "M5 5v14M19 5L8 12l11 7z",
    end: "M19 5v14M5 5l11 7-11 7z",
    loop: "M4 12V9a3 3 0 0 1 3-3h13l-3-3m3 3-3 3 M20 12v3a3 3 0 0 1-3 3H4l3 3m-3-3 3-3",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1",
    chevron: "M6 9l6 6 6-6",
    eye: "M2 12Q12-4 22 12 12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    off: "M3 3l18 18M5 8l-3 4q7 10 14 6m-7-12q7-3 13 6l-3 4",
    orbit: "M21 8Q20 1 8 8T3 19Q11 23 21 9M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    move: "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3",
    turn: "M20 7V2m0 5h-5 M20 7a9 9 0 1 0 1 8",
    scale: "M14 3h7v7m0-7-9 9 M9 7H3v14h14v-6",
    pan: "M6 12V6a1.5 1.5 0 0 1 3 0v5-8a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v8-5a1.5 1.5 0 0 1 3 0v6q1 8-6 8-4 0-8-7l-2-4q1-3 4 2z",
    pointer: "M4 3l16 9-7 1 4 7-3 1-4-7-5 5z",
    copy: "M8 8h12v13H8zM4 16H3V3h12v2",
    trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
    ball: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M3 10q9 8 18 0 M12 2q-9 10 0 20",
    physics: "M18 16a5 5 0 1 1-10 0 5 5 0 0 1 10 0M2 4h9M4 8h5M1 12h4",
    group: "M2 8l10-5 10 5-10 5zM2 12l10 5 10-5 M2 16l10 5 10-5",
    sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
    folder: "M3 6h7l2 2h9v12H3z",
    close: "M5 5l14 14M19 5L5 19",
    reset: "M4 5v6h6M4 11a8 8 0 1 1 2 7",
    ring: "M22 12a10 8 0 1 1-20 0 10 8 0 1 1 20 0M16 12a4 3 0 1 1-8 0 4 3 0 1 1 8 0",
    camera: "M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  };
  function icon(k, w = 16) {
    return (
      '<svg aria-hidden="true" width="' +
      w +
      '" height="' +
      w +
      '" viewBox="0 0 24 24" fill="' +
      (k === "play" ? "currentColor" : "none") +
      '" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      paths[k] +
      '"/></svg>'
    );
  }
  all("[data-icon]").forEach((el) =>
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)),
  );
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (x) => "&#" + x.charCodeAt(0) + ";");
  let scene,
    model,
    renderer,
    world,
    cam,
    index = 0,
    matName,
    tool = "orbit",
    playing = false,
    loop = true,
    panel = 0,
    t = 0,
    codeMode = false,
    source = "",
    pending = false,
    dirty = false,
    history = [],
    future = [],
    lastState = "",
    messageTimer,
    drag = null,
    oldTime = 0;
  const cv = $("viewport"),
    ctl = $("controls"),
    code = $("script"),
    menu = $("menu"),
    o = () => scene.objects[index],
    frame = () => R.bounds(model),
    nice = (x) => x.replaceAll("_", " "),
    short = (x) => +x.toFixed(3);
  function message(text, ms = 3100) {
    let a = $("message");
    a.hidden = false;
    a.textContent = text;
    clearTimeout(messageTimer);
    if (ms) messageTimer = setTimeout(() => (a.hidden = true), ms);
  }
  function status(text) {
    $("status").textContent = text;
  }
  function menuAt(id, items) {
    let r = $(id).getBoundingClientRect();
    menu.innerHTML = "";
    menu.hidden = false;
    for (let item of items) {
      if (!item) {
        menu.append(document.createElement("hr"));
        continue;
      }
      let [label, k, fn] = item,
        btn = document.createElement("button");
      btn.innerHTML = icon(k) + esc(label);
      btn.onclick = () => {
        menu.hidden = true;
        fn();
      };
      menu.append(btn);
    }
    menu.style.left =
      R.clamp(r.left, 5, innerWidth - menu.offsetWidth - 5) + "px";
    menu.style.top =
      Math.min(innerHeight - menu.offsetHeight - 5, r.bottom + 6) + "px";
  }
  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target)) menu.hidden = true;
  });
  function dialog(name, body) {
    let modal = $("modal");
    modal.innerHTML =
      '<div class="row" style="margin:0"><h2>' +
      esc(name) +
      '</h2><button title="Close">' +
      icon("close") +
      "</button></div>" +
      body;
    modal.querySelector("button").onclick = () => modal.close();
    modal.showModal();
  }
  function fit(first = false) {
    let b = frame(),
      width = cv.clientWidth || 800,
      height = cv.clientHeight || 600;
    cam = [
      scene.orbit?.[0] ?? 24,
      18,
      b.size * Math.max(2.08, (2.44 * height) / width),
      ...b.center,
    ];
    if (first && scene.camera) {
      cam = [...scene.camera];
      cam[2] *= Math.max(1, (1.18 * height) / width);
    }
    request();
  }
  function orient(c) {
    let u = R.rot([0, c[0], 0]),
      v = R.mm(u, R.axis(R.X, -c[1]));
    let arr = R.columns(v),
      html = "";
    R.axes
      .map((_, i) => ({
        x: arr[0][i] * 27,
        y: -arr[1][i] * 27,
        z: arr[2][i],
        i,
      }))
      .sort((a, b) => a.z - b.z)
      .forEach(({ x, y, i }) => {
        let color = ["#f6696d", "#75d597", "#568eff"][i];
        html +=
          '<path d="M' +
          (44 - x) +
          " " +
          (44 - y) +
          "L" +
          (44 + x) +
          " " +
          (44 + y) +
          '" stroke="' +
          color +
          '" stroke-width="2"/><circle cx="' +
          (44 + x) +
          '" cy="' +
          (44 + y) +
          '" r="8" fill="' +
          color +
          '"/><text x="' +
          (44 + x) +
          '" y="' +
          (47.5 + y) +
          '" text-anchor="middle" fill="#141921" font-size="10" font-weight="700">' +
          "XYZ"[i] +
          "</text>";
      });
    $("orientation").innerHTML = html;
  }
  function camera() {
    let c = cam.slice();
    if (scene.orbit) c[0] += (scene.orbit[1] * t) / scene.duration;
    return c;
  }
  function draw(pick) {
    let ratio = Math.min(2, window.devicePixelRatio || 1),
      w = Math.max(1, Math.round(cv.clientWidth * ratio)),
      h = Math.max(1, Math.round(cv.clientHeight * ratio));
    if (!renderer || !scene) return;
    let c = camera();
    if (!pick) orient(c);
    return renderer.render(c, world, w, h, pick);
  }
  function request() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        try {
          draw();
        } catch (e) {
          message(e.message, 0);
        }
      });
    }
  }
  function updateTime() {
    $("time").textContent = t.toFixed(2) + " s";
    $("head").style.left = (100 * t) / scene.duration + "%";
    $("seek").value = (t * 1000) / scene.duration;
  }
  function scrub(to) {
    t = R.clamp(to, 0, scene.duration);
    if (world.time > t + 0.0028) world = new R.World(scene, model);
    world.advance(t);
    updateTime();
    request();
  }
  function play(on) {
    playing = on;
    $("play").innerHTML = icon(on ? "pause" : "play");
    if (on) {
      if (t >= scene.duration) scrub(0);
      oldTime = performance.now();
      requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    if (!playing) return;
    let next = t + Math.max(0, Math.min(0.25, (now - oldTime) * 0.001));
    oldTime = now;
    if (next >= scene.duration) {
      if (loop) next = 0;
      else play(false);
    }
    scrub(next);
    if (playing) requestAnimationFrame(tick);
  }
  function reset() {
    play(false);
    world = new R.World(scene, model);
    t = 0;
    updateTime();
    request();
  }
  function repaint() {
    let n = Math.min(10, Math.ceil(scene.duration)),
      a = "";
    for (let i = 0; i <= n; i++)
      a +=
        '<span style="left:' +
        (i / n) * 100 +
        '%">' +
        short((i * scene.duration) / n) +
        "s</span>";
    $("ticks").innerHTML = a;
    $("track").style.setProperty("--tick", 100 / n / 5 + "%");
    $("duration").value = scene.duration;
    $("projects").innerHTML =
      icon("folder") +
      "<span>" +
      esc(scene.title) +
      "</span>" +
      icon("chevron", 14);
    $("stats").textContent =
      scene.objects.length +
      " objects  ·  " +
      model.tris.toLocaleString("en-US") +
      " tris";
    $("file").textContent = scene.title + ".rlx";
    $("count").textContent = scene.objects.length;
    tree();
    inspector();
    updateTime();
    request();
  }
  function snapshot() {
    let s = R.write(scene);
    return s;
  }
  function mark(raw) {
    let next = snapshot();
    if (lastState && lastState !== next) {
      history.push(lastState);
      if (history.length > 50) history.shift();
      future = [];
    }
    lastState = next;
    source = raw ?? next;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    try {
      localStorage.setItem("realix.userScene", source);
    } catch {}
  }
  function load(txt, record = true, select = 0) {
    let s = R.parse(txt),
      m = R.bake(s);
    renderer.load(s, m);
    scene = s;
    model = m;
    index = R.clamp(select, 0, s.objects.length - 1);
    matName = o().parts[0].mat;
    panel = 0;
    source = txt;
    dirty = false;
    reset();
    fit(true);
    repaint();
    if (record) mark(txt);
    else {
      lastState = snapshot();
      $("undo").disabled = !history.length;
      $("redo").disabled = !future.length;
    }
    if (codeMode) setCode(source);
    status("Ready");
  }
  function edit(rebuild = false) {
    if (rebuild) {
      try {
        let next = R.parse(snapshot());
        let m = R.bake(next);
        renderer.load(next, m);
        model = m;
        scene = next;
      } catch (e) {
        load(lastState, false);
        message(e.message);
        return;
      }
    }
    reset();
    mark();
    repaint();
  }
  function historyStep(back) {
    let a = back ? history : future,
      b = back ? future : history;
    if (!a.length) return;
    b.push(lastState);
    let c = cam.slice();
    load(a.pop(), false, index);
    cam = c;
    request();
  }
  function select(i, name) {
    index = i;
    panel = 0;
    matName = name ?? o().parts[0].mat;
    tree();
    inspector();
    $("tree").querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }
  function tree() {
    let node = $("tree");
    node.innerHTML = "";
    scene.objects.forEach((item, i) => {
      if (
        !nice(item.name).toLowerCase().includes($("find").value.toLowerCase())
      )
        return;
      let d = document.createElement("div");
      d.className =
        "item" + (index === i ? " sel" : "") + (item.hidden ? " muted" : "");
      d.innerHTML =
        icon(
          item.body
            ? "physics"
            : item.parts.length > 1
              ? "group"
              : item.parts[0].op === "sphere"
                ? "ball"
                : "cube",
          15,
        ) +
        "<span>" +
        esc(nice(item.name)) +
        '</span><button title="Toggle visibility">' +
        icon(item.hidden ? "off" : "eye", 15) +
        "</button>";
      d.onclick = () => select(i);
      d.querySelector("button").onclick = (e) => {
        e.stopPropagation();
        item.hidden = !item.hidden;
        edit();
      };
      node.appendChild(d);
    });
    swatches();
  }
  function swatches() {
    let box = $("swatches");
    box.innerHTML = "";
    for (let [name, m] of Object.entries(scene.mats)) {
      let b = document.createElement("button");
      b.innerHTML = '<i class="ball" style="--color:' + m.color + '"></i>';
      b.title = "Apply " + name + " to " + matName + " surfaces";
      b.className = name === matName ? "on" : "";
      b.onclick = () => {
        if (matName !== name) {
          o().parts.forEach((p) => {
            if (p.mat === matName) p.mat = name;
          });
          matName = name;
          panel = 0;
          edit();
        }
      };
      box.append(b);
    }
  }
  const options = (arr, val) =>
    arr
      .map(
        (x) =>
          "<option " +
          (String(x) === String(val) ? "selected" : "") +
          ' value="' +
          esc(x) +
          '">' +
          esc(nice(x)) +
          "</option>",
      )
      .join("");
  const btn = (id, k, title) =>
    '<button class="tiny" id="' +
    id +
    '" title="' +
    esc(title) +
    '">' +
    icon(k, 15) +
    "</button>";
  const block = (title, k, body, more = "") =>
    '<div class="block"><div class="prop">' +
    icon(k, 15) +
    title +
    '<div class="spacer"></div>' +
    more +
    "</div>" +
    body +
    "</div>";
  const row = (name, body) =>
    '<div class="row"><label>' + name + "</label>" + body + "</div>";
  const list = (title, k, names, val) =>
    row(
      title,
      '<select id="' +
        k +
        '" aria-label="' +
        title +
        '">' +
        options(names, val) +
        "</select>",
    );
  let handlers = [];
  function range(title, id, v, min, max, step, fn) {
    handlers.push(() => {
      let r = $(id),
        n = $(id + "N");
      function change(x) {
        x = R.clamp(+x, min, max);
        r.value = n.value = x;
        fn(x);
        request();
      }
      r.oninput = () => change(r.value);
      r.onchange = () => {
        mark();
      };
      n.onchange = () => {
        change(n.value);
        mark();
      };
    });
    let a =
      ' min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      short(v) +
      '"';
    return row(
      title,
      '<input type="range" aria-label="' +
        title +
        '" id="' +
        id +
        '"' +
        a +
        '><input type="number" class="number" aria-label="' +
        title +
        ' value" id="' +
        id +
        'N"' +
        a +
        ">",
    );
  }
  function xyz(label, key, a) {
    return (
      '<div class="sub">' +
      label +
      '</div><div class="xyz">' +
      a
        .map(
          (x, i) =>
            "<label>" +
            "XYZ"[i] +
            '<input type="number" aria-label="' +
            label +
            " " +
            "XYZ"[i] +
            '" data-v="' +
            key +
            i +
            '" step="' +
            (key === "r" || key === "spin" ? 1 : 0.05) +
            '" value="' +
            short(x) +
            '"></label>',
        )
        .join("") +
      "</div>"
    );
  }
  function inspector() {
    $("objectTab").className = panel ? "" : "on";
    $("worldTab").className = panel ? "on" : "";
    let pos = ctl.scrollTop;
    handlers = [];
    if (panel) {
      ctl.innerHTML =
        block(
          "Studio light",
          "sun",
          range(
            "Direction",
            "az",
            scene.light[0],
            -180,
            180,
            1,
            (x) => (scene.light[0] = x),
          ) +
            range(
              "Elevation",
              "el",
              scene.light[1],
              10,
              88,
              1,
              (x) => (scene.light[1] = x),
            ) +
            range(
              "Intensity",
              "power",
              scene.light[2],
              0.15,
              5,
              0.05,
              (x) => (scene.light[2] = x),
            ),
        ) +
        block(
          "Camera",
          "camera",
          range("Orbit", "yaw", cam[0], -180, 180, 1, (x) => {
            cam[0] = x;
            scene.camera = cam.slice();
          }) +
            range("Pitch", "pitch", cam[1], -87, 87, 1, (x) => {
              cam[1] = x;
              scene.camera = cam.slice();
            }) +
            range(
              "Sweep",
              "sweep",
              scene.orbit?.[1] ?? 0,
              -360,
              360,
              1,
              (x) => {
                scene.orbit = [cam[0], x, scene.duration];
                scene.camera = cam.slice();
              },
            ) +
            '<button class="plain" id="setcam">Save current view ' +
            icon("camera") +
            "</button>",
        ) +
        block(
          "Simulation",
          "physics",
          range("Gravity", "gravity", scene.gravity, 0, 50, 0.1, (x) => {
            scene.gravity = x;
            reset();
          }) + '<div class="sub">m/s²　·　180 physics steps/s</div>',
        );
      $("setcam").onclick = () => {
        scene.camera = cam.slice();
        mark();
        message("View saved to scene");
      };
    } else {
      let item = o(),
        m = scene.mats[matName],
        mats = [...new Set(item.parts.map((p) => p.mat))],
        b = item.body;
      ctl.innerHTML =
        '<div class="block"><div class="row">' +
        icon("cube", 18) +
        '<input type="text" id="name" aria-label="Object name" value="' +
        esc(nice(item.name)) +
        '">' +
        btn("copy", "copy", "Duplicate") +
        btn("remove", "trash", "Delete") +
        "</div></div>" +
        block(
          "Transform",
          "move",
          xyz("Position", "p", item.p) +
            xyz("Rotation °", "r", item.r) +
            xyz("Scale", "s", item.s),
          btn("zero", "reset", "Reset transform"),
        ) +
        block(
          "Material",
          "ball",
          '<div class="row"><i class="ball dot" style="--color:' +
            m.color +
            '"></i><select title="Material slot" id="slot">' +
            options(mats, matName) +
            "</select>" +
            btn("local", "copy", "Make material unique") +
            "</div>" +
            row(
              "Base color",
              '<input id="color" aria-label="Color" type="color" value="' +
                m.color +
                '"><input id="hex" aria-label="Hex color" maxlength="7" value="' +
                m.color.toUpperCase() +
                '">',
            ) +
            list("Finish", "finish", R.finishes, m.finish) +
            range(
              "Metallic",
              "metal",
              m.metal,
              0,
              1,
              0.01,
              (x) => (m.metal = x),
            ) +
            range(
              "Roughness",
              "rough",
              m.rough,
              0.03,
              1,
              0.01,
              (x) => (m.rough = x),
            ),
        ) +
        block(
          "Physics",
          "physics",
          list("Body", "mode", ["none", "fixed", "dynamic"], b?.[0] ?? "none") +
            (b
              ? list("Collider", "collider", ["box", "ball"], b[1]) +
                range("Mass (kg)", "mass", b[2], 0.01, 1000, 0.1, (x) => {
                  b[2] = x;
                  reset();
                }) +
                range("Bounce", "bounce", b[3], 0, 1, 0.01, (x) => {
                  b[3] = x;
                  reset();
                }) +
                range("Friction", "fric", b[4], 0, 2, 0.01, (x) => {
                  b[4] = x;
                  reset();
                })
              : ""),
        ) +
        block("Animation", "turn", xyz("Spin °/s", "spin", item.spin));
      $("name").onchange = (e) => {
        let k = e.target.value.trim().replaceAll(" ", "_");
        if (
          !/^[\w-]{1,52}$/.test(k) ||
          scene.objects.some((q) => q !== item && q.name === k)
        ) {
          message("Choose a unique name using letters, digits, - and _");
          return inspector();
        }
        for (let j of scene.joints)
          for (let i = 0; i < 2; i++) if (j[i] === item.name) j[i] = k;
        item.name = k;
        edit();
      };
      $("copy").onclick = duplicate;
      $("remove").onclick = remove;
      $("zero").onclick = () => {
        item.p = [0, 0, 0];
        item.r = [0, 0, 0];
        item.s = [1, 1, 1];
        edit();
      };
      all("[data-v]", ctl).forEach(
        (q) =>
          (q.onchange = () => {
            let key = q.dataset.v.slice(0, -1);
            item[key][+q.dataset.v.slice(-1)] = R.clamp(
              +q.value,
              key === "s" ? 0.001 : -10000,
              key === "s" ? 1000 : 10000,
            );
            edit();
          }),
      );
      $("slot").onchange = (e) => {
        matName = e.target.value;
        inspector();
        swatches();
      };
      $("local").onclick = () => newMaterial(true);
      $("color").oninput = (e) => {
        m.color = e.target.value;
        $("hex").value = m.color.toUpperCase();
        ctl.querySelector(".ball").style.setProperty("--color", m.color);
        swatches();
        request();
      };
      $("color").onchange = () => mark();
      $("hex").onchange = (e) => {
        let x = e.target.value.replace("#", "");
        if (/^[0-9a-f]{6}$/i.test(x)) {
          m.color = "#" + x;
          edit();
        } else {
          message("Expected #RRGGBB");
          inspector();
        }
      };
      $("finish").onchange = (e) => {
        m.finish = e.target.value;
        edit();
      };
      $("mode").onchange = (e) => {
        let v = e.target.value;
        item.body =
          v === "none"
            ? null
            : [
                v,
                b?.[1] ?? (item.parts[0].op === "sphere" ? "ball" : "box"),
                ...(b?.slice(2) ?? [1, 0.52, 0.4]),
              ];
        if (!item.body)
          scene.joints = scene.joints.filter(
            (j) => !j.slice(0, 2).includes(item.name),
          );
        edit();
      };
      if (b)
        $("collider").onchange = (e) => {
          b[1] = e.target.value;
          edit();
        };
    }
    handlers.forEach((f) => f());
    ctl.scrollTop = pos;
  }
  function unique(name, arr) {
    let i = 1;
    while (arr.includes(name + "_" + i)) i++;
    return name + "_" + i;
  }
  function newMaterial(copy) {
    let k = unique("Material", Object.keys(scene.mats));
    scene.mats[k] = copy
      ? { ...scene.mats[matName] }
      : { color: "#84a1fa", metal: 0.24, rough: 0.33, finish: "smooth" };
    o().parts.forEach((p) => {
      if (p.mat === matName) p.mat = k;
    });
    matName = k;
    panel = 0;
    edit();
  }
  function duplicate() {
    let q = structuredClone(o());
    q.name = unique(
      q.name.slice(0, 45),
      scene.objects.map((a) => a.name),
    );
    q.p[0] += frame().size * 0.22;
    scene.objects.splice(++index, 0, q);
    edit(true);
    select(index);
  }
  function remove() {
    if (scene.objects.length === 1)
      return message("A scene needs at least one object");
    scene.joints = scene.joints.filter(
      (j) => !j.slice(0, 2).includes(o().name),
    );
    scene.objects.splice(index, 1);
    index = Math.min(index, scene.objects.length - 1);
    matName = o().parts[0].mat;
    edit(true);
  }
  const tools = [
    ["orbit", "Orbit", "O"],
    ["pan", "Pan", "H"],
    ["move", "Move", "G"],
    ["turn", "Rotate", "R"],
    ["scale", "Scale", "S"],
  ];
  function changeTool(k) {
    tool = k;
    all("#tools button").forEach(
      (b) => (b.className = b.id === "t" + k ? "active" : ""),
    );
    cv.style.cursor =
      k === "orbit" ? "grab" : k === "scale" ? "nwse-resize" : "move";
  }
  function setCode(raw) {
    code.value = raw;
    dirty = false;
    lineNums();
    $("diag").className = "";
    $("diag").textContent = "Ctrl + Enter to compile";
  }
  function lineNums() {
    $("lines").textContent = code.value
      .split("\n")
      .map((_, i) => i + 1)
      .join("\n");
    $("lines").scrollTop = code.scrollTop;
  }
  function run() {
    try {
      let view = cam.slice(),
        before = scene.camera?.join();
      load(code.value, true, index);
      if (before === scene.camera?.join()) cam = view;
      $("diag").textContent =
        "Compiled  ·  " + model.tris.toLocaleString() + " triangles";
      return true;
    } catch (e) {
      $("diag").className = "bad";
      $("diag").textContent = e.message;
      return false;
    }
  }
  function mode(v) {
    if (!v && dirty && !run()) return;
    codeMode = v;
    document.querySelector("main").classList.toggle("coding", v);
    $("source").hidden = !v;
    $("design").className = v ? "" : "on";
    $("code").className = v ? "on" : "";
    if (v && !dirty) setCode(source);
    request();
  }
  code.oninput = () => {
    dirty = true;
    lineNums();
    $("diag").textContent = "Press Run to preview edits";
  };
  code.onscroll = () => {
    $("lines").scrollTop = code.scrollTop;
  };
  $("design").onclick = () => mode(false);
  $("code").onclick = () => mode(true);
  $("apply").onclick = run;
  const templates = {
    Box: "box M 0 0 0 1 1 1 0.075",
    Sphere: "sphere M 0 0 0 0.5 0.5 0.5",
    Cylinder: "cylinder M 0 0 0 0.5 1 96 0.044",
    Torus: "torus M 0 0 0 0.5 0.14 0 0 1",
    Vase: "turn M 0 0 0 y 0:-0.5 0.28:-0.5 0.36:-0.4 0.39:-0.22 0.36:0 0.2:0.24 0.16:0.38 0.17:0.5 0.15:0.5 0.14:0.35 0:0.09",
    Extrusion: "extrude M 0.25 -0.48:-0.5 0.48:-0.5 0.48:0 0:0.5 -0.48:0",
    Curve: "sweep M 0.076 -0.5:-0.5:0 -0.5:0.68:0 0.5:0.68:0 0.5:-0.5:0",
  };
  function addObject(k) {
    let name = unique(
        k,
        scene.objects.map((a) => a.name),
      ),
      bounds = frame(),
      p = bounds.center.slice();
    p[1] = Math.max(0.5, p[1]);
    p[2] = bounds.hi[2] + 0.6;
    let line = templates[k].replace(" M ", " " + matName + " ");
    let q = R.parse(
      "material " +
        matName +
        " 999999 0 0.4\nobject " +
        name +
        " " +
        p.join(" ") +
        "\n" +
        line +
        "\nend",
    ).objects[0];
    scene.objects.push(q);
    index = scene.objects.length - 1;
    panel = 0;
    edit(true);
    select(index);
    fit();
    changeTool("move");
  }
  $("add").onclick = () =>
    menuAt(
      "add",
      Object.keys(templates).map((k) => [
        k,
        k === "Sphere" ? "ball" : k === "Torus" ? "ring" : "cube",
        () => addObject(k),
      ]),
    );
  $("newmat").onclick = () => newMaterial(false);
  $("find").oninput = tree;
  $("objectTab").onclick = () => {
    panel = 0;
    inspector();
  };
  $("worldTab").onclick = () => {
    panel = 1;
    inspector();
  };
  $("undo").onclick = () => historyStep(true);
  $("redo").onclick = () => historyStep(false);
  $("fit").onclick = () => fit();
  $("views").innerHTML = icon("cube") + "Perspective" + icon("chevron", 13);
  $("views").onclick = () =>
    menuAt("views", [
      ["Frame all", "fit", () => fit()],
      ...[
        ["Front", 0, 0],
        ["Back", 180, 0],
        ["Left", -90, 0],
        ["Right", 90, 0],
        ["Above", 0, 87],
        ["Three quarter", 35, 24],
      ].map(([k, x, y]) => [
        k,
        "camera",
        () => {
          cam[0] = x;
          cam[1] = y;
          request();
        },
      ]),
    ]);
  $("tools").innerHTML = tools
    .map(
      ([k, name, key]) =>
        '<button id="t' +
        k +
        '" title="' +
        name +
        " (" +
        key +
        ')">' +
        icon(k, 18) +
        "</button>",
    )
    .join("");
  for (let [k] of tools) $("t" + k).onclick = () => changeTool(k);
  changeTool(tool);
  $("duration").onchange = (e) => {
    scene.duration = R.clamp(+e.target.value, 1, 60);
    edit();
  };
  $("play").onclick = () => play(!playing);
  $("start").onclick = () => {
    play(false);
    scrub(0);
  };
  $("end").onclick = () => {
    play(false);
    scrub(scene.duration);
  };
  $("seek").oninput = (e) => {
    play(false);
    scrub((scene.duration * +e.target.value) / 1000);
  };
  $("loop").onclick = () => {
    $("loop").classList.toggle("active", (loop = !loop));
  };
  cv.oncontextmenu = (e) => e.preventDefault();
  cv.onpointerdown = (e) => {
    cv.setPointerCapture(e.pointerId);
    let k = e.shiftKey || e.button === 2 || e.button === 1 ? "pan" : tool;
    if (codeMode && k !== "pan") k = "orbit";
    if (k !== "pan" && k !== "orbit") reset();
    drag = {
      x: e.clientX,
      y: e.clientY,
      k,
      cam: cam.slice(),
      item: structuredClone(o()),
      moved: false,
    };
  };
  cv.onpointermove = (e) => {
    if (!drag) return;
    let { x, y, k, item, cam: c } = drag,
      dx = e.clientX - x,
      dy = e.clientY - y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    if (k === "orbit") {
      cam[0] = ((c[0] - dx * 0.36 + 540) % 360) - 180;
      cam[1] = R.clamp(c[1] + dy * 0.32, -87, 87);
    } else if (k === "pan" || k === "move") {
      let f = (c[2] * 0.574) / cv.clientHeight,
        v = R.mm(R.axis(R.Y, c[0]), R.axis(R.X, -c[1])),
        offset = R.vector(v, [dx * f, -dy * f, 0]);
      if (k === "pan") cam = [...c.slice(0, 3), ...R.sub(c.slice(3), offset)];
      else o().p = R.add(item.p, offset);
    } else if (k === "turn") o().r = R.add(item.r, [dy * 0.5, dx * 0.5, 0]);
    else
      o().s = item.s.map((x) =>
        R.clamp(x * Math.exp((dx - dy) * 0.006), 0.001, 1000),
      );
    if (k !== "orbit" && k !== "pan") world = new R.World(scene, model);
    request();
  };
  cv.onpointercancel = () => (drag = null);
  cv.onpointerup = (e) => {
    if (!drag) return;
    if (!drag.moved && !codeMode && e.button === 0) {
      let r = cv.getBoundingClientRect(),
        hit = draw([
          (e.clientX - r.left) / r.width,
          (e.clientY - r.top) / r.height,
        ]);
      if (hit) select(...hit);
    }
    if (drag.moved && !["orbit", "pan"].includes(drag.k)) {
      mark();
      inspector();
    } else if (panel) inspector();
    drag = null;
  };
  cv.onwheel = (e) => {
    e.preventDefault();
    cam[2] = R.clamp(cam[2] * Math.exp(e.deltaY * 0.001), 0.05, 1e4);
    request();
  };
  cv.ondblclick = () => fit();
  const blank =
    "title Untitled\nmaterial Porcelain D8DCE7 0.05 0.31 ceramic\nobject Box 0 0.5 0\nbox Porcelain 0 0 0 1 1 1 0.08\nend";
  function openScene(raw) {
    try {
      if (dirty && !confirm("Discard uncompiled code?")) return;
      load(raw);
      $("find").value = "";
      tree();
    } catch (e) {
      message(e.message, 5500);
    }
  }
  $("projects").onclick = () =>
    menuAt("projects", [
      ["New scene", "plus", () => openScene(blank)],
      ["Open .rlx…", "folder", () => $("import").click()],
      ["Save source", "save", save],
      null,
      ...Object.entries({
        rangefinder: "Atlas 35",
        desk: "Walnut audio",
        marble: "Cascade",
        tower: "Impact test",
        kinetic: "Spring study",
        radio: "Radio",
      }).map(([k, name]) => [
        name,
        k === "rangefinder" ? "camera" : "cube",
        () => openScene(examples[k]),
      ]),
    ]);
  $("import").onchange = async (e) => {
    let file = e.target.files[0];
    if (file) {
      if (file.size > 2e6) message("Source limit is 2 MB");
      else openScene(await file.text());
    }
    e.target.value = "";
  };
  function download(blob, suffix) {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = scene.title.replace(/[^\w-]+/g, "-") + suffix;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  function save() {
    download(
      new Blob([codeMode ? code.value : source], { type: "text/plain" }),
      ".rlx",
    );
  }
  $("save").onclick = save;
  function saveFrame(w, h) {
    return new Promise((resolve, reject) => {
      try {
        renderer.render(camera(), world, w, h);
        cv.toBlob((b) => {
          request();
          if (b) resolve(b);
          else reject(Error("Image too large for this device"));
        }, "image/png");
      } catch (e) {
        request();
        reject(e);
      }
    });
  }
  $("export").onclick = () => {
    if (dirty && !run()) return;
    play(false);
    dialog(
      "Export scene",
      row(
        "Format",
        '<select id="format"><option value="glb">GLB · 3D model</option><option value="png">PNG · Image</option><option value="webm">WebM · Video at 24 fps</option><option value="rlx">RLX · Source</option><option value="r3d">R3D · Native model</option><option value="rbc">RBC · Native scene</option></select>',
      ) +
        '<div id="pixels" hidden>' +
        row(
          "Resolution",
          '<select id="size"><option value="1280">1280 × 720</option><option value="1920" selected>1920 × 1080</option><option value="3840">3840 × 2160</option></select>',
        ) +
        '</div><p id="info"></p><div class="row"><div class="spacer"></div><button id="go" class="primary">Download</button></div>',
    );
    let fmt = $("format");
    fmt.onchange = () => {
      $("pixels").hidden = !["png", "webm"].includes(fmt.value);
      $("info").textContent = {
        rlx: "Editable source with material settings and physics. Use World → Save current view to keep the viewing angle.",
        webm: "Full timeline at 24 fps with physics and camera motion. Silent video. Close to cancel.",
        png: "Current frame at 16:9. The render may include a wider or narrower view.",
        glb: "Visible objects at the current time. Includes PBR colors and labels. Procedural finishes and studio lighting stay in Realix.",
        r3d: "Static mesh with color, metal and roughness. Excludes labels and procedural finishes.",
        rbc: "Static geometry with native orbit camera. Excludes labels and procedural finishes.",
      }[fmt.value];
    };
    fmt.onchange();
    $("go").onclick = async () => {
      let f = fmt.value;
      try {
        $("go").disabled = true;
        if (f === "rlx") save();
        else if (f === "webm") {
          let controller = new AbortController(),
            cancel = () => controller.abort(),
            modal = $("modal");
          modal.addEventListener("close", cancel, { once: true });
          fmt.disabled = $("size").disabled = true;
          try {
            let clip = await encodeClip(
              cv,
              renderer,
              scene,
              model,
              cam,
              +$("size").value,
              (i, n) => {
                $("info").textContent = "Rendering frame " + i + " / " + n;
              },
              controller.signal,
            );
            if (!controller.signal.aborted) download(clip, ".webm");
          } finally {
            modal.removeEventListener("close", cancel);
            fmt.disabled = $("size").disabled = false;
            request();
          }
        } else if (f === "png") {
          let w = +$("size").value;
          download(await saveFrame(w, (w * 9) / 16), ".png");
        } else
          download(
            new Blob(
              [
                f === "glb"
                  ? Exchange.glb(scene, model, world)
                  : Exchange.binary(
                      { ...scene, camera: cam },
                      model,
                      world,
                      f === "rbc",
                    ),
              ],
              {
                type:
                  f === "glb"
                    ? "model/gltf-binary"
                    : "application/octet-stream",
              },
            ),
            "." + f,
          );
        $("modal").close();
      } catch (e) {
        $("info").textContent = e.message;
        $("go").disabled = false;
      }
    };
  };
  $("help").onclick = () =>
    dialog(
      "Working in Realix",
      "<p>Orbit by dragging. Shift + drag pans and the wheel zooms. Click a part to select its material. Use G, R or S to move, rotate or scale the selected object, O to orbit, and F to frame all.</p><p>Swatches replace the active material slot. The copy icon next to a material makes it unique. Dynamic bodies fall during playback. Press Space to play.</p><p>Edit the scene in Code and press Ctrl + Enter. Dimensions are metres, rotation is in degrees. Visual edits normalize your source and remove comments.</p><pre>style Jade { color: #078773; metal: 0.4; }\nobject Pebble 0 2 0\n  sphere Jade 0 0 0 0.4 0.4 0.4\n  body dynamic ball 1 0.7 0.35\nend</pre><p>Ctrl + S saves source. Use Export to download visible geometry or a rendered image.</p>",
    );
  window.addEventListener("keydown", (e) => {
    if ($("modal").open) return;
    let key = e.key.toLowerCase(),
      ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && key === "s") {
      e.preventDefault();
      save();
      return;
    }
    if (codeMode && ctrl && key === "enter") {
      e.preventDefault();
      run();
      return;
    }
    if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
    if (key === "escape") menu.hidden = true;
    if (ctrl && key === "z") {
      e.preventDefault();
      historyStep(!e.shiftKey);
      return;
    }
    if (ctrl && key === "d" && !codeMode) {
      e.preventDefault();
      duplicate();
      return;
    }
    if (key === " ") {
      e.preventDefault();
      play(!playing);
    }
    if (key === "delete" && !codeMode) remove();
    if (key === "f") fit();
    if (!ctrl)
      for (let [k, , letter] of tools)
        if (key === letter.toLowerCase()) changeTool(k);
  });
  try {
    renderer = Renderer.create(cv, atob(env64));
    let initial;
    try {
      initial = localStorage.getItem("realix.userScene");
    } catch {}
    try {
      load(initial || examples.rangefinder, false);
    } catch (err) {
      if (!initial) throw err;
      load(examples.rangefinder, false);
    }
    history = [];
    future = [];
    mode(false);
    new ResizeObserver(request).observe(cv);
    window.Realix = {
      compile: R.parse,
      load: (raw) => load(raw),
      source: () => source,
      inspect: () => ({
        title: scene.title,
        triangles: model.tris,
        objects: scene.objects.map((a) => a.name),
        time: t,
      }),
      seek: scrub,
      render: draw,
      frame: saveFrame,
      glb: () => Exchange.glb(scene, model, world),
      scene: (name) => load(examples[name]),
    };
  } catch (e) {
    status("Could not start");
    message(e.message, 0);
    console.error(e);
  }
})();
