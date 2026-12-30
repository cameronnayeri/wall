// The background: soft bands of color that follow the real sun outside, different every day.
(function () {
  const C = window.WALL || {}, LAT = C.lat || 42.37, LON = C.lon || -71.11;
  // Six colors from top to bottom. Each day picks its own from every group.
  const P = {
    dawn: ['0a1024 1a2348 46406e a05a68 e08050 f5b060', '0b1220 1c2c4a 3c4c74 8a7088 d89a80 f6c98a', '120c22 2c1c44 5c3462 a84c66 e8744c f9a852'],
    morning: ['8fb4c9 c9d3c4 f3dca0 fbc65a f79a3a f07a2c', 'f6e7c1 fbe08a fdc94e fba63f f58a4b ee7a5a', 'a9c6dd e3dfd6 fbe7b4 ffd56a ffb648 f99a3c', 'f2c9b6 f8d7a0 fde08a ffd35c fcb040 f28f35', '7fa6c4 b9c4c6 ecd0a8 f8b572 f5934a e9752f'],
    noon: ['1c5fd0 2f7be0 4a98ea 74b5f0 a5d2f5 d3eafa', '0f4fc4 1a66d6 2f83e4 4f9eec 7dbcf2 a9d6f6', '2a86d8 3f9be0 5cb0e6 86c8ea b4dfee dcf1ee', '3d7fcf 5a9bdc 86b9e6 b6d5ee dde8ee f3ecd6', '0b3fae 1550c4 2468d6 3d86e2 62a4ea 8cc0f0', '1f74c8 4a9ad8 8cc0e0 c4dde0 e6e6c8 f4e2a0'],
    sunset: ['2a3563 5a4a7e a9577d e4614f f7812f fdb03a', '0e1a3a 243a72 6a6aa8 d99ab0 f7704a f2401c', '3f5568 7e6a62 cf7a3c f58f2a fbb24a ffd67a', '5b5c9a 9c6a9e d4607a c23a3c 7e2a30 3a2238', '1a2030 3a3f52 8a5a4a d8743a 4a2c30 14101a', '7a8cc4 b9a6cc f0b6b4 f07a58 8e2a2a 1a0e14',
      '4a2a86 7a52b8 b98ad0 f0a0b8 fb8a5c f7642c', '28384e 4a5a66 80806a b89a48 e6b02c f7cc34', '101a44 2c3a80 6a4a9a c050a4 f06ab0 f9a6b8', '5a7488 a08a70 e08a3c e8501e c82a14 9a1a14', '1e2a52 3e5a8a 7a9ab4 d8c8a8 f7a850 ee6a2c', '3a2a3e 74404e b4583e e07a2e b8842a 5a5a3a', '16284a 2a4a78 4a7aa0 e0a080 e85a3a a82a3a'],
    dusk: ['070b1c 101a3e 1f2f66 3a3f78 5c4470 6e3f50', '060a18 0e1c3c 1a3860 2c4a70 4a4a68 704a4c', '0a081c 1c1240 38206a 5a2c78 742e68 6a2a44'],
    late: ['02030a 040816 071026 0a1632 0a1a3a 081430', '02040a 030a18 05122a 081a3a 0a2044 071838'],
    black: ['000000 000000 000000 000000 000000 000000']
  };
  // ---- color, mixed the way eyes see it so blue to orange never turns to mud
  const lin = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const cut = (v) => Math.max(0, Math.min(255, 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
  function lab(h) {
    const r = lin(parseInt(h.slice(0, 2), 16)), g = lin(parseInt(h.slice(2, 4), 16)), b = lin(parseInt(h.slice(4), 16));
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  }
  function rgb(c) {
    const l = Math.pow(c[0] + 0.3963 * c[1] + 0.2158 * c[2], 3), m = Math.pow(c[0] - 0.1056 * c[1] - 0.0639 * c[2], 3), s = Math.pow(c[0] - 0.0895 * c[1] - 1.2915 * c[2], 3);
    return [cut(4.0767 * l - 3.3077 * m + 0.231 * s), cut(-1.2685 * l + 2.6098 * m - 0.3413 * s), cut(-0.0042 * l - 0.7034 * m + 1.7076 * s)];
  }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ease = (t) => t * t * (3 - 2 * t);

  // ---- the day
  const dayNo = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  // Sunrise and sunset in minutes after midnight.
  function sun(d) {
    const n = dayNo(d) - Math.round(Date.UTC(d.getFullYear(), 0, 1) / 864e5), g = 2 * Math.PI / 365 * (n + 0.5), rad = Math.PI / 180, s = Math.sin, c = Math.cos;
    const eq = 229.18 * (0.000075 + 0.001868 * c(g) - 0.032077 * s(g) - 0.014615 * c(2 * g) - 0.040849 * s(2 * g)), de = 0.006918 - 0.399912 * c(g) + 0.070257 * s(g) - 0.006758 * c(2 * g) + 0.000907 * s(2 * g);
    const x = c(90.833 * rad) / (c(LAT * rad) * c(de)) - Math.tan(LAT * rad) * Math.tan(de), ha = Math.acos(Math.max(-1, Math.min(1, x))) / rad, off = -new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTimezoneOffset();
    return [720 - 4 * (LON + ha) - eq + off, 720 - 4 * (LON - ha) - eq + off];
  }
  const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  let plan = null;
  function day(d) {
    const n = dayNo(d);
    if (plan && plan.n === n) return plan;
    const [up, down] = sun(d), r = rnd(n * 7919);
    // Stepping through the groups by a fixed stride means two days running never match.
    const get = (k, step) => { const l = P[k]; return { c: l[(n * step) % l.length].split(' ').map(lab), at: [0, 0.2, 0.4, 0.6, 0.8, 1].map((v, i) => (i && i < 5 ? v + (r() - 0.5) * 0.13 : v)) }; };
    const dawn = get('dawn', 1), morning = get('morning', 2), noon = get('noon', 5), sunset = get('sunset', 5), dusk = get('dusk', 1), late = get('late', 1), black = get('black', 1), mid = (up + down) / 2;
    const end = Math.min(1439, Math.max(down + 170, 22 * 60));
    // [minute, look]. Between two of them the sky slowly turns from one into the other.
    return (plan = { n, up, down, end, keys: [[0, black], [up - 80, black], [up - 15, dawn], [up + 45, morning], [Math.max(up + 130, 10 * 60), morning], [Math.max(mid - 20, 11.5 * 60), noon], [down - 110, noon], [down - 30, sunset], [down + 70, sunset], [down + 125, dusk], [down + 165, late], [end - 20, late], [end, black], [1440, black]] });
  }
  // The same day for colors that come from a picture: how light they may be, and how strong.
  const BLACK = [0, 0, 0], DAWN = [0.16, 0.5, 1.3], MORN = [0.6, 0.9, 1.35], NOON = [0.46, 0.84, 1.45], EVE = [0.25, 0.66, 1.5], NIGHT = [0.05, 0.25, 1.1];
  const span = (p) => { const u = p.up, w = p.down; return [[0, BLACK], [u - 80, BLACK], [u - 15, DAWN], [u + 45, MORN], [Math.max(u + 130, 600), MORN], [Math.max((u + w) / 2 - 20, 690), NOON], [w - 110, NOON], [w - 30, EVE], [w + 40, EVE], [w + 90, NIGHT], [p.end - 20, NIGHT], [p.end, BLACK], [1440, BLACK]]; };
  function room() {
    const t = now(), k = span(day(t.d)); let i = 0;
    while (i < k.length - 2 && t.m >= k[i + 1][0]) i++;
    const f = ease(Math.max(0, Math.min(1, (t.m - k[i][0]) / Math.max(1, k[i + 1][0] - k[i][0])))), e = mix(k[i][1], k[i + 1][1], f);
    return { lo: e[0], hi: e[1], c: e[2] };
  }
  // Night, when only dark pictures may show. It can look a few minutes ahead.
  function dark(ahead) { const t = now(), d = day(t.d), m = (t.m + (ahead || 0)) % 1440; return m > d.down + 60 || m < d.up - 15; }
  let shift = null;
  const now = () => { const d = new Date(); return { d, m: shift === null ? d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 : shift }; };
  function look() {
    const t = now(), k = day(t.d).keys; let i = 0;
    while (i < k.length - 2 && t.m >= k[i + 1][0]) i++;
    const a = k[i], b = k[i + 1], f = ease(Math.max(0, Math.min(1, (t.m - a[0]) / Math.max(1, b[0] - a[0]))));
    return { c: a[1].c.map((x, j) => mix(x, b[1].c[j], f)), at: a[1].at.map((x, j) => x + (b[1].at[j] - x) * f) };
  }
  function at(s, y) {
    let i = 0; while (i < 4 && y > s.at[i + 1]) i++;
    return mix(s.c[i], s.c[i + 1], ease(Math.max(0, Math.min(1, (y - s.at[i]) / (s.at[i + 1] - s.at[i])))));
  }

  // ---- painting, with the grain of ink on newsprint
  let grain = null;
  const glow = (q, f) => 0.2126 * lin(q[0] * f) + 0.7152 * lin(q[1] * f) + 0.0722 * lin(q[2] * f);
  function paint(c, quick, pal) {
    const w = quick ? 128 : 512, h = quick ? 171 : 683;
    if (pal) return Match.paint(c, pal, 0, room(), w, h);
    const s = look();
    if (c.width !== w) { c.width = w; c.height = h; }
    if (!grain) { const r = rnd(5); grain = new Float32Array(1 << 16); for (let i = 0; i < grain.length; i++) grain[i] = r() + r() - 1; }
    const g = c.getContext('2d'), im = g.createImageData(w, h), p = im.data, rows = []; let top = [0, 0, 0], most = 0;
    for (let y = 0; y < h; y++) rows.push(rgb(at(s, y / (h - 1))));
rows.forEach((q) => { const l = glow(q, 1); if (l > most) { most = l; top = q; } });
    // Each column sits a hair higher or lower than the next, like a roller that never pressed quite evenly.
    const lift = new Float32Array(w); for (let x = 0; x < w; x++) lift[x] = h * (0.006 * Math.sin(x / w * 9 + 1) + 0.004 * Math.sin(x / w * 23)) + grain[x * 7 & 65535] * h * 0.004;
    let o = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = grain[(y * 1597 + x * 31 + (y * x >> 3)) & 65535], q = rows[Math.max(0, Math.min(h - 1, Math.round(y + lift[x] + n * h * 0.012)))], m = n * Math.min(7, 1 + (q[0] + q[1] + q[2]) / 40);
      if (q[0] + q[1] + q[2] < 1) { p[o] = p[o + 1] = p[o + 2] = 0; } else { p[o] = q[0] + m; p[o + 1] = q[1] + m; p[o + 2] = q[2] + m; }
      p[o + 3] = 255; o += 4;
    }
    g.putImageData(im, 0, 0);
    // How black the boxes must be for white text to read at 7.5 to 1 on the brightest part.
    let a = 0.16; while (a < 0.8 && 1.05 / (glow(top, 1 - a) + 0.05) < 7.5) a += 0.01;
    return a;
  }

  // How much to darken the whole screen, following the light outside.
  function dim() {
    const t = now().m, d = day(now().d), f = (a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    return Math.max(0.3 * (1 - f(d.up - 30, d.up + 60)), 0.4 * f(d.down + 60, d.down + 165));
  }
  window.Sky = { paint, dim, dark, sun, shift(m) { shift = m; }, shifted: () => shift !== null };
})();
