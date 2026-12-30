// Everything the two of you add lives in one list of items, saved on the device first
// and synced to Supabase when there is internet.
(function () {
  const C = window.WALL || {};
  const mem = {};
  const ls = {
    get(k, d) { try { const v = localStorage.getItem('wall.' + k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem('wall.' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { delete mem[k]; try { localStorage.removeItem('wall.' + k); } catch (e) {} }
  };
  let items = ls.get('items', {});
  let outbox = ls.get('outbox', []);
  let session = ls.get('session', null);
  let listeners = [];
  let lastOk = ls.get('lastOk', 0), failing = false, busy = false, again = false, stamp = 0;

  const cloud = () => !!(C.url && C.key);
  const base = () => C.url.replace(/\/+$/, '');
  const tell = () => listeners.forEach((f) => f());
  const save = () => { ls.set('items', items); ls.set('outbox', outbox); };
  // Always later than the copy it replaces, even if another device's clock runs ahead.
  const now = (k) => (stamp = Math.max(Date.now(), stamp + 1, items[k] ? items[k].edited_at + 1 : 0));
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function put(kind, data, key) {
    const k = key || id(), old = items[k];
    items[k] = { id: k, kind, data: Object.assign({}, old && !old.deleted ? old.data : {}, data), deleted: false, edited_at: now(k) };
    if (outbox.indexOf(k) < 0) outbox.push(k);
    save(); tell(); sync();
    return k;
  }
  function remove(k) {
    if (!items[k] || items[k].deleted) return;
    items[k] = { id: k, kind: items[k].kind, data: {}, deleted: true, edited_at: now(k) };
    if (outbox.indexOf(k) < 0) outbox.push(k);
    save(); tell(); sync();
  }
  // Puts something back exactly as it was.
  function restore(i) {
    items[i.id] = { id: i.id, kind: i.kind, data: JSON.parse(JSON.stringify(i.data)), deleted: false, edited_at: now(i.id) };
    if (outbox.indexOf(i.id) < 0) outbox.push(i.id);
    save(); tell(); sync();
  }
  const get = (k) => (items[k] && !items[k].deleted ? items[k] : null);
  const all = (kind) => Object.keys(items).map((k) => items[k]).filter((i) => i.kind === kind && !i.deleted);

  // ---- sign in
  function keep(r) {
    session = { access: r.access_token, refresh: r.refresh_token, until: Date.now() + (r.expires_in - 90) * 1000, uid: r.user.id };
    ls.set('session', session);
  }
  async function token(grant, body) {
    const r = await fetch(base() + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.msg || 'Sign in failed'); e.status = r.status; throw e; }
    keep(j);
  }
  async function signIn(email, password) {
    await token('password', { email, password });
    ls.del('since');
    // Things added before signing in come along.
    outbox = Object.keys(items); save(); tell(); sync();
  }
  function signOut() { session = null; ls.del('session'); ls.del('since'); items = {}; outbox = []; save(); tell(); }
  async function auth() {
    if (Date.now() > session.until) {
      try { await token('refresh_token', { refresh_token: session.refresh }); }
      catch (e) { if (e.status === 400 || e.status === 401 || e.status === 403) { session = null; ls.del('session'); tell(); } throw e; }
    }
    return { apikey: C.key, Authorization: 'Bearer ' + session.access };
  }

  // ---- sync
  async function sync() {
    if (!cloud() || !session) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const h = await auth(), sent = outbox.slice(0, 200).map((k) => items[k]).filter(Boolean);
      // A photo's picture goes up before its entry, so other devices never find it missing.
      for (const i of sent) if (i.kind === 'photo' && !i.deleted && !ls.get('up.' + i.id, 0)) await upload(i.id, h);
      if (sent.length) {
        const rows = sent.map((i) => ({ id: i.id, kind: i.kind, data: i.data, deleted: i.deleted, edited_at: i.edited_at }));
        const r = await fetch(base() + '/rest/v1/items?on_conflict=user_id,id', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, h), body: JSON.stringify(rows) });
        if (!r.ok) throw new Error('send ' + r.status);
        outbox = outbox.filter((k) => { const s = sent.find((i) => i.id === k); return !s || items[k].edited_at !== s.edited_at; });
        save();
        if (outbox.length) again = true;
      }
      let since = ls.get('since', '1970-01-01T00:00:00Z'), changed = false;
      for (;;) {
        // Look back a few seconds, so two devices saving at once can't slip past each other.
        const from = new Date(Math.max(0, new Date(since).getTime() - 5000)).toISOString();
        const more = async (offset) => {
          const r = await fetch(base() + '/rest/v1/items?select=id,kind,data,deleted,edited_at,changed_at&order=changed_at.asc,id.asc&limit=500&offset=' + offset + '&changed_at=gte.' + encodeURIComponent(from), { headers: h });
          if (!r.ok) throw new Error('get ' + r.status);
          return r.json();
        };
        let offset = 0, rows;
        do {
          rows = await more(offset); offset += rows.length;
          for (const r of rows) {
            const mine = items[r.id], at = Number(r.edited_at);
            if (!mine || at > mine.edited_at) { items[r.id] = { id: r.id, kind: r.kind, data: r.data, deleted: r.deleted, edited_at: at }; changed = true; }
            if (r.changed_at > since) since = r.changed_at;
          }
        } while (rows.length === 500);
        break;
      }
      ls.set('since', since);
      if (changed) save();
      lastOk = Date.now(); ls.set('lastOk', lastOk);
      const was = failing; failing = false;
      if (changed || was) tell();
    } catch (e) {
      if (!failing) { failing = true; tell(); }
    } finally {
      busy = false;
      if (again) { again = false; if (!failing) setTimeout(sync, 50); }
    }
  }

  // ---- once a day, write to the database so Supabase never pauses it
  let beating = false;
  async function beat() {
    const today = new Date().toDateString();
    if (!cloud() || beating || ls.get('beat', '') === today) return;
    beating = true;
    try {
      const r = await fetch(base() + '/rest/v1/rpc/keep_awake', { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: '{}' });
      if (r.ok) ls.set('beat', today);
    } catch (e) {}
    setTimeout(() => { beating = false; }, 60000);
  }

  // ---- photos
  const blobs = {}, urls = {};
  const box = () => (window.caches ? caches.open('wall-photos') : Promise.reject(new Error('no cache')));
  const at = (k) => location.origin + '/__photo/' + k;
  async function keepBlob(k, b) { blobs[k] = b; try { await (await box()).put(at(k), new Response(b, { headers: { 'Content-Type': 'image/jpeg' } })); } catch (e) {} }
  async function readBlob(k) {
    if (blobs[k]) return blobs[k];
    try { const r = await (await box()).match(at(k)); if (r) return r.blob(); } catch (e) {}
    return null;
  }
  async function upload(k, h) {
    const b = await readBlob(k);
    if (!b) return;
    const r = await fetch(base() + '/storage/v1/object/photos/' + session.uid + '/' + k + '.jpg', { method: 'POST', headers: Object.assign({ 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, h), body: b });
    if (!r.ok) throw new Error('photo ' + r.status);
    ls.set('up.' + k, 1);
  }
  async function photoUrl(k) {
    if (urls[k]) return urls[k];
    let b = await readBlob(k);
    if (!b && cloud() && session) {
      const r = await fetch(base() + '/storage/v1/object/authenticated/photos/' + session.uid + '/' + k + '.jpg', { headers: await auth() });
      if (!r.ok) throw new Error('photo ' + r.status);
      b = await r.blob(); await keepBlob(k, b); delete blobs[k];
    }
    if (!b) throw new Error('no photo');
    return (urls[k] = URL.createObjectURL(b));
  }
  // The date a camera wrote into a JPEG.
  async function taken(file) {
    try {
      const v = new DataView(await file.slice(0, 131072).arrayBuffer());
      if (v.getUint16(0) !== 0xffd8) return null;
      let p = 2;
      while (p < v.byteLength - 4) {
        const m = v.getUint16(p), n = v.getUint16(p + 2);
        if (m === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
          let s = '';
          for (let i = p + 4; i < Math.min(p + 2 + n, v.byteLength); i++) s += String.fromCharCode(v.getUint8(i));
          const d = s.match(/((?:19|20)\d\d):(\d\d):(\d\d) \d\d:\d\d:\d\d/g);
          if (!d) return null;
          return d[d.length - 1].slice(0, 10).replace(/:/g, '-');
        }
        if ((m & 0xff00) !== 0xff00) return null;
        p += 2 + n;
      }
    } catch (e) {}
    return null;
  }
  async function addPhoto(file, data) {
    const src = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That photo could not be read')); i.src = src; });
      const f = Math.min(1, 2750 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
      const k = id();
      await keepBlob(k, b);
      put('photo', Object.assign({ w: c.width, h: c.height, taken: await taken(file) }, data), k);
      return k;
    } finally { URL.revokeObjectURL(src); }
  }

  // ---- a recording goes out, things to add come back
  async function voice(form) {
    if (!cloud() || !session) throw new Error('Speaking needs Supabase connected');
    const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
    let r;
    try { r = await fetch(base() + '/functions/v1/voice', { method: 'POST', headers: await auth(), body: form, signal: c.signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'That took too long. Try again' : 'Can\u2019t reach it. Check the internet, or that voice is set up'); }
    finally { clearTimeout(t); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 404 ? 'Voice isn\u2019t set up in Supabase yet' : j.error || 'That didn\u2019t work. Try again');
    return j;
  }

  window.Store = {
    ls, put, remove, restore, get, all, sync, signIn, signOut, photoUrl, addPhoto, voice, id,
    onChange: (f) => listeners.push(f),
    cloud, signedIn: () => !!session,
    status: () => ({ cloud: cloud(), signedIn: !!session, failing, lastOk, waiting: outbox.length, beat: ls.get('beat', '') })
  };
  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) { sync(); beat(); } }, 10000);
  setTimeout(beat, 3000);
})();
