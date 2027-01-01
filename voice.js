// Press Speak, say what you want added, and it goes on the lists.
// The recording goes to the "voice" function in Supabase and comes back as things to add.
(function () {
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const KIND = { todo: 'To do', shop: 'Shopping', event: 'Event', reminder: 'Reminder', note: 'Note' };
  let seen = null, asked = '', H, box = null, rec = null, stream = null, ctx = null, timer = 0, closing = 0, run = 0, undo = [];

  const show = (title, body, buttons) => {
    box.innerHTML = '<div><h1>' + title + '</h1>' + (body || '') + '</div><div class="acts">' + buttons.map((b) => '<button data-v="' + b[0] + '">' + b[1] + '</button>').join('') + '</div>';
  };
  function open(helpers) {
    H = helpers;
    if (box) return;
    box = document.createElement('div'); box.id = 'ear'; box.className = H.phone ? 'on-phone' : ''; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite');
    box.addEventListener('click', (e) => {
      e.stopPropagation(); H.touch();
      const b = e.target.closest('[data-v]');
      if (!b) return;
      if (b.dataset.v === 'stop') stop(true);
      if (b.dataset.v === 'close') close();
      if (b.dataset.v === 'again') listen();
      if (b.dataset.v === 'ask') ask();
      if (b.dataset.v === 'undo') { undo.slice().reverse().forEach((f) => f()); close(); }
    });
    H.into.insertBefore(box, H.before || null);
    listen();
  }
  function quiet() {
    clearInterval(timer); timer = 0;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) ctx.close().catch(() => {});
    stream = ctx = null;
  }
  function close() { run++; clearTimeout(closing); if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } rec = null; quiet(); if (box) box.remove(); box = null; }
  function fail(t) { quiet(); show(H.esc(t), '', [['again', 'Try again'], ['close', 'Close']]); closing = setTimeout(close, 20000); }

  async function listen() {
    const me = ++run; clearTimeout(closing); undo = [];
    show('One moment', '', [['close', 'Cancel']]);
    // The sound meter has to be made during the tap, or iOS keeps it silent.
    const AC = window.AudioContext || window.webkitAudioContext;
    try { ctx = AC ? new AC() : null; if (ctx) ctx.resume(); } catch (e) { ctx = null; }
    if (!navigator.mediaDevices || !window.MediaRecorder) return fail('This device can\u2019t record sound');
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { if (me === run) fail(e.name === 'NotAllowedError' ? 'The microphone is turned off for this app' : 'No microphone found'); return; }
    if (me !== run) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    const parts = [];
    try { rec = new MediaRecorder(s, { audioBitsPerSecond: 48000 }); } catch (e) { rec = new MediaRecorder(s); }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    let meter = null, buf = null, heard = false, sure = false, last = Date.now(), floor = 1;
    const began = Date.now();
    if (ctx) try { meter = ctx.createAnalyser(); meter.fftSize = 1024; buf = new Uint8Array(1024); ctx.createMediaStreamSource(s).connect(meter); } catch (e) { meter = null; }
    rec.onstop = () => { const type = rec.mimeType || 'audio/mp4'; rec = null; quiet(); if (me === run) { if (sure && !heard) fail('Didn\u2019t hear anything'); else send(new Blob(parts, { type }), me); } };
    rec.start();
    show('Listening', '<i class="level"></i><p class="g">Try \u201cAdd dishes to tomorrow\u201d, \u201cMove the dentist to Friday at 3\u201d, \u201cDelete oat milk\u201d \u201cWhat\u2019s on Monday?\u201d or \u201cTell Claude to make the clock bigger\u201d</p>', [['stop', 'Done'], ['close', 'Cancel']]);
    timer = setInterval(() => {
      const t = Date.now();
      if (meter) {
        meter.getByteTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        const v = Math.sqrt(sum / buf.length);
        // A meter that never moves is broken, not quiet, so it only counts once it has moved.
        if (v > 0) sure = true;
        floor = Math.min(floor * 1.004, Math.max(v, 0.002));
        if (v > Math.max(0.014, floor * 3)) { heard = true; last = t; }
        const l = box && box.querySelector('.level'); if (l) l.style.transform = 'scaleX(' + Math.min(1, 0.01 + v * 5) + ')';
      }
      // Stops by itself after two quiet seconds, or eight if nothing was said.
      if (t - began > 30000 || (sure && heard && t - last > 2000) || (sure && !heard && t - began > 8000)) stop();
    }, 60);
  }
  function stop() { clearInterval(timer); if (rec && rec.state !== 'inactive') { rec.stop(); show('Working it out', '', [['close', 'Cancel']]); } }

  async function send(blob, me) {
    const t = H.today(), cal = [], list = H.list().slice(0, 250);
    for (let i = -7; i < 28; i++) { const k = H.add(t, i); cal.push(k + ' ' + DAY[H.date(k).getDay()] + (i === 0 ? ' (today)' : i === 1 ? ' (tomorrow)' : '')); }
    const f = new FormData();
    f.append('audio', blob, 'clip.' + (/webm/.test(blob.type) ? 'webm' : /ogg/.test(blob.type) ? 'ogg' : 'mp4'));
    f.append('info', JSON.stringify({ calendar: cal.join('\n') + '\nLater dates follow on from these.', now: H.now(), open: list }));
    seen = null; asked = '';
    let j;
    try { j = await Store.voice(f); } catch (e) { if (me === run) fail(e.message); return; }
    if (me !== run) return;
    const did = (Array.isArray(j.actions) ? j.actions : []).slice(0, 20).map((a) => apply(a, list)).filter(Boolean);
    // A request to Claude waits for a tap, since it starts real work and may have been misheard.
    if (asked && !did.length) {
      show('Ask Claude?', '<p class="want">' + H.esc(asked) + '</p><p class="g">You approve it on your phone before it goes live</p>', [['ask', 'Send'], ['again', 'Say it again'], ['close', 'Cancel']]); closing = setTimeout(close, 60000); return;
    }
    // A question opens the right page instead of a list of changes.
    if (seen && !did.length) { const s = seen; close(); H.go(s[0], s[1]); return; }
    const said = j.said ? '<p class="g">\u201c' + H.esc(j.said.slice(0, 200)) + '\u201d</p>' : '';
    if (!did.length) { show(j.said ? 'Didn\u2019t find anything to do' : 'Didn\u2019t hear anything', said, [['again', 'Try again'], ['close', 'Close']]); closing = setTimeout(close, 15000); return; }
    show('Done', '<div class="did">' + did.slice(0, 8).map((d) => '<span class="g">' + d[0] + '</span><span>' + H.esc(d[1]) + (d[2] ? '<br><span class="g">' + H.esc(d[2]) + '</span>' : '') + '</span>').join('') + '</div>' + (did.length > 8 ? '<p class="g">and ' + (did.length - 8) + ' more</p>' : ''), [['close', 'OK'], ['undo', 'Undo'], ['again', 'Say more']]);
    closing = setTimeout(close, 12000);
  }

  async function ask() {
    const me = ++run, text = asked; clearTimeout(closing); show('Sending', '<p class="want">' + H.esc(text) + '</p>', [['close', 'Close']]);
    try { await H.ask(text); } catch (e) { if (me === run) fail(e.message); return; }
    if (me !== run) return;
    show('Sent to Claude', '<p class="want">' + H.esc(text) + '</p><p class="g">It takes a few minutes. Then it waits for your OK on your phone, under Claude</p>', [['close', 'OK']]); closing = setTimeout(close, 12000);
  }

  // Never trust what comes back: check every field before it goes on a list.
  function apply(a, list) {
    if (!a) return null;
    // The first version of the function named the kind in "do".
    const act = KIND[a.do] ? 'add' : a.do, kind = KIND[a.do] ? a.do : a.kind;
    const t = H.today(), text = String(a.text || '').trim().slice(0, 120), real = (k) => /^\d{4}-\d\d-\d\d$/.test(k || '') && H.key(H.date(k)) === k;
    const day = real(a.date) ? a.date : '', clock = /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time || '') ? a.time : '';
    const when = (k, d) => k === 'todo' ? (d.date ? H.near(d.date) : 'No day set') : k === 'event' ? H.near(d.date) + (d.time ? ', ' + H.time(d.time) + (d.time < '12' ? ' am' : ' pm') : '') : k === 'reminder' ? (d.next ? H.near(d.next) : '') + (d.every && d.every !== 'once' ? ', ' + H.every(d.every).toLowerCase() : '') : '';
    if (act === 'claude') { asked = String(a.text || '').trim().slice(0, 1000); return null; }
    if (act === 'swap') { H.swap(); undo.push(H.swap); return ['Swapped', 'x and o', '']; }
    if (act === 'show') { seen = [KIND[kind] ? kind : 'event', day]; return null; }
    if (act === 'add') {
      if (!text || !KIND[kind] || (day && day < t)) return null;
      const d = { text, made: Date.now() };
      if (kind === 'todo') d.date = day || null;
      if (kind === 'event') { if (!day) return null; d.date = day; d.time = clock; }
      if (kind === 'reminder') { d.next = day || t; d.every = H.every(a.every) ? a.every : 'once'; }
      if (kind === 'note') d.at = Date.now();
      const id = Store.put(kind, d); H.fresh(id); undo.push(() => Store.remove(id));
      return ['Added ' + KIND[kind].toLowerCase(), text, when(kind, d)];
    }
    // Everything else is about something already there.
    const at = list.find((x) => x.id === a.id), i = at && Store.get(a.id);
    if (!i) return null;
    const was = JSON.parse(JSON.stringify(i));
    if (act === 'done' || act === 'undone') {
      const on = i.kind === 'reminder' ? i.data.last === t : !!i.data.done;
      if (['todo', 'shop', 'reminder'].indexOf(i.kind) < 0 || on === (act === 'done')) return null;
      H.tick(i.id); undo.push(() => H.tick(i.id));
      return [act === 'done' ? 'Checked off' : 'Not done', i.data.text, ''];
    }
    if (act === 'delete') { Store.remove(i.id); undo.push(() => Store.restore(was)); return ['Deleted', i.data.text, when(i.kind, i.data)]; }
    if (act === 'change') {
      const d = {};
      if (text && text !== i.data.text) d.text = text;
      if (i.kind === 'todo') { if (day && day >= t) d.date = day; else if (a.date === 'none') d.date = null; }
      if (i.kind === 'event') { if (day && day >= t) d.date = day; if (clock) d.time = clock; else if (a.time === 'none') d.time = ''; }
      if (i.kind === 'reminder') { if (day && day >= t) d.next = day; if (H.every(a.every)) d.every = a.every; }
      if (!Object.keys(d).some((k) => d[k] !== i.data[k])) return null;
      Store.put(i.kind, d, i.id); undo.push(() => Store.restore(was));
      const now = Store.get(i.id).data;
      return ['Changed ' + KIND[i.kind].toLowerCase(), now.text, when(i.kind, now)];
    }
    return null;
  }
  window.Voice = { open, close, busy: () => !!box };
})();
