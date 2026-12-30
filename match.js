// Turns a picture's own colors into a background for the wall.
(function () {
  const lin = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gam = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  function toLab(r, g, b) {
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  }
  function raw(c) {
    const l = Math.pow(c[0] + 0.3963 * c[1] + 0.2158 * c[2], 3), m = Math.pow(c[0] - 0.1056 * c[1] - 0.0639 * c[2], 3), s = Math.pow(c[0] - 0.0895 * c[1] - 1.2915 * c[2], 3);
    return [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2685 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s];
  }
  // Too strong for the screen: give up strength, keep the hue.
  function rgb(c) {
    let k = 1, q = raw(c);
    while (k > 0.05 && q.some((v) => v < -0.002 || v > 1.002)) { k -= 0.05; q = raw([c[0], c[1] * k, c[2] * k]); }
    return q.map((v) => gam(clamp(v, 0, 1)));
  }
  const hex = (h) => toLab(...[0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16))));
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ease = (t) => t * t * (3 - 2 * t), chroma = (c) => Math.hypot(c[1], c[2]);
  const mean = (l) => [0, 1, 2].map((i) => l.reduce((s, c) => s + c[i], 0) / l.length);

  // Reads the part of a picture the strip shows, a tall slice from the middle, from a small copy of it.
  const W = 24, H = 84;
  function pixels(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, f = Math.max(380 / w, 1326 / h), sw = 380 / f, sh = 1326 / f, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = W; c.height = H; g.imageSmoothingQuality = 'high'; g.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H);
    return read(g.getImageData(0, 0, W, H).data);
  }
  // Strong colors count for more than white, gray and black, so a bright label on a white page isn't lost.
  const weigh = (c) => 0.12 + Math.min(1.6, Math.pow(chroma(c) / 0.09, 1.5));
  const heavy = (l) => { let t = 0; const o = [0, 0, 0]; l.forEach((c) => { const w = weigh(c); t += w; o[0] += c[0] * w; o[1] += c[1] * w; o[2] += c[2] * w; }); return o.map((v) => v / t); };
  function read(d) {
    const all = []; for (let i = 0; i < W * H; i++) all.push(toLab(lin(d[i * 4]), lin(d[i * 4 + 1]), lin(d[i * 4 + 2])));
    // Sorts the pixels into seven groups of like color. Each new group starts from the color least like the ones before.
    const far = (a, b) => (a[0] - b[0]) ** 2 * 0.6 + 5 * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2), near = (c) => { let b = 0, e = 1e9; k.forEach((q, i) => { const v = far(c, q); if (v < e) { e = v; b = i; } }); return b; };
    let k = [heavy(all)], own; while (k.length < 7) { let b = all[0], e = -1; all.forEach((c, i) => { if (i % 3) return; const v = Math.min(...k.map((q) => far(c, q))) * weigh(c); if (v > e) { e = v; b = c; } }); k.push(b); }
    for (let n = 0; n < 8; n++) { own = all.map(near); k = k.map((q, i) => { const g = all.filter((c, z) => own[z] === i); return g.length ? heavy(g) : q; }); }
    const size = k.map(() => 0); own.forEach((g, i) => { size[g] += weigh(all[i]); });
    // The five that matter most, dark to light.
    const pal = k.map((c, i) => [size[i], c]).sort((a, b) => b[0] - a[0]).slice(0, 5).map((x) => x[1]).sort((a, b) => a[0] - b[0]);
    // The leading color of any patch: the biggest group there, not a blend of everything.
    const lead = (x0, x1, y0, y1) => { const t = k.map(() => []); let sum = k.map(() => 0); for (let y = Math.max(0, Math.floor(y0 * H)); y < Math.min(H, Math.ceil(y1 * H)); y++) for (let x = Math.max(0, Math.floor(x0 * W)); x < Math.min(W, Math.ceil(x1 * W)); x++) { const i = y * W + x; t[own[i]].push(all[i]); sum[own[i]] += weigh(all[i]); } return heavy(t[sum.indexOf(Math.max(...sum))]); };
    const band = [0, 1, 2, 3, 4, 5].map((i) => lead(0, 1, i / 6, (i + 1) / 6)), edge = [0, 1, 2, 3, 4, 5].map((i) => lead(0.72, 1, i / 6, (i + 1) / 6));
    // A soft copy, eight across and twenty down, for the ones that spread out.
    const soft = []; for (let y = 0; y < 10; y++) for (let x = 0; x < 4; x++) { const g = []; for (let v = Math.floor(y * 8.4); v < Math.min(H, y * 8.4 + 8.4); v++) for (let u = x * 6; u < x * 6 + 6; u++) g.push(all[v * W + u]); soft.push(heavy(g)); }
    const strip = (x, y) => { const u = clamp(x, 0, 1) * 3, v = clamp(y, 0, 1) * 9, i = Math.min(2, u | 0), j = Math.min(8, v | 0), a = ease(u - i), b = ease(v - j); return mix(mix(soft[j * 4 + i], soft[j * 4 + i + 1], a), mix(soft[j * 4 + 4 + i], soft[j * 4 + 5 + i], a), b); };
    return { strip, band, edge, pal, avg: heavy(all), light: mean(all)[0], hot: all.filter((c) => c[0] > 0.76).length / all.length };
  }

  // How light the background may be, how strong the colors, and the brightest picture allowed.
  const TIMES = { Morning: { lo: 0.6, hi: 0.9, c: 1.35, max: 1 }, Midday: { lo: 0.46, hi: 0.84, c: 1.45, max: 1 }, Evening: { lo: 0.25, hi: 0.66, c: 1.5, max: 0.72 }, Night: { lo: 0.05, hi: 0.25, c: 1.1, max: 0.47 } };
  const SKY = { Morning: '8fb4c9 c9d3c4 f3dca0 fbc65a f79a3a f07a2c', Midday: '1c5fd0 2f7be0 4a98ea 74b5f0 a5d2f5 d3eafa', Evening: '2a3563 5a4a7e a9577d e4614f f7812f fdb03a', Night: '02030a 040816 071026 0a1632 0a1a3a 081430' };
  const ramp = (l) => (v) => { const p = clamp(v, 0, 1) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(p)); return mix(l[i], l[i + 1], ease(p - i)); };
  const rows = (p) => p.band;
  const vivid = (p) => p.pal.slice().sort((a, b) => chroma(b) - chroma(a))[0];
  // Each one gives a color for any point, x and y from 0 to 1.
  const WAYS = [
    ['Top to bottom', 'The picture\u2019s own colors, in the order they run down the strip', (p) => { const f = ramp(rows(p)); return (x, y) => f(y); }],
    ['Light on top', 'Its five main colors, lightest first', (p) => { const f = ramp(p.pal.slice().reverse()); return (x, y) => f(y); }],
    ['Dark on top', 'Its five main colors, darkest first', (p) => { const f = ramp(p.pal); return (x, y) => f(y); }],
    ['Bleed', 'The picture\u2019s right edge runs on across the wall and fades', (p) => { const f = ramp(p.edge); return (x, y) => mix(f(y), p.avg, ease(clamp((x - 0.3) / 0.7, 0, 1))); }],
    ['Opposite', 'The colors across the wheel from the picture', (p) => { const f = ramp(rows(p).map((c) => [c[0], -c[1], -c[2]])); return (x, y) => f(y); }],
    ['Two colors', 'The two that differ most, one into the other', (p) => { let b = [p.pal[0], p.pal[4]], d = -1; p.pal.forEach((a) => p.pal.forEach((c) => { const e = Math.hypot(a[1] - c[1], a[2] - c[2]) * 3 + Math.abs(a[0] - c[0]) * 0.5; if (e > d) { d = e; b = [a, c]; } })); const f = ramp([b[0], b[1]]); return (x, y) => f(y); }],
    ['One color', 'Only its strongest color, dark to light', (p) => { const v = vivid(p); return (x, y) => [0.2 + 0.7 * ease(y), v[1], v[2]]; }],
    ['Horizon', 'Two flat fields that meet in one soft line', (p) => { const a = p.band.slice(0, 3).sort((m, n) => chroma(n) - chroma(m))[0], l = p.band.slice(3).sort((m, n) => chroma(n) - chroma(m)), b = l.find((c) => Math.hypot(c[1] - a[1], c[2] - a[2]) > 0.05) || l[0]; return (x, y) => mix(a, b, ease(clamp((y - 0.5) / 0.12, 0, 1))); }],
    ['Glow', 'Its darkest color, lit by its brightest from one spot', (p) => { const by = (p.band.map((c, n) => [c[0], n]).sort((a, b) => b[0] - a[0])[0][1] + 0.5) / 6; return (x, y) => mix(p.pal[4], p.pal[0], ease(clamp(Math.hypot((x - 0.38) * 0.75, y - by) / 0.75, 0, 1))); }],
    ['Tinted sky', 'The sky you have now, pulled toward the picture', (p, t) => { const f = ramp(SKY[t].split(' ').map(hex)); return (x, y) => { const s = f(y), a = p.avg, k = chroma(a) > 0.02 ? 0.62 : 0.4; return [s[0], s[1] * (1 - k) + a[1] * 1.6 * k, s[2] * (1 - k) + a[2] * 1.6 * k]; }; }, 1],
    ['Side to side', 'Its five main colors, from left to right', (p) => { const f = ramp(p.pal); return (x) => f(x); }],
    ['Blur', 'The strip itself, stretched wide and out of focus', (p) => (x, y) => p.strip(x, y)]
  ];
  // The background on a small grid of red, green, blue. Lightness is moved to suit the hour, hues are left alone.
  const GX = 36, GY = 48;
  function field(p, way, time) {
    const w = WAYS[way], t = TIMES[time] || time, f = w[2](p, time), g = []; let lo = 9, hi = -9;
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const c = f(x / (GX - 1), y / (GY - 1)); g.push(c); if (c[0] < lo) lo = c[0]; if (c[0] > hi) hi = c[0]; }
    if (w[3]) return g.map(rgb);
    const own = Math.max(0.001, hi - lo), span = Math.min(t.hi - t.lo, Math.max((t.hi - t.lo) * 0.4, own * 1.25)), base = t.lo + (t.hi - t.lo - span) * clamp((lo + hi) / 2, 0, 1);
    return g.map((c) => { const l = base + (c[0] - lo) / own * span, k = t.c * Math.min(1, 0.35 * Math.min(1, l / 0.05) + 2 * l); return rgb([l, c[1] * k, c[2] * k]); });
  }
  const noise = new Float32Array(65536); { let a = 5; const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; for (let i = 0; i < 65536; i++) noise[i] = r() + r() - 1; }
  // Paints it with the grain, and says how black the boxes must be for white text to read at 7.5 to 1.
  function paint(cv, p, way, time, w, h) {
    const g = field(p, way, time), im = new ImageData(w, h), d = im.data; let o = 0, top = 0, q = g[0];
    const glow = (c, k) => 0.2126 * lin(c[0] * k) + 0.7152 * lin(c[1] * k) + 0.0722 * lin(c[2] * k);
    g.forEach((c) => { const l = glow(c, 1); if (l > top) { top = l; q = c; } });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = noise[(y * 1597 + x * 31 + (y * x >> 3)) & 65535], m = noise[(y * 911 + x * 53) & 65535], u = clamp((x + m * w * 0.012) / (w - 1), 0, 1) * (GX - 1), v = clamp((y + n * h * 0.012) / (h - 1), 0, 1) * (GY - 1), i = Math.min(GX - 2, u | 0), j = Math.min(GY - 2, v | 0), a = u - i, b = v - j, k = j * GX + i;
      const e = g[k], f = g[k + 1], r = g[k + GX], s = g[k + GX + 1], sum = e[0] + e[1] + e[2], z = sum < 1 ? 0 : n * Math.min(7, 1 + sum / 40);
      for (let c = 0; c < 3; c++) d[o++] = (e[c] * (1 - a) + f[c] * a) * (1 - b) + (r[c] * (1 - a) + s[c] * a) * b + z;
      d[o++] = 255;
    }
    cv.width = w; cv.height = h; cv.getContext('2d').putImageData(im, 0, 0);
    let a = 0.16; while (a < 0.8 && 1.05 / (glow(q, 1 - a) + 0.05) < 7.5) a += 0.01;
    return a;
  }
  // Dark enough for a bedroom at night: dim overall, and no large bright patch either.
  const dark = (p) => !!p && p.light <= 0.45 && p.hot <= 0.1;
  window.Match = { pixels, read, paint, WAYS, TIMES, dark, fits: (p, time) => time === 'Night' ? dark(p) : p.light <= TIMES[time].max };
})();
