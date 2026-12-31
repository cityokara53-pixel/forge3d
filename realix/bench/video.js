// Minimal single-track WebM writer. WebCodecs encodes frames at deterministic
// scene timestamps, independent of the interactive display's actual rate.
async function encodeClip(
  cv,
  renderer,
  scene,
  model,
  camera,
  width,
  report,
  signal,
) {
  if (!window.VideoEncoder || !window.VideoFrame)
    throw Error(
      "Video export requires a secure browser with WebCodecs. Use bench/fast.py for native MP4.",
    );
  let height = (width * 9) / 16,
    rate = 24,
    frames = Math.round(scene.duration * rate);
  let config = {
    codec: "vp8",
    width,
    height,
    framerate: rate,
    bitrate: Math.round(width * height * 6),
  };
  if (!(await VideoEncoder.isConfigSupported(config)).supported)
    throw Error("VP8 is unavailable. Use bench/fast.py for MP4.");
  const arr = (...bytes) => new Uint8Array(bytes);
  const bytes = (s) => new TextEncoder().encode(s);
  function uint(value) {
    let a = [];
    do {
      a.unshift(value % 256);
      value = Math.floor(value / 256);
    } while (value);
    return arr(...a);
  }
  function size(n) {
    let k = 1;
    while (n >= 2 ** (7 * k) - 1) k++;
    let a = new Uint8Array(k);
    for (let i = k - 1; i >= 0; i--) {
      a[i] = n % 256;
      n = Math.floor(n / 256);
    }
    a[0] |= 128 >> (k - 1);
    return a;
  }
  function elem(id, ...parts) {
    let b = new Blob(parts);
    return new Blob([uint(id), size(b.size), b]);
  }
  function number(id, n) {
    return elem(id, uint(n));
  }
  let duration = new DataView(new ArrayBuffer(8));
  duration.setFloat64(0, (frames * 1000) / rate);
  const header = elem(
    0x1a45dfa3,
    number(0x4286, 1),
    number(0x42f7, 1),
    number(0x42f2, 4),
    number(0x42f3, 8),
    elem(0x4282, bytes("webm")),
    number(0x4287, 2),
    number(0x4285, 2),
  );
  const name = bytes("Realix");
  let info = elem(
    0x1549a966,
    number(0x2ad7b1, 1000000),
    elem(0x4d80, name),
    elem(0x5741, name),
    elem(0x4489, duration.buffer),
  );
  let tracks = elem(
    0x1654ae6b,
    elem(
      0xae,
      number(0xd7, 1),
      number(0x73c5, 1),
      number(0x83, 1),
      elem(0x86, bytes("V_VP8")),
      number(0x23e383, Math.round(1e9 / rate)),
      elem(0xe0, number(0xb0, width), number(0xba, height)),
    ),
  );
  let blocks = [],
    error,
    world = new R.World(scene, model);
  const encoder = new VideoEncoder({
    output(chunk) {
      let data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      blocks.push(
        elem(
          0x1f43b675,
          number(0xe7, Math.round(chunk.timestamp / 1000)),
          elem(0xa3, arr(0x81, 0, 0, chunk.type === "key" ? 128 : 0), data),
        ),
      );
    },
    error(e) {
      error = e;
    },
  });
  try {
    encoder.configure(config);
    for (let i = 0; i < frames; i++) {
      if (signal.aborted) throw Error("Export cancelled");
      if (error) throw error;
      let time = i / rate,
        c = camera.slice();
      world.advance(time);
      c[0] += ((scene.orbit?.[1] || 0) * i) / Math.max(1, frames - 1);
      renderer.render(c, world, width, height);
      let f = new VideoFrame(cv, {
        timestamp: Math.round(time * 1e6),
        duration: Math.round(1e6 / rate),
      });
      try {
        encoder.encode(f, { keyFrame: i % 48 === 0 });
      } finally {
        f.close();
      }
      if (encoder.encodeQueueSize >= 4) await encoder.flush();
      report(i + 1, frames);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await encoder.flush();
    if (error) throw error;
    if (blocks.length !== frames) throw Error("Encoded frame count mismatch");
    return new Blob([header, elem(0x18538067, info, tracks, ...blocks)], {
      type: "video/webm",
    });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
