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

  // ---- the Met: odd corners of the collection, never the famous things.
  // Each line is a search: words, then the department (6 Asian, 9 drawings and prints, 19 photographs, 14 Islamic,
  // 18 instruments, 12 sculpture and decorative arts, 4 armor, 5 Oceania, Africa and the Americas, 1 American, 8 costume).
  const THEMES = [
    ['alphabet letters', 9], ['typography', 9], ['trade card', 9], ['poster', 9], ['ornament grotesque', 9], ['lace pattern book', 9], ['fireworks', 9], ['anatomy', 9],
    ['skeleton', 9], ['monster', 9], ['perspective geometry', 9], ['costume design', 9], ['wallpaper', 9], ['textile design', 9], ['playing cards', 9], ['valentine', 9], ['map', 9], ['machine', 9], ['insects', 9],
    ['netsuke', 6], ['inro', 6], ['kimono', 6], ['ghost', 6], ['textile', 6], ['Noh mask', 6], ['tea bowl', 6], ['album of birds', 6], ['frog', 6], ['Korea', 6], ['robe', 6], ['surimono', 6], ['stencil', 6],
    ['calligraphy', 14], ['tile', 14], ['carpet', 14], ['ceramic bowl inscription', 14], ['astrolabe', 14],
    ['cyanotype', 19], ['x-ray', 19], ['botanical', 19], ['moon', 19], ['street', 19], ['interior', 19], ['motion study', 19], ['machine', 19], ['clouds', 19],
    ['helmet', 4], ['clock', 12], ['automaton', 12], ['chair', 12], ['textile sample', 12], ['glass', 12], ['snuffbox', 12], ['quilt', 1], ['weathervane', 1], ['chair', 1], ['glass vase', 1],
    ['mask', 5], ['textile', 5], ['feather', 5], ['gold ornament', 5], ['guitar', 18], ['harp', 18], ['shoes', 8], ['hat', 8]
  ];
  const FAMOUS = /van gogh|monet|manet\b|renoir|degas|c[ée]zanne|rembrandt|vermeer|gauguin|seurat|toulouse|picasso|matisse|klimt|botticelli|leonardo|michelangelo|raphael|raffaello|caravaggio|el greco|vel[áa]zquez|turner|sargent|whistler|homer|cassatt|leutze|hokusai|hiroshige|d[üu]rer|goya|bruegel|warhol|hopper|o.keeffe/i;
  const DULL = /fragment|sherd|\bcoin\b|scarab|\bbead\b|\bseal\b|manuscript leaf|title page|frontispiece|portrait of|virgin|crucifi|\bbutton\b/i;
  async function metIds(t) {
    const k = 'theme.' + t.join('.'), old = ls.get(k, null);
    if (old && Date.now() - old.at < 30 * 864e5) return old.ids;
    try {
      const j = await json('https://collectionapi.metmuseum.org/public/collection/v1.1/search?hasImages=true&q=' + encodeURIComponent(t[0]) + '&departmentId=' + t[1] + '&dateBegin=-3000&dateEnd=1929&limit=250');
      ls.set(k, { at: Date.now(), ids: j.objectIDs || [] });
      return j.objectIDs || [];
    } catch (e) { if (old) return old.ids; throw e; }
  }
  async function met() {
    const seen = ls.get('met.seen', []), last = ls.get('met.themes', []);
    // A different subject each time, and never the same thing twice until thousands have gone by.
    for (let n = 0; n < 6; n++) {
      const t = pick(THEMES.filter((x) => last.indexOf(x.join('.')) < 0));
      last.push(t.join('.')); ls.set('met.themes', last.slice(-30));
      const ids = (await metIds(t)).filter((i) => seen.indexOf(i) < 0 && !hidden('met-' + i));
      for (let m = 0; m < 8 && ids.length; m++) {
        const i = ids.splice(Math.floor(Math.random() * ids.length), 1)[0];
        const o = await json('https://collectionapi.metmuseum.org/public/collection/v1/objects/' + i).catch(() => null);
        if (!o) continue;
        seen.push(i); ls.set('met.seen', seen.slice(-4000));
        if (!o.isPublicDomain || !o.primaryImage || !o.primaryImageSmall || o.isHighlight || FAMOUS.test(o.artistDisplayName) || DULL.test(o.title + ' ' + o.objectName)) continue;
        return { id: 'met-' + i, from: 'The Met', src: o.primaryImage, small: o.primaryImageSmall, artist: o.artistDisplayName || o.culture || '', title: o.title, made: o.objectDate, medium: o.medium };
      }
    }
    return null;
  }

  // ---- Are.na
  // A few to start with. Add and remove them on a phone, under More.
  const START = ['utopian-scholastic', 'packaging-cfvkhoiclz8', 'objects-fsymtckymqo', 'furniture-objects-ynmc18dyhak', 'collection-shapes-objects-and-spaces'];
  const channels = () => { const c = Store.get('arena'); return (c && c.data.slugs) || START; };
  const slug = (t) => { const m = String(t).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop(); return /^[\w-]+$/.test(m || '') ? m : ''; };
  function arenaImage(b) {
    const i = b && b.image;
    if (!i) return null;
    const u = (x) => typeof x === 'string' ? x : x && (x.src_2x || x.src || x.url), src = u(i.original) || i.src || u(i.large) || u(i.display);
    return src && { src, small: u(i.medium) || u(i.display) || u(i.small) || src };
  }
  async function arena() {
    const all = channels().slice().sort(() => Math.random() - 0.5);
    let err = null;
    for (const s of all.slice(0, 4)) try { const p = await arenaFrom(s); if (p) return p; } catch (e) { err = e; }
    if (err) throw err;
    return null;
  }
  async function arenaFrom(s) {
    const n = ls.get('arena.pages.' + s, 1), page = 1 + Math.floor(Math.random() * n);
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
  // Screen pixels each spot needs: the whole picture on the idle screen, and the tall strip on Home.
  const SPOT = { met: [1824, 2020], arena: [1216, 2020] }, STRIP = [800, 2732], STRETCH = 1.3;
  function draw(i, w, h, sx, sy, sw, sh) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    g.imageSmoothingQuality = 'high'; g.drawImage(i, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }
  // Always from the full-size file. Gives nothing back when that file is too small to look sharp.
  async function canvas(p, kind) {
    const i = await load(p.src, 60000), w = i.naturalWidth, h = i.naturalHeight, fit = Math.min(SPOT[kind][0] / w, SPOT[kind][1] / h), fill = Math.max(STRIP[0] / w, STRIP[1] / h);
    if (fit > STRETCH) { i.src = ''; return null; }
    const f = Math.min(1, fit), got = { canvas: draw(i, w * f, h * f, 0, 0, w, h), strip: null };
    // Only sharp pictures that are not too wide get cropped.
    if (fill <= STRETCH && w / h <= 1.5) { const sw = STRIP[0] / fill, sh = STRIP[1] / fill; got.strip = draw(i, STRIP[0], STRIP[1], (w - sw) / 2, (h - sh) / 2, sw, sh); }
    i.src = '';
    return got;
  }

  // One picture is always loaded ahead, so changes are instant.
  const ahead = {}, loading = {};
  async function fetchOne(kind) {
    const kept = Store.all('pic').filter((p) => p.data.keep && p.data.pic && (p.data.pic.id.indexOf('arena') === 0) === (kind === 'arena'));
    let err = null;
    for (let n = 0; n < 5; n++) {
      const p = !n && kept.length && Math.random() < 0.15 ? pick(kept).data.pic : await (kind === 'arena' ? arena() : met());
      if (!p) break;
      try { const c = await canvas(p, kind); if (c) return Object.assign({ pic: p }, c); } catch (e) { err = e; }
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
    loading[kind] = fetchOne(kind).then((g) => {
      ahead[kind] = g; state[kind] = g ? 'Working' : 'Nothing found yet';
      if (!g) tried[kind] = Date.now();
    }, () => { state[kind] = 'Can\u2019t reach it'; tried[kind] = Date.now(); }).then(() => { loading[kind] = null; if (ahead[kind]) App.pictureReady(kind); });
  }
  window.Feeds = { weather, now, words, next, prepare, ready: (k) => !!ahead[k], state: (k) => state[k] || 'Loading', channels, slug };
})();
