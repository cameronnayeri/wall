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
  // The chance, then how much: "70%, 0.3 in" or "80%, 2 in snow".
  function fall(d, i) {
    const at = (k) => (d[k] && d[k][i]) || 0, snow = at('snowfall_sum'), rain = at('precipitation_sum'), n = (v) => (v < 1 ? v.toFixed(1) : String(Math.round(v))) + ' in';
    return at('precipitation_probability_max') + '%' + (snow >= 0.1 ? ', ' + n(snow) + ' snow' : rain >= 0.05 ? ', ' + rain.toFixed(1) + ' in' : '');
  }
  async function weather() {
    const old = ls.get('weather', null);
    if (old && old.days[0] && old.days[0].wet && Date.now() - old.at < 20 * 60000) return;
    try {
      const j = await json('https://api.open-meteo.com/v1/forecast?latitude=' + C.lat + '&longitude=' + C.lon + '&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,weather_code,snowfall&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,precipitation_probability_max&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto&forecast_days=6');
      const r = Math.round, i0 = Math.max(0, j.hourly.time.findIndex((t) => t > j.current.time) - 1);
      const hours = j.hourly.time.slice(i0, i0 + 24).map((t, i) => ({ h: Number(t.slice(11, 13)), temp: r(j.hourly.temperature_2m[i0 + i]), code: j.hourly.weather_code[i0 + i], snow: j.hourly.snowfall[i0 + i] || 0 }));
      ls.set('weather', {
        at: Date.now(), temp: r(j.current.temperature_2m), feels: r(j.current.apparent_temperature), code: j.current.weather_code, hours,
        days: j.daily.time.map((d, i) => ({ date: d, code: j.daily.weather_code[i], hi: r(j.daily.temperature_2m_max[i]), lo: r(j.daily.temperature_2m_min[i]), wet: fall(j.daily, i) }))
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
  // It follows links the way a person would. For each new picture it takes one image from the board (config.js),
  // asks which other channels that image is in, and shows something from one of them. Channels that share more
  // with the board come up more often by themselves, and there is no need to read through everything.
  const BOARD = C.board || '', NOT = /nsfw|nude|naked|porn|erotic|sex|fetish|gore/i, MINUTE = 60000;
  const mine = () => (Store.get('arena') || { data: {} }).data, found = () => { const w = Store.get('arena-web'); return (w && w.data.board === BOARD && w.data.top) || []; };
  const name = (s) => s.replace(/-[\w-]{11}$/, '').replace(/-/g, ' ');
  const own = { slug: BOARD, title: name(BOARD), shares: 0 };
  const allowed = (c) => (mine().skip || []).indexOf(c.slug) < 0;
  const added = () => (mine().added || []).map((s) => ({ slug: s, title: name(s), shares: 0 }));
  // The channels met so far, for the list on the phone.
  function channels() {
    const seen = {}, l = added().concat(found()).filter((c) => allowed(c) && !seen[c.slug] && (seen[c.slug] = 1));
    return l.length || !BOARD ? l : [own];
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
  // Remember a channel and how many of the board's images it has turned out to share.
  function meet(list, id) {
    const asked = ls.get('arena.asked', []);
    if (asked.indexOf(id) >= 0) return;
    ls.set('arena.asked', asked.concat(id).slice(-1000));
    const by = {}; found().forEach((c) => { by[c.slug] = Object.assign({}, c); });
    list.forEach((c) => { (by[c.slug] = by[c.slug] || { slug: c.slug, title: String(c.title || name(c.slug)).slice(0, 60), shares: 0 }).shares++; });
    Store.put('arena-web', { board: BOARD, top: Object.keys(by).map((k) => by[k]).sort((a, b) => b.shares - a.shares).slice(0, 60) }, 'arena-web');
  }
  let why = '';
  async function wander() {
    if (added().filter(allowed).length && Math.random() < 0.25) return pick(added().filter(allowed));
    // Skipping quickly: go back to channels already met, which takes one call instead of three.
    const busy = ls.get('arena.sent', []).filter((x) => x > Date.now() - MINUTE).length > 6, met = found().filter(allowed);
    if (busy && met.length > 3) return pick(met);
    // After a refusal, leave it alone for an hour and use the channels already met.
    if (ls.get('arena.refused', 0) < Date.now() - 60 * MINUTE) try {
      const n = ls.get('arena.pages.' + BOARD, 1), j = await contents('channels/' + BOARD + '/contents?per=50&page=' + (1 + Math.floor(Math.random() * n)));
      ls.set('arena.pages.' + BOARD, Math.max(1, (j.meta && j.meta.total_pages) || 1));
      const blocks = (j.data || []).filter(arenaImage);
      for (let i = 0; i < 3 && blocks.length; i++) {
        const b = blocks.splice(Math.floor(Math.random() * blocks.length), 1)[0], r = await ask('blocks/' + b.id + '/connections?per=100');
        const l = (r.data || []).map((x) => (x && x.channel) || x).filter((c) => c && c.slug && c.slug !== BOARD && c.visibility !== 'private' && !NOT.test(c.title));
        why = '';
        if (!l.length) continue;
        meet(l, b.id);
        const ok = l.filter(allowed); if (ok.length) return pick(ok);
      }
    } catch (e) {
      why = 'Lookup failed: ' + (e.status || 'no answer');
      if (e.status === 401 || e.status === 403 || e.status === 404) ls.set('arena.refused', Date.now());
    }
    const l = found().filter(allowed);
    return l.length ? pick(l) : own;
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
    if (!again || !trail) trail = await wander();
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
    const last = ls.get('shown', []).slice(0, 8).map((p) => p.id), l = ls.get('arena.dusk', []).concat(Store.all('pic').filter((k) => k.data.keep && k.data.pic && k.data.pic.dark && !k.data.pic.gif && /^arena/.test(k.data.pic.id)).map((k) => k.data.pic)).filter((p) => !hidden(p.id)), some = l.filter((p) => last.indexOf(p.id) < 0);
    return l.length ? pick(some.length ? some : l) : null;
  }
  // Looks at small copies to find a dark one, without loading the big files.
  async function darkOne(list, c, seen) {
    const known = ls.get('arena.light', {}), l = list.filter((b) => !known[b.id]).sort(() => Math.random() - 0.5).slice(0, 16), hits = [];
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
    // Sharp, not too wide pictures fill the strip best, so those go first, then the next sharpest.
    const soft = (b) => { const i = b.image; return i.width && i.height ? Math.max(STRIP[0] / i.width, STRIP[1] / i.height, i.width / i.height > 1.5 ? 2 : 0) : 2; };
    const all = ok.filter((b) => soft(b) <= 2 && !gif(b));
    ok = [STRETCH, 2].map((m) => ok.filter((b) => soft(b) <= m)).find((l) => l.length) || ok;
    if (night()) return darkOne(all, c, seen);
    const b = pick(ok); seen.push(b.id); ls.set('arena.seen', seen.slice(-3000));
    return made(b, c);
  }
  const gif = (b) => /gif/i.test(b.image.content_type || '') || /\.gif$/i.test(b.image.filename || '') || /\.gif([?#]|$)/i.test(arenaImage(b).src);
  function made(b, c) {
    const im = arenaImage(b);
    return { id: 'arena-' + b.id, gif: gif(b), from: 'Are.na', src: im.src, small: im.small, artist: '', title: b.title || b.generated_title || '', made: '', medium: '', channel: c.title };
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
  // Screen pixels each spot needs: the whole picture on the idle screen, and the tall strip on Home.
  const SPOT = [1824, 2020], STRIP = [800, 2732], STRETCH = 1.3;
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
    const i = await load(p.src, 60000, true).catch(() => load(p.src, 60000)), w = i.naturalWidth, h = i.naturalHeight, fit = Math.min(SPOT[0] / w, SPOT[1] / h), fill = Math.max(STRIP[0] / w, STRIP[1] / h);
    if (Math.min(w, h) < LEAST) { i.src = ''; return null; }
    const f = Math.min(1, fit), got = { canvas: draw(i, w * f, h * f, 0, 0, w, h), strip: null, pal: null };
    // The strip is always filled, cropped from the middle.
    { const sw = STRIP[0] / fill, sh = STRIP[1] / fill; got.strip = draw(i, STRIP[0], STRIP[1], (w - sw) / 2, (h - sh) / 2, sw, sh); }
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
    const n = found().length;
    return (state[k] || 'Loading') + (state[k] === 'Working' && k === 'arena' ? (n ? ', ' + n + (n === 1 ? ' channel' : ' channels') + ' so far' : ', from your own board') : '') + (why && k === 'arena' ? '. ' + why : '');
  }
  // A bright picture that was loaded before dark never comes up after it.
  function ready(k) { const g = ahead[k]; if (g && isNight(0) && (!g.pic.dark || g.pic.gif)) { g.canvas.width = g.strip.width = 0; ahead[k] = null; prepare(k); } return !!ahead[k]; }
  window.Feeds = { weather, now, words, next, prepare, ready, nightIs(f) { isNight = f; }, state: status, channels, slug, board: BOARD };
})();
