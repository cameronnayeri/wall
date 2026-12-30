// Weather from Open-Meteo and pictures from Are.na. No keys needed.
(function () {
  const C = window.WALL || {}, ls = Store.ls;
  const json = async (u, ms) => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 15000);
    try { const r = await fetch(u, { signal: stop.signal }); if (!r.ok) throw new Error(r.status + ' ' + u); return await r.json(); } finally { clearTimeout(t); }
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
  // It starts from one board (config.js). Every image there also sits in other people's channels, so the wall
  // looks those up, counts how many of the board's images each channel shares, and shows pictures from the top ones.
  const BOARD = C.board || '', TOP = 40, NOT = /nsfw|nude|naked|porn|erotic|sex|fetish|gore/i;
  const mine = () => (Store.get('arena') || { data: {} }).data, web = () => { const w = Store.get('arena-web'); return w && w.data.board === BOARD ? w.data : null; };
  function channels() {
    const skip = mine().skip || [], w = web(), seen = {};
    const l = (mine().added || []).map((s) => ({ slug: s, title: name(s), shares: 0 })).concat(w ? w.top : []).filter((c) => skip.indexOf(c.slug) < 0 && !seen[c.slug] && (seen[c.slug] = 1));
    return l.length || !BOARD ? l : [{ slug: BOARD, title: name(BOARD), shares: 0 }];
  }
  const name = (s) => s.replace(/-[\w-]{11}$/, '').replace(/-/g, ' ');
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // Are.na allows 30 requests a minute without a login, so this takes its time and leaves room for the pictures.
  let scanning = false, note = '';
  async function scan() {
    const w = web();
    if (scanning || !BOARD || (w && w.done && Date.now() - w.at < 3 * 864e5) || Date.now() - ls.get('scan.failed', 0) < 10 * 60000) return;
    scanning = true;
    try {
      let s = ls.get('scan', null);
      if (!s || s.board !== BOARD) {
        s = { board: BOARD, ids: [], at: 0, tally: {} };
        for (let p = 1; p <= 10; p++) {
          const j = await json('https://api.are.na/v3/channels/' + BOARD + '/contents?per=100&page=' + p), l = j.data || [];
          l.forEach((b) => { if (arenaImage(b)) s.ids.push(b.id); });
          if (!(j.meta && j.meta.has_more_pages) && !(j.meta && p < j.meta.total_pages)) break;
          await wait(3000);
        }
        s.ids.sort(() => Math.random() - 0.5); s.ids = s.ids.slice(0, 300);
        if (!s.ids.length) throw new Error('empty board');
        ls.set('scan', s);
      }
      let bad = 0;
      const save = (done) => {
        const top = Object.keys(s.tally).map((k) => Object.assign({ slug: k }, s.tally[k])).sort((a, b) => b.shares - a.shares || b.size - a.size).slice(0, TOP);
        if (top.length) Store.put('arena-web', { board: BOARD, top, done, at: Date.now() }, 'arena-web');
      };
      while (s.at < s.ids.length) {
        note = 'Reading your board, ' + s.at + ' of ' + s.ids.length;
        await wait(3000);
        try {
          const j = await json('https://api.are.na/v3/blocks/' + s.ids[s.at] + '/connections?per=100');
          (j.data || []).forEach((c) => {
            if (!c || !c.slug || c.slug === BOARD || c.visibility === 'private' || NOT.test(c.title)) return;
            const n = c.counts || {}, t = s.tally[c.slug] = s.tally[c.slug] || { title: String(c.title || name(c.slug)).slice(0, 80), size: n.contents || n.blocks || 0, shares: 0 };
            t.shares++;
          });
          bad = 0;
        } catch (e) { if (++bad < 3) { await wait(20000); continue; } if (bad > 8) throw e; }
        s.at++; ls.set('scan', s);
        // Show something early, then again at the end.
        if (s.at === 20) save(false);
      }
      save(true); ls.del('scan');
    } catch (e) { ls.set('scan.failed', Date.now()); }
    note = ''; scanning = false;
  }
  const slug = (t) => { const m = String(t).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop(); return /^[\w-]+$/.test(m || '') ? m : ''; };
  function arenaImage(b) {
    const i = b && b.image;
    if (!i) return null;
    const u = (x) => typeof x === 'string' ? x : x && (x.src_2x || x.src || x.url), src = u(i.original) || i.src || u(i.large) || u(i.display);
    return src && { src, small: u(i.medium) || u(i.display) || u(i.small) || src };
  }
  // Channels that share more with the board come up more often.
  function deal(l) {
    return l.map((c) => [Math.pow(Math.random(), 1 / Math.sqrt(1 + c.shares)), c]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }
  async function arena() {
    let err = null;
    for (const c of deal(channels()).slice(0, 4)) try { const p = await arenaFrom(c); if (p) return p; } catch (e) { err = e; }
    if (err) throw err;
    return null;
  }
  async function arenaFrom(c) {
    const s = c.slug, n = ls.get('arena.pages.' + s, 1), page = 1 + Math.floor(Math.random() * n);
    const j = await json('https://api.are.na/v3/channels/' + s + '/contents?per=50&page=' + page), list = j.data || [];
    ls.set('arena.pages.' + s, Math.max(1, Math.min(200, (j.meta && j.meta.total_pages) || 1)));
    const seen = ls.get('arena.seen', []);
    let ok = list.filter((b) => arenaImage(b) && !hidden('arena-' + b.id) && !small(b.image));
    const fresh = ok.filter((b) => seen.indexOf(b.id) < 0);
    if (fresh.length) ok = fresh;
    if (!ok.length) return null;
    const b = pick(ok); seen.push(b.id); ls.set('arena.seen', seen.slice(-3000));
    const im = arenaImage(b);
    return { id: 'arena-' + b.id, from: 'Are.na', src: im.src, small: im.small, artist: '', title: b.title || b.generated_title || '', made: '', medium: '', channel: c.title };
  }

  // Loads a picture and shrinks it to the screen, so big files don't fill the iPad's memory.
  function load(src, ms) {
    return new Promise((ok, no) => {
      const i = new Image(), t = setTimeout(() => { i.src = ''; no(new Error('slow')); }, ms);
      i.decoding = 'async';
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
    const i = await load(p.src, 60000), w = i.naturalWidth, h = i.naturalHeight, fit = Math.min(SPOT[0] / w, SPOT[1] / h), fill = Math.max(STRIP[0] / w, STRIP[1] / h);
    if (Math.min(w, h) < LEAST) { i.src = ''; return null; }
    const f = Math.min(1, fit), got = { canvas: draw(i, w * f, h * f, 0, 0, w, h), strip: null };
    // Only sharp pictures that are not too wide get cropped.
    if (fill <= STRETCH && w / h <= 1.5) { const sw = STRIP[0] / fill, sh = STRIP[1] / fill; got.strip = draw(i, STRIP[0], STRIP[1], (w - sw) / 2, (h - sh) / 2, sw, sh); }
    i.src = '';
    return got;
  }

  // One picture is always loaded ahead, so changes are instant.
  const ahead = {}, loading = {};
  async function fetchOne() {
    const kept = Store.all('pic').filter((p) => p.data.keep && p.data.pic && p.data.pic.id.indexOf('arena') === 0);
    let err = null;
    for (let n = 0; n < 10; n++) {
      const p = !n && kept.length && Math.random() < 0.15 ? pick(kept).data.pic : await arena();
      if (!p) break;
      try { const c = await canvas(p); if (c) return Object.assign({ pic: p }, c); } catch (e) { err = e; }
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
    }, () => { state[kind] = 'Can\u2019t reach it'; tried[kind] = Date.now(); }).then(() => { loading[kind] = null; if (ahead[kind]) App.pictureReady(kind); });
  }
  window.Feeds = { weather, now, words, next, prepare, ready: (k) => !!ahead[k], state: (k) => note || (state[k] || 'Loading') + (state[k] === 'Working' ? ', ' + channels().length + ' channels' : ''), channels, scan, slug, board: BOARD };
})();
