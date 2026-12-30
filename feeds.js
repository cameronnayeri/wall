// Weather from Open-Meteo and pictures from Are.na. No keys needed.
(function () {
  const C = window.WALL || {}, ls = Store.ls;
  const json = async (u, ms, look) => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 15000);
    try { const r = await fetch(u, { signal: stop.signal }); if (look) look(r); if (!r.ok) throw Object.assign(new Error(r.status + ' ' + u), { status: r.status }); return await r.json(); } finally { clearTimeout(t); }
  };

  // ---- weather
  const words = (c) => c === 0 ? 'Clear' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow showers' : 'Thunderstorms';
  const wet = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'Snow' : c >= 95 ? 'Storms' : c >= 51 ? 'Rain' : '';
  // A big storm: 4 inches of snow or 1 inch of rain in a day, and more likely than not.
  function storm(d, i) {
    const at = (k) => (d[k] && d[k][i]) || 0;
    return at('precipitation_probability_max') < 50 ? '' : at('snowfall_sum') >= 4 ? 'snow' : at('precipitation_sum') >= 1 ? 'rain' : '';
  }
  // The chance, how much, and of what: "70%, 0.3 in rain" or "80%, 2 in snow". Nothing expected is "Dry".
  function fall(d, i) {
    const at = (k) => (d[k] && d[k][i]) || 0, snow = at('snowfall_sum'), rain = at('precipitation_sum'), n = (v) => (v < 1 ? v.toFixed(1) : String(Math.round(v))) + ' in ', p = at('precipitation_probability_max') + '%';
    if (snow >= 0.1) return p + ', ' + n(snow) + 'snow';
    if (rain >= 0.05) return p + ', ' + rain.toFixed(1) + ' in rain';
    return p === '0%' ? 'Dry' : p + (wet(at('weather_code')) === 'Snow' || (d.temperature_2m_max && at('temperature_2m_max') <= 33) ? ' snow' : ' rain');
  }
  async function weather() {
    const old = ls.get('weather', null);
    if (old && old.days[0] && old.days[0].wet && Date.now() - old.at < 20 * 60000) return;
    try {
      const j = await json('https://api.open-meteo.com/v1/forecast?latitude=' + C.lat + '&longitude=' + C.lon + '&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,weather_code,snowfall&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,precipitation_probability_max&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto&forecast_days=10');
      const r = Math.round, i0 = Math.max(0, j.hourly.time.findIndex((t) => t > j.current.time) - 1);
      const hours = j.hourly.time.slice(i0, i0 + 24).map((t, i) => ({ h: Number(t.slice(11, 13)), temp: r(j.hourly.temperature_2m[i0 + i]), code: j.hourly.weather_code[i0 + i], snow: j.hourly.snowfall[i0 + i] || 0 }));
      ls.set('weather', {
        at: Date.now(), temp: r(j.current.temperature_2m), feels: r(j.current.apparent_temperature), code: j.current.weather_code, hours,
        days: j.daily.time.map((d, i) => ({ date: d, code: j.daily.weather_code[i], hi: r(j.daily.temperature_2m_max[i]), lo: r(j.daily.temperature_2m_min[i]), wet: fall(j.daily, i), storm: storm(j.daily, i) }))
      });
      App.refresh();
    } catch (e) {}
  }
  function now() {
    const w = ls.get('weather', null);
    if (!w || Date.now() - w.at > 6 * 3600000) return null;
    const cur = wet(w.code), o = { temp: w.temp + '°', feels: w.feels + '°', word: words(w.code), next: '', more: '', hours: w.hours, days: w.days };
    const at = (h) => (h % 12 || 12) + (h === 0 ? ' at night' : '');
    if (!cur) {
      const i = w.hours.findIndex((h, n) => n > 0 && n < 18 && wet(h.code));
      if (i > 0) o.next = wet(w.hours[i].code) + ' after ' + at(w.hours[i].h);
    } else {
      const i = w.hours.findIndex((h, n) => n > 0 && !wet(h.code));
      o.next = i > 0 && i < 12 ? cur + ' until ' + at(w.hours[i].h) : cur;
    }
    const snow = w.hours.reduce((n, h) => n + h.snow, 0);
    if (snow >= 0.5) o.more = 'About ' + (snow < 1 ? 'half an inch' : Math.round(snow) + (Math.round(snow) === 1 ? ' inch' : ' inches')) + ' of snow in the next day';
    return o;
  }

  const hidden = (id) => { const p = Store.get('pic-' + id); return !!(p && p.data.hide); };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---- Are.na
  // Pictures come straight from the channels listed in config.js, plus any added on the phone.
  const LIST = (C.boards || []).map((b) => ({ slug: b[0], title: b[1] })), MINUTE = 60000;
  const mine = () => (Store.get('arena') || { data: {} }).data;
  const name = (s) => s.replace(/-[\w-]{11}$/, '').replace(/-/g, ' ');
  function channels() {
    const skip = mine().skip || [], seen = {};
    return LIST.concat((mine().added || []).map((s) => ({ slug: s, title: name(s) }))).filter((c) => skip.indexOf(c.slug) < 0 && !seen[c.slug] && (seen[c.slug] = 1));
  }
  // Every call goes through here, to stay well under the 30 a minute Are.na allows a whole house.
  async function ask(path) {
    for (;;) {
      const t = Date.now(), sent = ls.get('arena.sent', []).filter((x) => x > t - MINUTE && x <= t), hold = ls.get('arena.hold', 0) - t;
      const ms = hold > 0 && hold <= 5 * MINUTE ? hold : sent.length >= 20 ? sent[0] + MINUTE - t : 0;
      if (ms <= 0) { ls.set('arena.sent', sent.concat(t)); break; }
      await new Promise((ok) => setTimeout(ok, ms + 50));
    }
    try { return await json('https://api.are.na/v3/' + path, 20000); }
    catch (e) { if (e.status === 429) ls.set('arena.hold', Date.now() + 2 * MINUTE); throw e; }
  }
  // Bigger channels come up more often, but not by so much that small ones never do.
  function wander() {
    const l = channels().map((c) => [Math.sqrt(ls.get('arena.pages.' + c.slug, 2)), c]); let r = Math.random() * l.reduce((n, x) => n + x[0], 0);
    for (const x of l) if ((r -= x[0]) <= 0) return x[1];
    return l.length ? l[0][1] : null;
  }
  const slug = (t) => { const m = String(t).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop(); return /^[\w-]+$/.test(m || '') ? m : ''; };
  function arenaImage(b) {
    const i = b && b.image;
    if (!i) return null;
    const u = (x) => typeof x === 'string' ? x : x && (x.src_2x || x.src || x.url), src = u(i.original) || i.src || u(i.large) || u(i.display);
    return src && { src, small: u(i.medium) || u(i.display) || u(i.small) || src };
  }
  // A few tries in the same channel before moving on, since small pictures get skipped.
  let trail = null;
  async function arena(again) {
    if (!again || !trail) trail = wander();
    if (!trail) return null;
    const p = await arenaFrom(trail);
    if (!p) trail = null;
    return p;
  }
  // ---- night: only dark pictures, and nothing that moves. The app says when it is night.
  let isNight = () => false;
  // The next picture shows in about ten minutes, so look that far ahead.
  const night = () => isNight(12);
  // Every dark picture that turns up is remembered, so there is always something for the night.
  function dusk(p) { if (p.gif) return; const l = ls.get('arena.dusk', []).filter((x) => x.id !== p.id); l.push(p); ls.set('arena.dusk', l.slice(-150)); }
  function again() {
    const last = ls.get('shown', []).slice(0, 8).map((p) => p.id), from = channels().map((c) => c.slug), l = ls.get('arena.dusk', []).filter((p) => from.indexOf(p.slug) >= 0).concat(Store.all('pic').filter((k) => k.data.keep && k.data.pic && k.data.pic.dark && !k.data.pic.gif && /^arena/.test(k.data.pic.id)).map((k) => k.data.pic)).filter((p) => !hidden(p.id)), some = l.filter((p) => last.indexOf(p.id) < 0);
    return l.length ? pick(some.length ? some : l) : null;
  }
  // Looks at small copies to find a dark one, without loading the big files.
  async function darkOne(list, c, seen) {
    const known = ls.get('arena.light', {}), l = list.filter((b) => !known[b.id]).map((b) => [Math.random() * (b.image.width && b.image.height ? shows(b.image.width, b.image.height) : 0.5), b]).sort((x, y) => y[0] - x[0]).map((x) => x[1]).slice(0, 16), hits = [];
    for (let n = 0; n < l.length && !hits.length; n += 4) await Promise.all(l.slice(n, n + 4).map(async (b) => {
      const s = b.image.small, u = (s && (s.src || s.src_2x)) || arenaImage(b).small; let o = '';
      try {
        const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000), r = await fetch(u, { signal: stop.signal }).finally(() => clearTimeout(t));
        if (!r.ok) return;
        o = URL.createObjectURL(await r.blob());
        const i = await load(o, 10000), p = Match.pixels(i);
        if (Match.dark(p)) { hits.push(b); dusk(Object.assign(made(b, c), { dark: true })); } else known[b.id] = 1;
      } catch (e) {} finally { if (o) URL.revokeObjectURL(o); }
    }));
    const k = Object.keys(known); while (k.length > 3000) delete known[k.shift()];
    ls.set('arena.light', known);
    if (!hits.length) return null;
    seen.push(hits[0].id); ls.set('arena.seen', seen.slice(-3000));
    return made(hits[0], c);
  }
  // Pages just read are used again for ten minutes, so a few tries in a row cost one call.
  let pages = [];
  async function contents(path) {
    pages = pages.filter((p) => Date.now() - p.at < 10 * MINUTE).slice(-6);
    const had = pages.find((p) => p.path === path);
    if (had) return had.j;
    const j = await ask(path);
    pages.push({ path, j, at: Date.now() });
    return j;
  }
  async function arenaFrom(c) {
    const s = c.slug, n = ls.get('arena.pages.' + s, 1), page = 1 + Math.floor(Math.random() * n);
    const j = await contents('channels/' + s + '/contents?per=50&page=' + page), list = j.data || [];
    ls.set('arena.pages.' + s, Math.max(1, Math.min(200, (j.meta && j.meta.total_pages) || 1)));
    const seen = ls.get('arena.seen', []);
    let ok = list.filter((b) => arenaImage(b) && !hidden('arena-' + b.id) && !small(b.image));
    const fresh = ok.filter((b) => seen.indexOf(b.id) < 0);
    if (fresh.length) ok = fresh;
    if (!ok.length) return null;
    // The sharpest at the size they will show go first.
    const soft = (b) => { const i = b.image; return i.width && i.height ? scale(i.width, i.height) : 2; };
    const all = ok.filter((b) => soft(b) <= 2 && !gif(b));
    ok = [STRETCH, 2].map((m) => ok.filter((b) => soft(b) <= m)).find((l) => l.length) || ok;
    if (night()) return darkOne(all, c, seen);
    // Shapes that suit the space come up much more often than ones that lose most of themselves.
    const fit = ok.map((b) => { const i = b.image, v = i.width && i.height ? shows(i.width, i.height) : 0.5; return v < 0.35 ? 0.01 : v * v * v; }); let r = Math.random() * fit.reduce((x, y) => x + y, 0), n0 = 0;
    while (n0 < ok.length - 1 && (r -= fit[n0]) > 0) n0++;
    const b = ok[n0]; seen.push(b.id); ls.set('arena.seen', seen.slice(-3000));
    return made(b, c);
  }
  const gif = (b) => /gif/i.test(b.image.content_type || '') || /\.gif$/i.test(b.image.filename || '') || /\.gif([?#]|$)/i.test(arenaImage(b).src);
  function made(b, c) {
    const im = arenaImage(b);
    return { id: 'arena-' + b.id, slug: c.slug, gif: gif(b), from: 'Are.na', src: im.src, small: im.small, artist: '', title: b.title || b.generated_title || '', made: '', medium: '', channel: c.title };
  }

  // Loads a picture and shrinks it to the screen, so big files don't fill the iPad's memory.
  function load(src, ms, open) {
    return new Promise((ok, no) => {
      const i = new Image(), t = setTimeout(() => { i.src = ''; no(new Error('slow')); }, ms);
      i.decoding = 'async'; if (open) i.crossOrigin = 'anonymous';
      i.onload = () => { clearTimeout(t); i.naturalWidth ? ok(i) : no(new Error('empty')); };
      i.onerror = () => { clearTimeout(t); no(new Error('image')); };
      i.src = src;
    });
  }
  // Screen pixels each spot needs: the whole picture on the idle screen, and the top of Home.
  // There it always fills the space. How much of it shows, from 0 to 1, decides how often its shape gets picked.
  const shows = (w, h) => { const r = w / h / (TOP[0] / TOP[1]); return Math.min(r, 1 / r); };
  const scale = (w, h) => Math.max(TOP[0] / w, TOP[1] / h);
  // Where to cut: the stretch with the most going on, leaning toward the middle. From 0, the start, to 1, the end.
  function aim(i, w, h, part) {
    try {
      const tall = w / h < TOP[0] / TOP[1], n = 60, m = 40, c = draw(i, tall ? m : n, tall ? n : m, 0, 0, w, h), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, e = [];
      const at = (a, b) => { const k = (tall ? a * m + b : b * n + a) * 4; return [d[k], d[k + 1], d[k + 2]]; }, gap = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
      for (let a = 0; a < n; a++) { let t = 0; for (let b = 0; b < m; b++) { const p = at(a, b); if (a) t += Math.min(160, gap(p, at(a - 1, b))); if (b) t += Math.min(160, gap(p, at(a, b - 1))); } e.push(t); }
      const size = Math.round(n * part), all = e.reduce((x, y) => x + y, 1); let best = 0.5, most = -1;
      for (let a = 0; a + size <= n; a++) { const o = n > size ? a / (n - size) : 0.5, v = e.slice(a, a + size).reduce((x, y) => x + y, 0) / all - 0.25 * (o - 0.45) * (o - 0.45); if (v > most) { most = v; best = o; } }
      return best;
    } catch (x) { return 0.5; }
  }
  const SPOT = [1824, 2020], TOP = [2048, 1104], STRETCH = 1.3;
  // Nothing smaller than this on its short side, in pixels. Set in config.js.
  const LEAST = C.smallest || 1000, small = (i) => !!(i && i.width && i.height && Math.min(i.width, i.height) < LEAST);
  function draw(i, w, h, sx, sy, sw, sh) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    g.imageSmoothingQuality = 'high'; g.drawImage(i, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }
  // Always from the full-size file. Gives nothing back when that file is too small to look sharp.
  async function canvas(p) {
    // Asked for in the way that lets the wall read its colors. Failing that, just the picture.
    const i = await load(p.src, 60000, true).catch(() => load(p.src, 60000)), w = i.naturalWidth, h = i.naturalHeight, fit = Math.min(SPOT[0] / w, SPOT[1] / h), s = scale(w, h);
    if (Math.min(w, h) < LEAST) { i.src = ''; return null; }
    const f = Math.min(1, fit), got = { canvas: draw(i, w * f, h * f, 0, 0, w, h), strip: null, pal: null };
    { const sw = Math.min(w, TOP[0] / s), sh = Math.min(h, TOP[1] / s), to = aim(i, w, h, Math.min(sw / w, sh / h)); got.strip = draw(i, sw * s, sh * s, (w - sw) * to, (h - sh) * to, sw, sh); }
    i.src = '';
    try { got.pal = Match.pixels(got.strip); } catch (e) {}
    p.dark = !!got.pal && Match.dark(got.pal);
    if (p.dark) dusk(p);
    return got;
  }

  // One picture is always loaded ahead, so changes are instant.
  const ahead = {}, loading = {};
  async function fetchOne() {
    const kept = Store.all('pic').filter((p) => p.data.keep && p.data.pic && p.data.pic.id.indexOf('arena') === 0);
    let err = null;
    for (let n = 0; n < 9; n++) {
      let p = null;
      const dim = night();
      try { p = dim && n > 3 ? again() : !n && !dim && kept.length && Math.random() < 0.15 ? pick(kept).data.pic : await arena(n % 3); }
      catch (e) { if (dim) { trail = null; p = again(); } else if (e.status === 429 || n > 3) throw e; else { trail = null; err = e; } }
      if (!p) continue;
      try { const c = await canvas(p); if (c && night() && (!p.dark || p.gif)) { c.canvas.width = c.strip.width = 0; continue; } if (c) return Object.assign({ pic: p }, c); } catch (e) { err = e; }
    }
    if (err) throw err;
    return null;
  }
  async function next(kind) {
    const got = ahead[kind]; ahead[kind] = null;
    prepare(kind);
    return got;
  }
  const state = {}, tried = {};
  function prepare(kind) {
    if (ahead[kind] || loading[kind] || Date.now() - (tried[kind] || 0) < 60000) return;
    loading[kind] = fetchOne().then((g) => {
      ahead[kind] = g; state[kind] = g ? 'Working' : 'Nothing found yet';
      if (!g) tried[kind] = Date.now();
    }, (e) => { state[kind] = 'Can\u2019t reach it' + (e && e.status ? ', error ' + e.status : ''); tried[kind] = Date.now(); }).then(() => { loading[kind] = null; if (ahead[kind]) App.pictureReady(kind); });
  }
  // One short line for the settings page that says what is going on, or what went wrong.
  function status(k) {
    const n = channels().length;
    return (state[k] || 'Loading') + (state[k] === 'Working' && k === 'arena' ? ', ' + n + (n === 1 ? ' channel' : ' channels') : '');
  }
  // A bright picture that was loaded before dark never comes up after it.
  function ready(k) { const g = ahead[k]; if (g && isNight(0) && (!g.pic.dark || g.pic.gif)) { g.canvas.width = g.strip.width = 0; ahead[k] = null; prepare(k); } return !!ahead[k]; }
  window.Feeds = { weather, now, words, next, prepare, ready, nightIs(f) { isNight = f; }, state: status, channels, slug };
})();
