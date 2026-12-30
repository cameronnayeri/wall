// Press Speak, say what you want added, and it goes on the lists.
// The recording goes to the "voice" function in Supabase and comes back as things to add.
(function () {
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const KIND = { todo: 'To do', shop: 'Shopping', event: 'Calendar', reminder: 'Reminder', note: 'Note', done: 'Checked off', swap: 'Swapped' };
  let H, box = null, rec = null, stream = null, ctx = null, timer = 0, closing = 0, run = 0, undo = [];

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
    show('Listening', '<i class="level"></i><p class="g">\u201cAdd dishes to tomorrow, and a dentist appointment Monday at 3:30\u201d</p>', [['stop', 'Done'], ['close', 'Cancel']]);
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
    const t = H.today(), cal = [], list = [];
    for (let i = 0; i < 15; i++) { const k = H.add(t, i); cal.push(k + ' ' + DAY[H.date(k).getDay()] + (i === 0 ? ' (today)' : i === 1 ? ' (tomorrow)' : '')); }
    H.open().slice(0, 60).forEach((i) => list.push({ id: i.id, text: i.text }));
    const f = new FormData();
    f.append('audio', blob, 'clip.' + (/webm/.test(blob.type) ? 'webm' : /ogg/.test(blob.type) ? 'ogg' : 'mp4'));
    f.append('info', JSON.stringify({ calendar: cal.join('\n') + '\nLater dates follow on from these.', now: H.now(), open: list }));
    let j;
    try { j = await Store.voice(f); } catch (e) { if (me === run) fail(e.message); return; }
    if (me !== run) return;
    const did = (Array.isArray(j.actions) ? j.actions : []).slice(0, 20).map((a) => apply(a, list)).filter(Boolean);
    const said = j.said ? '<p class="g">\u201c' + H.esc(j.said.slice(0, 200)) + '\u201d</p>' : '';
    if (!did.length) { show(j.said ? 'Nothing to add' : 'Didn\u2019t hear anything', said, [['again', 'Try again'], ['close', 'Close']]); closing = setTimeout(close, 15000); return; }
    show('Done', '<div class="did">' + did.slice(0, 8).map((d) => '<span class="g">' + d[0] + '</span><span>' + H.esc(d[1]) + (d[2] ? '<br><span class="g">' + H.esc(d[2]) + '</span>' : '') + '</span>').join('') + '</div>' + (did.length > 8 ? '<p class="g">and ' + (did.length - 8) + ' more</p>' : ''), [['close', 'OK'], ['undo', 'Undo'], ['again', 'Say more']]);
    closing = setTimeout(close, 12000);
  }

  // Never trust what comes back: check every field before it goes on a list.
  function apply(a, list) {
    if (!a || !KIND[a.do]) return null;
    const t = H.today(), text = String(a.text || '').trim().slice(0, 120);
    const real = (k) => /^\d{4}-\d\d-\d\d$/.test(k || '') && H.key(H.date(k)) === k && k >= t, day = real(a.date) ? a.date : '', time = /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time || '') ? a.time : '';
    if (a.do === 'swap') { H.swap(); undo.push(H.swap); return [KIND.swap, 'x and o', '']; }
    if (a.do === 'done') { const i = list.find((x) => x.id === a.id); if (!i || i.used) return null; i.used = true; H.tick(i.id); undo.push(() => H.tick(i.id)); return [KIND.done, i.text, '']; }
    if (!text) return null;
    const d = { text, made: Date.now() };
    let when = '';
    if (a.do === 'todo') { d.date = day || null; when = day ? H.near(day) : 'Some time'; }
    if (a.do === 'event') { if (!day) return null; d.date = day; d.time = time; when = H.near(day) + (time ? ', ' + H.time(time) + (time < '12' ? ' am' : ' pm') : ''); }
    if (a.do === 'reminder') { d.next = day || t; d.every = H.every(a.every) ? a.every : 'once'; when = H.near(d.next) + (d.every === 'once' ? '' : ', ' + H.every(d.every).toLowerCase()); }
    if (a.do === 'note') d.at = Date.now();
    const id = Store.put(a.do, d); undo.push(() => Store.remove(id));
    return [KIND[a.do], text, when];
  }
  window.Voice = { open, close, busy: () => !!box };
})();
