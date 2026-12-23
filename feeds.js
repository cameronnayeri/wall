// Weather from Open-Meteo, art from the Met, finds from Are.na. No keys needed.
(function () {
  const C = window.WALL || {}, ls = Store.ls;
  const json = async (u, ms) => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 15000);
    try { const r = await fetch(u, { signal: stop.signal }); if (!r.ok) throw new Error(r.status + ' ' + u); return await r.json(); } finally { clearTimeout(t); }
  };

  // ---- weather
  const words = (c) => c === 0 ? 'Clear' : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow showers' : 'Thunderstorms';
  const wet = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'Snow' : c >= 95 ? 'Storms' : c >= 51 ? 'Rain' : '';
  async function weather() {
    const old = ls.get('weather', null);
    if (old && Date.now() - old.at < 20 * 60000) return;
    try {
      const j = await json('https://api.open-meteo.com/v1/forecast?latitude=' + C.lat + '&longitude=' + C.lon + '&current=temperature_2m,apparent_temperature,weather_code&hourly=temperature_2m,weather_code,snowfall&daily=weather_code,temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&precipitation_unit=inch&timezone=auto&forecast_days=6');
      const r = Math.round, i0 = Math.max(0, j.hourly.time.findIndex((t) => t > j.current.time) - 1);
      const hours = j.hourly.time.slice(i0, i0 + 24).map((t, i) => ({ h: Number(t.slice(11, 13)), temp: r(j.hourly.temperature_2m[i0 + i]), code: j.hourly.weather_code[i0 + i], snow: j.hourly.snowfall[i0 + i] || 0 }));
      ls.set('weather', {
        at: Date.now(), temp: r(j.current.temperature_2m), feels: r(j.current.apparent_temperature), code: j.current.weather_code, hours,
        days: j.daily.time.map((d, i) => ({ date: d, code: j.daily.weather_code[i], hi: r(j.daily.temperature_2m_max[i]), lo: r(j.daily.temperature_2m_min[i]) }))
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

  // ---- pictures that ship with the app, for when there is no internet
  const own = [
    ['wheat-field', 'Vincent van Gogh', 'Wheat Field with Cypresses', '1889', 'Oil on canvas'],
    ['houses', 'Vincent van Gogh', 'Houses and Figure', '1890', 'Oil on canvas'],
    ['great-wave', 'Katsushika Hokusai', 'Under the Wave off Kanagawa', 'About 1830', 'Woodblock print'],
    ['olive-trees', 'Vincent van Gogh', 'Olive Trees', '1889', 'Oil on canvas'],
    ['night-cafe', 'Vincent van Gogh', 'The Night Café', '1888', 'Oil on canvas'],
    ['starry-night', 'Vincent van Gogh', 'The Starry Night', '1889', 'Oil on canvas']
  ].map((a) => ({ id: 'own-' + a[0], from: 'Saved on this iPad', src: 'art/' + a[0] + '.jpg', artist: a[1], title: a[2], made: a[3], medium: a[4] }));

  const hidden = (id) => { const p = Store.get('pic-' + id); return !!(p && p.data.hide); };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---- the Met: well-known works from seven departments
  const DEPTS = [11, 6, 9, 21, 19, 14, 1];
  async function metIds(d) {
    const k = 'met.' + d, old = ls.get(k, null);
    if (old && Date.now() - old.at < 14 * 864e5) return old.ids;
    try {
      const j = await json('https://collectionapi.metmuseum.org/public/collection/v1.1/search?departmentId=' + d + '&isHighlight=true&hasImages=true&limit=500');
      ls.set(k, { at: Date.now(), ids: j.objectIDs || [] });
      return j.objectIDs || [];
    } catch (e) { if (old) return old.ids; throw e; }
  }
  async function met() {
    const seen = ls.get('met.seen', []);
    for (let n = 0; n < 8; n++) {
      const ids = await metIds(pick(DEPTS)), fresh = ids.filter((i) => seen.indexOf(i) < 0 && !hidden('met-' + i));
      if (!fresh.length) { if (ids.length) ls.set('met.seen', seen.filter((i) => ids.indexOf(i) < 0)); continue; }
      const i = pick(fresh); seen.push(i); ls.set('met.seen', seen.slice(-1500));
      const o = await json('https://collectionapi.metmuseum.org/public/collection/v1/objects/' + i).catch(() => null);
      if (!o || !o.isPublicDomain || !o.primaryImageSmall) continue;
      return { id: 'met-' + i, from: 'The Met', src: o.primaryImage || o.primaryImageSmall, small: o.primaryImageSmall, artist: o.artistDisplayName || o.culture || '', title: o.title, made: o.objectDate, medium: o.medium };
    }
    return null;
  }

  // ---- Are.na
  const channels = () => { const c = Store.get('arena'); return (c && c.data.slugs) || []; };
  const slug = (t) => { const m = String(t).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop(); return /^[\w-]+$/.test(m || '') ? m : ''; };
  function arenaImage(b) {
    const i = b && b.image;
    if (!i) return null;
    const u = (x) => x && (x.src_2x || x.src || x.url), src = u(i.large) || u(i.display) || i.src || u(i.original);
    return src && { src, small: u(i.small) || u(i.thumb) || src };
  }
  async function arena() {
    const all = channels();
    if (!all.length) return null;
    const s = pick(all), n = ls.get('arena.pages.' + s, 1), page = 1 + Math.floor(Math.random() * n);
    let list, pages = 1;
    try {
      const j = await json('https://api.are.na/v3/channels/' + s + '/contents?per=50&page=' + page);
      list = j.data || []; pages = (j.meta && j.meta.total_pages) || 1;
    } catch (e) {
      const j = await json('https://api.are.na/v2/channels/' + s + '/contents?per=50&page=' + page);
      list = j.contents || []; pages = list.length === 50 ? page + 1 : page;
    }
    ls.set('arena.pages.' + s, Math.max(1, pages));
    const seen = ls.get('arena.seen', []);
    let ok = list.filter((b) => arenaImage(b) && !hidden('arena-' + b.id));
    const fresh = ok.filter((b) => seen.indexOf(b.id) < 0);
    if (fresh.length) ok = fresh;
    if (!ok.length) return null;
    const b = pick(ok); seen.push(b.id); ls.set('arena.seen', seen.slice(-800));
    const im = arenaImage(b);
    return { id: 'arena-' + b.id, from: 'Are.na', src: im.src, small: im.small, artist: '', title: b.title || b.generated_title || '', made: '', medium: '', channel: s.replace(/-[\w]{11}$/, '').replace(/-/g, ' ') };
  }

  // Loads a picture and shrinks it to the screen, so the big museum files don't fill the iPad's memory.
  function load(src, ms) {
    return new Promise((ok, no) => {
      const i = new Image(), t = setTimeout(() => { i.src = ''; no(new Error('slow')); }, ms);
      i.decoding = 'async';
      i.onload = () => { clearTimeout(t); i.naturalWidth ? ok(i) : no(new Error('empty')); };
      i.onerror = () => { clearTimeout(t); no(new Error('image')); };
      i.src = src;
    });
  }
  async function canvas(p) {
    let i;
    try { i = await load(p.src, 45000); } catch (e) { if (!p.small || p.small === p.src) throw e; i = await load(p.small, 20000); }
    const f = Math.min(1, 1824 / i.naturalWidth, 2100 / i.naturalHeight), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * f)); c.height = Math.max(1, Math.round(i.naturalHeight * f));
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    i.src = '';
    return c;
  }

  // One picture is always loaded ahead, so changes are instant.
  const ahead = {}, loading = {};
  async function fetchOne(kind) {
    const kept = Store.all('pic').filter((p) => p.data.keep && p.data.pic && (p.data.pic.id.indexOf('arena') === 0) === (kind === 'arena'));
    let p = kept.length && Math.random() < 0.15 ? pick(kept).data.pic : null;
    if (!p) p = await (kind === 'arena' ? arena() : met());
    return p && { pic: p, canvas: await canvas(p) };
  }
  async function next(kind) {
    let got = ahead[kind]; ahead[kind] = null;
    if (!got && !loading[kind]) prepare(kind);
    if (!got && kind === 'met') {
      const ok = own.filter((p) => !hidden(p.id)), n = ls.get('own.n', 0);
      ls.set('own.n', n + 1);
      const p = (ok.length ? ok : own)[n % (ok.length || own.length)];
      try { got = { pic: p, canvas: await canvas(p) }; } catch (e) { return null; }
    }
    if (got) prepare(kind);
    return got;
  }
  function prepare(kind) {
    if (ahead[kind] || loading[kind]) return;
    loading[kind] = fetchOne(kind).then((g) => { ahead[kind] = g; }, () => {}).then(() => { loading[kind] = null; });
  }
  window.Feeds = { weather, now, words, next, prepare, ready: (k) => k === 'met' || !!ahead[k], channels, slug, own };
})();
