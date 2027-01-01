(function () {
  const root = document.getElementById('app'), ls = Store.ls, Q = new URLSearchParams(location.search);
  const isPhone = Q.has('phone') || (!Q.has('wall') && !(window.WALL || {}).wall && Math.min(innerWidth, innerHeight) < 600);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- dates
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const p2 = (n) => String(n).padStart(2, '0');
  const key = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const date = (k) => { const a = k.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
  const add = (k, n) => { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
  const months = (k, n) => { const d = date(k), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return key(d); };
  const dayNo = (k) => { const a = k.split('-').map(Number); return Math.round(Date.UTC(a[0], a[1] - 1, a[2]) / 864e5); };
  // The day turns over at 4 in the morning, so late nights still count as today.
  const today = () => key(new Date(Date.now() - 4 * 3600000));
  const clock = (d) => ((d || new Date()).getHours() % 12 || 12) + ':' + p2((d || new Date()).getMinutes());
  const time = (t) => { if (!t) return ''; const a = t.split(':').map(Number); return (a[0] % 12 || 12) + ':' + p2(a[1]); };
  const near = (k) => { const n = dayNo(k) - dayNo(today()); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 1 && n < 7 ? DAY[date(k).getDay()] : DAY[date(k).getDay()].slice(0, 3) + ' ' + date(k).getDate() + ' ' + MON[date(k).getMonth()].slice(0, 3); };

  // ---- x and o: they take turns day by day. Swapping flips today and every day after it.
  function mark(k) {
    const s = Store.get('swap'), on = (s && s.data.on) || [];
    return (dayNo(k) + on.filter((d) => d <= k).length) % 2 ? 'x' : 'o';
  }
  function swap() {
    const s = Store.get('swap'), on = ((s && s.data.on) || []).slice(), t = today(), i = on.indexOf(t);
    if (i < 0) on.push(t); else on.splice(i, 1);
    Store.put('swap', { on }, 'swap');
  }
  const xo = (k) => '<span class="xo" aria-label="' + mark(k) + ' day">' + mark(k) + '</span>';

  // ---- settings
  const DEF = { look: 'sky', off: {}, every: 10, morning: 7.5, day: 11, evening: 18, night: 3 };
  const conf = () => {
    const d = Object.assign({}, (Store.get('settings') || { data: {} }).data);
    // Times saved before the hours changed (no more black, dim from 3 to 7:30) no longer count.
    if (d.v !== 2) { delete d.morning; delete d.night; }
    // Only pictures by default. Notes and counts can be switched back on in Settings.
    d.off = Object.assign({ note: true, count: true }, d.off);
    return Object.assign({}, DEF, d);
  };
  // What the background is made of.
  const LOOKS = { sky: 'Picture', plain: 'Sky', black: 'Black' };
  const SHOW = [['arena', 'Are.na'], ['booth', 'Photo booth'], ['memory', 'Memories'], ['note', 'Notes'], ['count', 'Counts']];
  const hour = (h) => (Math.floor(h) % 12 || 12) + ':' + p2(Math.round((h % 1) * 60)) + (h < 12 ? ' am' : ' pm');
  function part() {
    const c = conf(), d = new Date(), h = d.getHours() + d.getMinutes() / 60, span = (a) => (h - a + 24) % 24;
    // Whichever start was most recent is the one we are in.
    return ['morning', 'day', 'evening', 'night'].map((n) => [n, span(c[n])]).sort((a, b) => a[1] - b[1])[0][0];
  }

  // ---- to-dos and reminders
  const EVERY = [['once', 'Once'], ['day', 'Every day'], ['week', 'Every week'], ['2weeks', 'Every 2 weeks'], ['month', 'Every month'], ['3months', 'Every 3 months'], ['year', 'Every year']];
  const step = (k, e) => e === 'day' ? add(k, 1) : e === 'week' ? add(k, 7) : e === '2weeks' ? add(k, 14) : e === 'month' ? months(k, 1) : e === '3months' ? months(k, 3) : e === 'year' ? months(k, 12) : null;
  function todays() {
    const t = today(), out = [];
    Store.all('todo').forEach((i) => { if (i.data.done ? i.data.done === t : i.data.date && i.data.date <= t) out.push({ id: i.id, text: i.data.text, on: !!i.data.done, at: i.data.made || 0, kind: 'todo' }); });
    Store.all('reminder').forEach((i) => { if (i.data.last === t || (i.data.next && i.data.next <= t)) out.push({ id: i.id, text: i.data.text, on: i.data.last === t, at: 0, kind: 'reminder' }); });
    return out.sort((a, b) => a.on - b.on || a.at - b.at || a.text.localeCompare(b.text));
  }
  function tick(id) {
    const i = Store.get(id), t = today();
    if (!i) return;
    const log = 'log-' + id + '-' + t;
    if (i.kind === 'shop') return void Store.put('shop', { done: i.data.done ? null : t }, id);
    if (i.kind === 'todo') Store.put('todo', { done: i.data.done ? null : t }, id);
    if (i.kind === 'reminder') {
      if (i.data.last === t) Store.put('reminder', { last: i.data.before || null, next: i.data.due }, id);
      else { let n = i.data.next; do { n = step(n, i.data.every); } while (n && n <= t); Store.put('reminder', { last: t, before: i.data.last || null, due: i.data.next, next: n }, id); }
    }
    const now = Store.get(id).data;
    if (now.done || now.last === t) Store.put('log', { text: i.data.text, date: t }, log); else Store.remove(log);
  }
  // Yesterday's finished things clear themselves.
  function tidy() {
    const t = today();
    Store.all('todo').concat(Store.all('shop')).forEach((i) => { if (i.data.done && i.data.done < t) Store.remove(i.id); });
    Store.all('reminder').forEach((i) => { if (!i.data.next && i.data.last && i.data.last < t) Store.remove(i.id); });
    Store.all('note').forEach((i) => { if (Date.now() - i.data.at > 3 * 864e5) Store.remove(i.id); });
    Store.all('event').forEach((i) => { if (i.data.date < add(t, -400)) Store.remove(i.id); });
  }
  const events = (from, to) => Store.all('event').filter((i) => i.data.date >= from && i.data.date <= to).sort((a, b) => (a.data.date + (a.data.time || '')).localeCompare(b.data.date + (b.data.time || '')));
  // Does a reminder fall on this day?
  function falls(r, k) {
    let n = r.data.next;
    for (let i = 0; n && n < k && i < 800; i++) n = step(n, r.data.every);
    return n === k;
  }
  const often = (r) => (r.data.every && r.data.every !== 'once' ? EVERY.find((e) => e[0] === r.data.every)[1] : '');
  // Everything of one kind on one day.
  function things(kind, k) {
    const t = today();
    if (kind === 'event') return events(k, k).map((e) => ({ id: e.id, text: e.data.text, when: time(e.data.time) || 'All day', dim: k < t || (k === t && e.data.time && e.data.time < clock24()) }));
    if (k === t) return todays().filter((i) => i.kind === kind).map((i) => ({ id: i.id, text: i.text, on: i.on, tick: true, when: kind === 'reminder' && Store.get(i.id) ? often(Store.get(i.id)) : '' }));
    if (k < t) return Store.all('log').filter((l) => l.data.date === k).filter((l) => { const of = Store.get(l.id.slice(4, -11)); return ((of && of.kind) || 'todo') === kind; }).map((l) => ({ text: l.data.text, on: true, past: true }));
    if (kind === 'reminder') return Store.all('reminder').filter((r) => falls(r, k)).map((r) => ({ id: r.id, text: r.data.text, when: often(r) }));
    return Store.all('todo').filter((i) => i.data.date === k && !i.data.done).sort((a, b) => (a.data.made || 0) - (b.data.made || 0)).map((i) => ({ id: i.id, text: i.data.text, tick: true }));
  }
  function on(k) {
    const list = events(k, k).map((e) => ({ id: e.id, text: e.data.text, time: time(e.data.time) }));
    Store.all('reminder').forEach((r) => { if (r.data.next === k && r.data.every !== 'day') list.push({ text: r.data.text, time: '' }); });
    Store.all('todo').forEach((r) => { if (r.data.date === k && !r.data.done && k > today()) list.push({ text: r.data.text, time: '' }); });
    return list;
  }
  function due() {
    const n = clock24(), ev = events(today(), today()).find((e) => !e.data.time || e.data.time >= n);
    if (ev) return ev.data.text + (ev.data.time ? ', ' + time(ev.data.time) : ' today');
    const left = todays().filter((t) => !t.on);
    return left.length ? left[0].text + (left.length > 1 ? ', and ' + (left.length - 1) + ' more' : '') : '';
  }
  const clock24 = () => p2(new Date().getHours()) + ':' + p2(new Date().getMinutes());

  // ---- counts, made from whatever gets checked off
  function counts() {
    const y = today().slice(0, 4), by = {};
    Store.all('log').forEach((l) => { const k = l.data.text.trim().toLowerCase(); (by[k] = by[k] || { text: l.data.text, days: {}, n: 0 }).days[l.data.date] = 1; if (l.data.date.slice(0, 4) === y) by[k].n++; });
    const out = [];
    Object.keys(by).forEach((k) => {
      const b = by[k]; let s = 0, d = b.days[today()] ? today() : add(today(), -1);
      while (b.days[d]) { s++; d = add(d, -1); }
      if (b.n > 1) out.push({ n: b.n, text: b.text, tail: 'times this year' });
      if (s > 2) out.push({ n: s, text: b.text, tail: 'days in a row' });
    });
    return out.sort((a, b) => b.n - a.n);
  }

  // ---- shared bits of page
  const btn = (act, label, cls, extra) => '<button data-act="' + act + '"' + (cls ? ' class="' + cls + '"' : '') + (extra || '') + '>' + label + '</button>';
  const go = (page, label, cls) => btn('go', label, cls, ' data-to="' + page + '"');
  // One line of a list: the circle checks it off, the words open it.
  const fresh = {};
  const item = (i, edit) => '<div class="it' + (Date.now() - (fresh[i.id] || 0) < 1500 ? ' fresh' : '') + (i.on ? ' done' : '') + (i.dim ? ' g' : '') + '">' + (i.tick || i.past ? '<button class="c" ' + (i.past ? 'disabled' : 'data-act="tick" data-id="' + esc(i.id) + '"') + ' aria-pressed="' + !!i.on + '" aria-label="Check off ' + esc(i.text) + '"><i></i></button>' : '') +
    (i.id ? btn('edit', '<span>' + esc(i.text) + '</span><em>' + esc(i.when || '') + '</em>', 'w', ' data-id="' + esc(i.id) + '"') + (edit ? btn('edit', 'Edit', 'e', ' data-id="' + esc(i.id) + '" aria-hidden="true" tabindex="-1"') : '') : '<span class="w"><span>' + esc(i.text) + '</span></span>') + '</div>';
  const NAME = { todo: 'To do', reminder: 'Reminders', event: 'Events', shop: 'Shopping' }, ONE = { todo: 'to do', reminder: 'reminder', event: 'event', shop: 'shopping', note: 'note' }, PAGE = { todo: 'todo', reminder: 'reminders', event: 'events', shop: 'shopping', note: 'home' };
  const NONE = { todo: 'Nothing to do', reminder: 'No reminders', event: 'No events' };
  // What is coming up on Home: today first, then the next seven days.
  function coming(kind) {
    const out = [], seen = {}, t = today();
    for (let n = 0; n <= 7; n++) {
      const k = add(t, n), day = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === 7 ? 'Next ' + DAY[date(k).getDay()].slice(0, 3) : DAY[date(k).getDay()];
      things(kind, k).forEach((i) => {
        if (i.dim) return;
        if (i.id && kind === 'reminder') { if (seen[i.id]) return; seen[i.id] = 1; }
        const tm = kind === 'event' && i.when !== 'All day' ? i.when : '';
        out.push(Object.assign(i, { when: tm ? (n ? day.slice(0, n === 7 ? 8 : 3) + ' ' : 'Today ') + tm : day, tick: i.tick && n === 0 }));
      });
    }
    return out;
  }
  const longDay = (k) => DAY[date(k).getDay()] + ', ' + MON[date(k).getMonth()] + ' ' + date(k).getDate();
  // Days are shown as a week or a month. Each section remembers which.
  const wide = (kind) => ls.get('view.' + kind, kind === 'event' ? 'month' : 'week') === 'month';
  const viewBtn = (kind) => btn('view', wide(kind) ? 'Week' : 'Calendar', '', ' data-k="' + kind + '"');
  function days(kind, k, m) {
    const n = near(k), first = add(k, -((date(k).getDay() + 6) % 7)), mon = (m || k).slice(0, 7) + '-01', y = mon.slice(0, 4);
    const bar = '<div class="flip">' + btn('flip', '&lsaquo;', '', ' data-n="-1" aria-label="Day before"') + '<h2>' + (n === 'Today' || n === 'Tomorrow' ? n + (isPhone ? '' : ', ' + longDay(k)) : longDay(k)) + ' ' + xo(k) + '</h2>' + (k === today() ? '' : btn('pick', 'Today', 'g now', ' data-day="' + today() + '"')) + btn('flip', '&rsaquo;', '', ' data-n="1" aria-label="Day after"') + '</div>';
    if (wide(kind)) return '<div class="flip mon"><h2>' + MON[date(mon).getMonth()] + (y === today().slice(0, 4) ? '' : ' ' + y) + '</h2>' + btn('month', '&lsaquo;', '', ' data-n="-1" aria-label="Month before"') + btn('month', '&rsaquo;', '', ' data-n="1" aria-label="Month after"') + '</div>' + monthGrid(mon, k, kind) + bar;
    let h = bar + '<div class="days">';
    for (let i = 0; i < 7; i++) { const d = add(first, i); h += btn('pick', '<span class="s">' + DAY[date(d).getDay()].slice(0, 3) + '</span><b>' + date(d).getDate() + '</b><u' + (things(kind, d).some((x) => !x.on) ? ' class="has"' : '') + '></u>', (d === k ? 'sel ' : '') + (d === today() ? 'now' : ''), ' data-day="' + d + '" aria-label="' + longDay(d) + '"'); }
    return h + '</div>';
  }

  const shop = () => Store.all('shop').map((i) => ({ id: i.id, text: i.data.text, on: !!i.data.done, at: i.data.made || 0 })).sort((a, b) => a.on - b.on || a.at - b.at);
  // The degree sign is small and hangs outside, so numbers line up by their digits.
  const deg = (v) => String(v).replace('°', '') + '<i class="dg">°</i>';
  const temp = () => { const w = Feeds.now(); return w ? w.temp : ''; };
  const offline = () => { const s = Store.status(); return s.cloud && s.signedIn && s.failing && Date.now() - s.lastOk > 90000; };
  const GEAR = '<svg viewBox="0 0 24 24" aria-label="Settings"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/></svg>';
  // ---- hearts. A hearted picture is saved with its details, so it stays after the wall has moved on.
  const loved = (id) => { const k = Store.get('pic-' + id); return !!(k && k.data.keep); };
  let beat = 0;
  const heart = (id, cls) => btn('heart', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2C5.2 15.4 3 12.2 3 8.9 3 6.2 5 4.3 7.5 4.3c1.9 0 3.5 1 4.5 2.8 1-1.8 2.6-2.8 4.5-2.8C19 4.3 21 6.2 21 8.9c0 3.3-2.2 6.5-9 11.3z"/></svg><span>..</span>', 'love ' + (cls || '') + (loved(id) ? ' on' : '') + (Date.now() - beat < 600 ? ' just' : ''), ' data-id="' + esc(id) + '" aria-pressed="' + loved(id) + '" aria-label="Heart this picture"');
  const skip = (cls) => btn('skip', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>', 'skip ' + (cls || ''), ' aria-label="Next picture"');
  const hearts = () => Store.all('pic').filter((k) => k.data.keep && k.data.pic && (!k.data.pic.photo || Store.get(k.data.pic.photo))).sort((a, b) => (b.data.at || b.edited_at) - (a.data.at || a.edited_at)).map((k) => k.data.pic);
  const tile = (p) => btn('go', '<div><img alt="" ' + (p.photo ? 'data-photo="' + p.photo + '"' : 'src="' + esc(p.small || p.src) + '"') + '></div><span class="s">' + esc(p.channel || p.from) + '</span>', '', ' data-to="picture?id=' + encodeURIComponent(p.id) + '"');
  // The hearts on Home and under the big picture follow whatever is up.
  function showHeart() {
    const id = shown && shown.id, a = main.querySelector('.home .love'), b = root.querySelector('#big .love');
    [[a, 'mic'], [b, '']].forEach((x) => { if (x[0]) x[0].outerHTML = id ? heart(id, x[1]) : '<button class="love ' + x[1] + '" hidden></button>'; });
  }
  const mic = () => Store.cloud() ? btn('speak', '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>', 'mic', ' aria-label="Speak"') : '';
  // Marks a day with a big storm on the way. Neighboring days join into one line.
  const storm = (k) => { const w = Feeds.now(), d = k >= today() && w && w.days.find((x) => x.date === k); return d && d.storm ? 'storm ' + d.storm + ' ' : ''; };
  const stormy = (k) => { const s = storm(k); return s ? ' aria-label="' + date(k).getDate() + ', heavy ' + (s.indexOf('snow') > 0 ? 'snow' : 'rain') + ' expected"' : ''; };
  function monthGrid(first, sel, kind) {
    const d = date(first), lead = (d.getDay() + 6) % 7, m = first.slice(0, 7), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), n = Math.ceil((lead + days) / 7) * 7;
    let h = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => '<span class="g s">' + x + '</span>').join('');
    for (let i = 0; i < n; i++) {
      const k = add(first, i - lead);
      h += '<button data-act="day" data-day="' + k + '"' + stormy(k) + ' class="' + storm(k) + (k.slice(0, 7) !== m ? 'out ' : '') + (things(kind || 'event', k).some((x) => !x.on) ? 'has ' : '') + (k === today() ? 'now ' : '') + (k === sel ? 'sel' : '') + '"><b>' + date(k).getDate() + '</b>' + xo(k) + '<u></u></button>';
    }
    return '<div class="month">' + h + '</div>';
  }

  // Home's calendar: five weeks that move along with the days, last week on top.
  function weeksGrid() {
    const t = today(), from = add(t, -((date(t).getDay() + 6) % 7) - 7);
    let h = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => '<span class="g s">' + x + '</span>').join('');
    for (let i = 0; i < 35; i++) {
      const k = add(from, i), n = date(k).getDate();
      h += '<button data-act="day" data-day="' + k + '"' + stormy(k) + ' class="' + storm(k) + (k < t ? 'out ' : '') + (k >= t && things('event', k).length ? 'has ' : '') + (k === t ? 'now' : '') + '"><b>' + n + '</b>' + xo(k) + '<u></u></button>';
    }
    return '<div class="month">' + h + '</div>';
  }

  // ==================================================== the wall
  const W = { page: 'home', q: {}, saver: true, hist: [] };
  let main, saver, dim, touched = 0, woke = 0, slept = 0, shown = null, changing = false, full = 0;

  const up = (label, to) => btn('go', '<i>&lsaquo;</i> ' + label, 'up', ' data-to="' + to + '" data-back="1"');
  const head = (t, right, from) => '<div>' + (from === null ? '' : up(from ? from[0] : 'Home', from ? from[1] : 'home')) + '<div class="head"><h1>' + t + '</h1><div>' + (right || '') + '</div></div></div>';
  const page = (h) => '<div class="page">' + h + '</div>';
  const rows = (a) => '<div class="rows">' + a.map((r) => '<span>' + r[0] + '</span><span>' + r[1] + '</span>').join('') + '</div>';

  // A list that turns its pages, since the wall never scrolls.
  function pages(l, max, q, edit, which) {
    which = which || 'p';
    if (l.length <= max) return l.map((i) => item(i, edit)).join('');
    const n = Math.ceil(l.length / max), p = (Number(q[which]) || 0) % n;
    return l.slice(p * max, p * max + max).map((i) => item(i, edit)).join('') + btn('more', 'Page ' + (p + 1) + ' of ' + n + ', show more', 'g more', ' data-k="' + which + '"');
  }
  function section(kind, q) {
    const k = q.day || today(), l = things(kind, k), past = k < today() && kind !== 'event';
    // To-dos without a day, or every reminder, share the page with the day's own list.
    const rest = kind === 'todo' ? Store.all('todo').filter((i) => !i.data.done && !i.data.date).map((i) => ({ id: i.id, text: i.data.text, tick: true })) :
      kind === 'reminder' ? Store.all('reminder').filter((r) => r.data.next).sort((a, b) => a.data.next.localeCompare(b.data.next)).map((r) => ({ id: r.id, text: r.data.text, when: near(r.data.next) + (often(r) ? ', ' + often(r).toLowerCase() : '') })) : [];
    const mon = date((q.m || k).slice(0, 7) + '-01'), weeks = Math.ceil(((mon.getDay() + 6) % 7 + new Date(mon.getFullYear(), mon.getMonth() + 1, 0).getDate()) / 7), max = wide(kind) ? (weeks > 5 ? 3 : 4) : rest.length ? 5 : 9;
    const list = '<div class="list">' + (l.length ? pages(l, max, q, true) : '<p class="none">' + NONE[kind] + '</p>') + (past ? '' : btn('add', '+ Add ' + (kind === 'event' ? 'an event' : kind === 'reminder' ? 'a reminder' : 'something to do'), 'plus', ' data-k="' + kind + '" data-day="' + k + '"')) + '</div>';
    const more = rest.length && !wide(kind) ? '<div class="list"><h2 class="g">' + (kind === 'todo' ? 'No day set' : 'All reminders') + '</h2>' + pages(rest, 8 - Math.max(1, Math.min(5, l.length)), q, true, 'p2') + '</div>' : '';
    return page(head(NAME[kind], (kind === 'event' ? btn('swap', 'Swap x and o', 'g') : '') + viewBtn(kind)) + days(kind, k, q.m) + '<div class="fill">' + list + more + '</div>');
  }

  const PAGES = {
    todo: (q) => section('todo', q), reminders: (q) => section('reminder', q), events: (q) => section('event', q),
    home() {
      const t = today(), w = Feeds.now(), real = key(new Date());
      // Every list works the same way: a name, a plus, and rows you check off. An empty one keeps a single quiet line.
      const lists = ['todo', 'reminder', 'shop'].map((k) => ({ k, l: k === 'shop' ? shop() : coming(k) }));
      lists.forEach((x) => { x.l = x.l.map((i) => Object.assign({}, i, { tick: true })); x.n = x.l.length; });
      while (lists.reduce((s, x) => s + Math.max(1, x.n), 0) > 8) { const b = lists.slice().sort((x, y) => y.n - x.n)[0]; b.n--; }
      const top = (k, more) => '<div class="hd">' + go(PAGE[k], NAME[k] + ' <i>&rsaquo;</i>', 'ttl') + (more > 0 ? go(PAGE[k], more + ' more', 'g left') : '') + btn('add', '+', 'add', ' data-k="' + k + '" aria-label="Add ' + (k === 'shop' ? 'to shopping' : ONE[k]) + '"') + '</div>';
      const list = (x) => '<section>' + top(x.k, x.l.length - x.n) + (x.l.slice(0, x.n).map((i) => item(i)).join('') || '<p class="none">' + (x.k === 'shop' ? 'Nothing to buy' : 'Nothing this week') + '</p>') + '</section>';
      const ev = coming('event'), fit = 4;
      const row = (i) => { const e = Store.get(i.id), k = e.data.date, d = k === t ? 'Today' : k === add(t, 1) ? 'Tomorrow' : DAY[date(k).getDay()].slice(0, 3) + ' ' + date(k).getDate(); return btn('edit', '<em>' + d + '</em><span>' + esc(i.text) + '</span><em class="r">' + (time(e.data.time) || '') + '</em>', 'ev' + (ev.length < 3 ? ' wrap' + (ev.length === 1 ? ' l4' : ev.some((x) => x.text.length < 23) ? ' l3' : '') : ''), ' data-id="' + esc(i.id) + '"'); };
      const day = (l, k) => { const d = w && w.days.find((x) => x.date === k); return '<span><b>' + l + '</b>' + (d ? '<span class="hl">' + deg(d.hi) + '<span class="g">' + deg(d.lo) + '</span></span><span class="g">' + esc(d.wet || 'Dry') + '</span>' : '<span class="hl g">–</span>') + '</span>'; };
      return '<div class="home"><button class="pic" data-act="full" aria-label="See this picture whole"></button><button class="love mic" hidden></button>' + skip('mic') +
        '<div class="side"><div class="card time"><div><h1 class="clock" data-clock>' + clock() + '</h1><p class="date">' + DAY[date(t).getDay()] + ', ' + MON[date(t).getMonth()] + ' ' + date(t).getDate() + ' &nbsp;' + xo(t) + '</p>' + (offline() ? '<p class="off g">No internet. Lists still work.</p>' : '') + '</div>' + go('settings', GEAR, 'ic') + mic().replace('class="mic"', 'class="ic talk"') + '</div>' +
        '<button class="card sun" data-act="go" data-to="weather" aria-label="Weather"><span class="temp"><span class="clock">' + (w ? deg(w.temp) : '') + '</span><span class="g">' + (w ? esc(w.word) : 'No forecast') + '</span></span>' + day('Today', real) + day('Tomorrow', add(real, 1)) + '</button>' +
        '<div class="card">' + lists.map(list).join('') + '</div>' +
        '<div class="card"><section><div class="hd"><button class="ttl" data-act="go" data-to="events">Calendar <i>&rsaquo;</i></button></div>' + weeksGrid() + '</section><section>' + top('event', ev.length - fit) + (ev.slice(0, fit).map(row).join('') || '<p class="none">Nothing this week</p>') + '</section></div></div></div>';
    },
    shopping(q) {
      const l = shop().map((i) => Object.assign(i, { tick: true }));
      return page(head('Shopping') + '<div class="fill"><div class="list">' + (l.length ? pages(l, 12, q, true) : '<p class="none">Nothing to buy</p>') + btn('add', '+ Add something to buy', 'plus', ' data-k="shop"') + '</div></div>');
    },
    counts() {
      const c = counts().slice(0, 5);
      return page(head('Counts', '', ['Settings', 'settings']) + (c.length ? '<div class="counts">' + c.map((x) => '<span>' + x.n + '</span><span>' + esc(x.text) + '<br><span class="g">' + x.tail + '</span></span>').join('') + '</div>' : '<p class="in none">Check things off a few times and they add up here.</p>') + '<span></span>');
    },
    weather() {
      const w = Feeds.now();
      if (!w) return page(head('Weather') + '<p class="none">No forecast right now</p><span></span>');
      const hs = [0, 2, 4, 6, 8, 10, 12].map((i) => w.hours[i]).filter(Boolean);
      return page(head('Weather') + '<div><p class="big">' + deg(w.temp) + '</p><p style="margin-top:36px">' + esc(w.word) + ', feels like ' + w.feels + '<br><span class="g">' + esc(w.more || w.next || 'Nothing on the way') + '</span></p></div><div class="seven">' + hs.map((h, i) => '<span class="g">' + (i ? h.h % 12 || 12 : 'Now') + '</span>').join('') + hs.map((h) => '<span>' + h.temp + '°</span>').join('') + '</div><div class="three">' +
        w.days.filter((d) => d.date > today()).slice(0, 4).map((d) => '<span>' + DAY[date(d.date).getDay()] + '</span><span class="g">' + Feeds.words(d.code) + '</span><span>' + d.hi + '° ' + d.lo + '°</span>').join('') + '</div>');
    },
    pictures() {
      const l = ls.get('shown', []).filter((p) => { if (/^(own|met)-/.test(p.id)) return false; const x = Store.get('pic-' + p.id); return !(x && x.data.hide) && (!nightly() || (p.dark && !p.gif)); }).slice(0, 6);
      return page(head('Recent pictures', go('hearts', 'Hearts')) + '<div class="tiles">' + l.map(tile).join('') + (l.length ? '' : '<p class="none">' + (nightly() ? 'Only dark pictures at night, and none yet' : 'Nothing yet') + '</p>') + '</div>');
    },
    hearts(q) {
      const all = hearts(), l = nightly() ? all.filter((p) => p.dark && !p.gif) : all, n = Math.ceil(l.length / 6), at = n ? (Number(q.p) || 0) % n : 0, away = all.length - l.length;
      return page(head('Hearts', go('pictures', 'Recent pictures')) + '<div class="tiles">' + l.slice(at * 6, at * 6 + 6).map(tile).join('') + (all.length ? '' : '<p class="none">Tap the heart on a picture to keep it here</p>') + '</div><div class="acts">' + (n > 1 ? btn('more', 'Page ' + (at + 1) + ' of ' + n + ', show more', '', ' data-k="p"') : '') + (away ? '<span class="g">' + away + ' too bright for night, back in the morning</span>' : '') + '</div>');
    },
    picture(q) {
      const p = ls.get('shown', []).find((x) => x.id === q.id) || ((k) => k && k.data.pic)(Store.get('pic-' + q.id));
      if (!p) return PAGES.pictures();
      const info = [['Artist', p.artist], ['Title', p.title], ['Made', [p.made, p.medium].filter(Boolean).join(', ')], ['From', p.from + (p.channel ? ', ' + p.channel : '')]].filter((r) => r[1]).map((r) => [r[0], esc(String(r[1]).slice(0, 110))]);
      return page('<div class="shot"><img alt="" ' + (p.photo ? 'data-photo="' + p.photo + '"' : 'src="' + esc(p.src) + '"') + '></div>' + rows(info) + '<div class="in acts">' + heart(p.id) + (p.photo ? '' : btn('hide', 'Never show again', 'g', ' data-id="' + esc(p.id) + '"')) + btn('back', 'Back', 'g') + '</div>');
    },
    note(q) {
      const n = Store.get(q.id);
      if (!n) return PAGES.home();
      return page('<p class="note' + (n.data.text.length > 60 ? ' long' : '') + '">' + esc(n.data.text) + '</p><div class="acts">' + btn('remove', 'Take it down', '', ' data-id="' + n.id + '" data-to="home"') + btn('edit', 'Edit', '', ' data-id="' + n.id + '"') + go('home', 'Leave it up', 'g') + '</div>');
    },
    add(q) {
      const KIND = [['todo', 'To do'], ['reminder', 'Reminder'], ['event', 'Event'], ['shop', 'Shopping'], ['note', 'Note']], line = (l, a, v) => '<span class="g">' + l + '</span>' + btn(a, '&lt;', '', ' data-n="-1" aria-label="' + l + ' before"') + '<span>' + v + '</span>' + btn(a, '&gt;', '', ' data-n="1" aria-label="' + l + ' after"');
      const o = q.kind === 'event' ? line('Day', 'k-day', near(q.day) + ' &nbsp;' + xo(q.day)) + line('Time', 'k-time', q.time ? time(q.time) + (q.time < '12' ? ' am' : ' pm') : 'No time') :
        q.kind === 'reminder' ? line('First', 'k-day', near(q.day)) + line('Repeats', 'k-every', EVERY.find((e) => e[0] === q.every)[1]) : q.kind === 'todo' ? line('Day', 'k-when', q.day ? near(q.day) : 'No day set') : '';
      const keys = (s) => '<div>' + s.split('').map((c) => btn('key', esc(c), '', ' data-k="' + esc(c) + '"')).join('') + '</div>';
      return page(head((q.edit ? 'Edit ' : 'Add ') + (q.kind === 'shop' ? 'to shopping' : (q.kind === 'event' && !q.edit ? 'an ' : q.edit ? '' : 'a ') + ONE[q.kind]).replace('Edit to shopping', 'Edit shopping'), (q.edit ? btn('erase', 'Delete', '', ' data-id="' + esc(q.edit) + '"') : '') + btn('back', 'Cancel', 'g'), null) + (q.edit ? '' : '<div class="kinds">' + KIND.map((k) => btn('kind', k[1], k[0] === q.kind ? 'on' : '', ' data-k="' + k[0] + '"')).join('') + '</div>') +
        '<p class="typed' + (q.text.length > 26 ? ' long' : '') + '">' + esc(q.text) + '<u></u></p><div class="opts">' + o + '</div><div class="keys">' + (q.num ? keys('1234567890') + keys('-:;()$&@') + keys(".,?!'\"/") : keys('qwertyuiop') + keys('asdfghjkl') + keys('zxcvbnm')) +
        '<div class="low">' + btn('del', '&larr;', 'g', ' aria-label="Backspace"') + btn('num', q.num ? 'abc' : '123', 'g') + btn('key', 'Space', 'g', ' data-k=" "') + btn('done', q.edit ? 'Save' : 'Add') + '</div></div>');
    },
    settings() {
      const c = conf(), s = Store.status(), st = !s.cloud ? 'Only on this device' : !s.signedIn ? 'Signed out' : s.failing ? 'No connection' : s.waiting ? 'Saving' : 'Up to date';
      const time = (n, l) => '<div class="step"><span class="g">' + (n === 'morning' ? 'Brightness' : '') + '</span><span>' + l + ' <span class="g">&nbsp;' + hour(c[n]) + '</span></span>' + btn('hour', '−', '', ' data-k="' + n + '" data-n="-0.5" aria-label="Earlier"') + btn('hour', '+', '', ' data-k="' + n + '" data-n="0.5" aria-label="Later"') + '</div>';
      return page(head('Settings', go('counts', 'Counts', 'g') + btn('sleep', 'Sleep now')) + '<div class="set"><span class="g" style="padding-top:7px">Show</span><div class="col">' + SHOW.map((x) => btn('show', '<span>' + x[1] + '</span><span>' + (c.off[x[0]] ? 'Off' : 'On') + '</span>', 'w' + (c.off[x[0]] ? ' g' : ''), ' data-k="' + x[0] + '"')).join('') + '</div></div><div class="step"><span class="g">Background</span>' + btn('look', LOOKS[c.look] || 'Picture', 'lk') + (c.look === 'black' ? '<span></span>' : btn('play', 'Play the day', 'play')) + '</div><div class="step"><span class="g">Change every</span><span>' + c.every + ' minutes</span>' + btn('every', '−', '', ' data-n="-5" aria-label="Fewer minutes"') + btn('every', '+', '', ' data-n="5" aria-label="More minutes"') + '</div><div>' +
        time('morning', 'Morning, soft') + (c.look === 'black' ? time('day', 'Day, full') + time('evening', 'Evening, dim') : '') + time('night', 'Night, very dim') + '</div>' + rows([['Saved', st], ['Are.na', Feeds.state('arena')]]));
    }
  };

  function to(where, back) {
    const a = where.split('?'), q = {};
    new URLSearchParams(a[1] || '').forEach((v, k) => { q[k] = v; });
    if (!back && a[0] !== 'home') W.hist.push([W.page, W.q]); else if (a[0] === 'home') W.hist = [];
    if (a[0] === 'add') {
      const old = q.edit && Store.get(q.edit);
      if (old) { q.kind = old.kind; q.text = old.data.text; q.day = old.data.date || old.data.next || (old.kind === 'todo' ? '' : today()); q.time = old.data.time || ''; q.every = old.data.every || 'once'; }
      q.kind = q.kind || 'todo'; q.text = q.text || ''; if (!old) q.day = q.day || today(); q.time = q.time || ''; q.every = q.every || 'once';
    }
    const old = document.getElementById('toast'); if (old && a[0] === 'add') old.remove();
    slide(back || a[0] === 'home' ? 'm-back' : a[0] === 'add' ? 'm-up' : 'm-in');
    W.page = a[0]; W.q = q; draw();
  }
  function back() { const h = W.hist.pop(); W.page = h ? h[0] : 'home'; W.q = h ? h[1] : {}; slide('m-back'); draw(); }
  function photos(el) { el.querySelectorAll('img[data-photo]').forEach((i) => Store.photoUrl(i.dataset.photo).then((u) => { i.src = u; }, () => {})); }
  // The picture column on Home. It is kept between redraws so nothing flickers.
  let pane = null;
  const clear = (el) => { el.querySelectorAll('canvas').forEach((c) => { c.width = c.height = 0; }); el.remove(); };
  function setPane(s) {
    const was = pane, box = main.querySelector('.home .pic');
    pane = document.createElement('div'); pane.className = 'pane' + (s.pane && s.pane.indexOf('class="pat"') > 0 ? ' box' : '');
    if (s.strip) pane.appendChild(s.strip); else pane.innerHTML = s.pane || '';
    if (box) { pane.style.opacity = 0; box.appendChild(pane); pane.offsetWidth; pane.style.opacity = 1; }
    if (was) setTimeout(() => clear(was), 1600);
    if (s.pal) recolor(s.pal);
    const c = pane.querySelector('.pat'); if (c) ascii(c, () => W.page === 'home' && !saver.classList.contains('on'));
  }
  // Night for pictures: from about an hour after sunset until sunrise, and while the wall is dimmed.
  const nightly = (ahead) => { const p = part(); return Sky.dark(ahead) || p === 'night' || p === 'black'; };
  Feeds.nightIs(nightly);
  // The colors of a photo of our own.
  async function measure(u) { const i = new Image(); i.src = u; await i.decode(); return Match.pixels(i); }
  // ---- the sky behind everything. Text is always white and sits on boxes of see-through black.
  let sky = null, painted = 0, playing = 0, pal = null, box = 0;
  const mine = () => (conf().look === 'plain' ? null : pal);
  const setBox = (a) => document.documentElement.style.setProperty('--box', 'rgba(0,0,0,' + a.toFixed(2) + ')');
  function paintSky(force) {
    const on = conf().look !== 'black' && running, html = document.documentElement;
    html.classList.toggle('sky', on);
    if (!on) return;
    if (!sky) { sky = document.createElement('canvas'); sky.id = 'sky'; sky.setAttribute('aria-hidden', 'true'); }
    const home = isPhone ? document.body : root.querySelector('#stage');
    if (home && sky.parentNode !== home) { home.insertBefore(sky, home.firstChild); force = true; }
    if (force || Date.now() - painted > 60000) { painted = Date.now(); box = Sky.paint(sky, playing, mine()); setBox(box); }
  }
  // A new picture brings its own colors. The old background fades out over the new one, along with the old picture.
  function recolor(p) {
    pal = p;
    if (!sky || !sky.parentNode || conf().look === 'black' || playing) return;
    const old = document.createElement('canvas'), was = box; old.width = sky.width; old.height = sky.height; old.className = 'skyold'; old.getContext('2d').drawImage(sky, 0, 0);
    sky.parentNode.insertBefore(old, sky.nextSibling); paintSky(true); setBox(Math.max(was, box));
    old.offsetWidth; old.style.opacity = 0;
    setTimeout(() => { old.width = 0; old.remove(); setBox(box); }, 1600);
  }
  // Runs through a whole day in about half a minute, to see it.
  function playDay() {
    if (playing) return;
    const from = Date.now(); playing = 1;
    if (isPhone) { P.tab = 'home'; phone(); } else to('home');
    const step = () => {
      const m = 300 + (Date.now() - from) / 30000 * 1140;
      touched = Date.now();
      if (m >= 1440 || conf().look === 'black') { playing = 0; Sky.shift(null); root.querySelectorAll('[data-clock]').forEach((e) => { e.textContent = clock(); }); paintSky(true); if (!isPhone) light(true); return; }
      Sky.shift(m); paintSky(true); if (!isPhone) dim.style.opacity = Sky.dim();
      root.querySelectorAll('[data-clock]').forEach((e) => { e.textContent = (Math.floor(m / 60) % 12 || 12) + ':' + p2(Math.floor(m % 60)); });
      setTimeout(step, 70);
    };
    step();
  }


  // Which way the next page slides in. A redraw because of new data never moves anything.
  let motion = '';
  const slide = (m) => { motion = m; };
  function draw() {
    if (isPhone) return phone();
    main.className = motion; motion = '';
    main.innerHTML = (PAGES[W.page] || PAGES.home)(W.q);
    photos(main);
    const pic = main.querySelector('.home .pic');
    if (pic && pane) { pane.style.opacity = 1; pic.appendChild(pane); }
    showHeart();
    paintSky();
  }

  // ---- idle screens
  const foot = () => '<div class="foot"><h1>' + DAY[date(today()).getDay()] + ' ' + date(today()).getDate() + xo(today()) + '</h1><span class="f" data-clock>' + clock() + '</span><span class="f r" data-temp>' + temp() + '</span><span class="due g" data-due>' + (esc(due()) || '&nbsp;') + '</span></div>';
  function groups(kind) {
    const g = {};
    Store.all('photo').filter((p) => p.data.kind === kind).forEach((p) => { const k = p.data.group || p.id; (g[k] = g[k] || []).push(p); });
    return Object.keys(g).map((k) => g[k].sort((a, b) => (a.data.order || 0) - (b.data.order || 0)));
  }
  const seenAt = (k) => ls.get('seen.' + k, 0);
  const oldest = (l, id) => l.slice().sort((a, b) => seenAt(id(a)) - seenAt(id(b)) || Math.random() - 0.5)[0];
  const showing = (p) => ls.set('shown', [p].concat(ls.get('shown', []).filter((x) => x.id !== p.id)).slice(0, 30));
  const ago = (d) => { const n = Number(today().slice(0, 4)) - Number(d.slice(0, 4)); return d.slice(5) === today().slice(5) && n > 0 ? (n === 1 ? 'One year' : n + ' years') + ' ago today' : MON[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4); };

  const SAVERS = {
    arena: { can: () => Feeds.channels().length > 0 && Feeds.ready('arena'), make: () => art('arena') },
    booth: {
      can: () => groups('booth').length > 0,
      async make() {
        const g = oldest(groups('booth'), (x) => x[0].id), u = [];
        ls.set('seen.' + g[0].id, Date.now());
        for (const p of g.slice(0, 4)) u.push(await Store.photoUrl(p.id));
        const c = await measure(u[0]).catch(() => null), dark = !!c && Match.dark(c); if (nightly() && !dark) throw new Error('too bright');
        showing({ dark, id: 'photo-' + g[0].id, photo: g[0].id, from: 'Photo booth', title: g[0].data.taken ? ago(g[0].data.taken) : '' });
        return { pal: c, bright: !dark, pane: '<div class="frames">' + u.map((x) => '<img alt="" src="' + x + '">').join('') + '</div>', html: '<div class="find"><p class="s g">Photo booth' + (g[0].data.taken ? '<br>' + ago(g[0].data.taken) : '') + '</p><div class="strip' + (u.length === 1 ? ' one' : '') + '">' + u.map((x) => '<img alt="" src="' + x + '">').join('') + '</div></div>' };
      }
    },
    memory: {
      can: () => groups('memory').length > 0,
      async make() {
        const all = groups('memory').map((g) => g[0]), t = today(), same = all.filter((p) => p.data.taken && p.data.taken.slice(5) === t.slice(5) && p.data.taken < t && Date.now() - seenAt(p.id) > 3 * 3600000), p = oldest(same.length ? same : all, (x) => x.id);
        ls.set('seen.' + p.id, Date.now());
        const u = await Store.photoUrl(p.id);
        const c = await measure(u).catch(() => null), dark = !!c && Match.dark(c); if (nightly() && !dark) throw new Error('too bright');
        showing({ dark, id: 'photo-' + p.id, photo: p.id, from: 'Memory', title: p.data.taken ? ago(p.data.taken) : '' });
        return { pal: c, bright: !dark, pane: '<div class="frames"><img alt="" src="' + u + '"></div>', html: '<div class="full"><img alt="" src="' + u + '"><p class="s g">' + (p.data.taken ? ago(p.data.taken) : '&nbsp;') + '</p></div>' };
      }
    },
    // Shown while a picture is on its way.
    loading: { can: () => false, make: async () => ({ pane: '<canvas class="pat" width="2048" height="1104"></canvas>', html: '<canvas class="pat" width="1824" height="2016" style="width:912px;height:1008px"></canvas>', after: (d) => ascii(d.querySelector('.pat'), () => saver.classList.contains('on')) }) },
    note: {
      can: () => Store.all('note').length > 0,
      async make() {
        const n = oldest(Store.all('note'), (x) => x.id), d = new Date(n.data.at);
        ls.set('seen.' + n.id, Date.now());
        return { pane: '<div class="say"><p class="' + (n.data.text.length > 40 ? 'long' : '') + '">' + esc(n.data.text) + '</p></div>', html: '<div><p class="note' + (n.data.text.length > 60 ? ' long' : '') + '">' + esc(n.data.text) + '</p><p class="g">' + (key(d) === key(new Date()) ? 'Left at ' + clock(d) : 'Left on ' + DAY[d.getDay()]) + '</p></div>', open: 'note?id=' + n.id };
      }
    },
    count: {
      can: () => counts().length > 0,
      async make() { const c = counts(), x = c[ls.get('count.n', 0) % c.length]; ls.set('count.n', ls.get('count.n', 0) + 1); return { pane: '<div class="say"><p class="n">' + x.n + '</p><span>' + esc(x.text) + '<br><span class="g">' + x.tail + '</span></span></div>', html: '<div><p class="huge' + (x.n > 99 ? ' three-long' : '') + '">' + x.n + '</p><p>' + esc(x.text) + '<br><span class="g">' + x.tail + '</span></p></div>', open: 'counts' }; }
    },
  };
  async function art(kind) {
    const g = await Feeds.next(kind);
    if (!g) throw new Error('no picture');
    showing(g.pic);
    const p = g.pic, c = g.canvas;
    const f = Math.min(912 / c.width, 1010 / c.height, 0.65); c.style.width = Math.round(c.width * f) + 'px';
    return { html: '<div class="art"><div data-canvas></div><p class="s g">' + esc(['Are.na', p.channel, p.title].filter(Boolean).join(', ').slice(0, 170)) + '</p></div>', id: p.id, canvas: c, strip: g.strip, pal: g.pal, bright: !p.dark || p.gif };
  }
  // Drifting clouds typed in characters, a few frames a second like an old terminal.
  function ascii(c, seen) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, RAMP = '      ..,:;=+x*%#', g = c.getContext('2d'), w = 25, h = 44, cols = Math.floor(c.width / w), lines = Math.floor(c.height / h), x0 = (c.width - cols * w) / 2;
    let t = Math.floor(Math.random() * 900), last = 0;
    const paint = () => {
      const word = ' loading ' + '|/-\\'[t % 4] + ' ', mid = lines >> 1, from = (cols - word.length) >> 1;
      g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = '41.6px ui-monospace, Menlo, monospace'; g.textBaseline = 'top';
      for (let j = 0; j < lines; j++) {
        let l = '';
        for (let i = 0; i < cols; i++) {
          const v = Math.sin(i * 0.19 + t * 0.035) + Math.sin(j * 0.23 - t * 0.05 + Math.sin(i * 0.11) * 1.6) + Math.sin((i * 0.6 + j) * 0.13 + t * 0.028) + Math.sin(Math.hypot(i - cols / 2, (j - lines / 2) * 1.7) * 0.21 - t * 0.07);
          l += RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.floor((v + 2.6) / 5.6 * RAMP.length)))];
        }
        if (Math.abs(j - mid) < 2) l = l.slice(0, from) + (j === mid ? word : ' '.repeat(word.length)) + l.slice(from + word.length);
        g.fillText(l, x0, j * h);
      }
    };
    paint();
    const loop = (now) => {
      if (!c.isConnected && last) return;
      if (seen() && !document.hidden && now - last > 125) { last = now; t++; paint(); }
      requestAnimationFrame(loop);
    };
    if (!still) requestAnimationFrame(loop);
  }

  const wantPictures = () => { if (!conf().off.arena) { if (Feeds.channels().length) Feeds.prepare('arena'); } };
  async function change(only) {
    if (changing) return;
    changing = true;
    try {
      const off = conf().off, night = part() === 'night' || part() === 'black';
      wantPictures();
      const kinds = SHOW.map((s) => s[0]).filter((k) => !off[k] && SAVERS[k].can() && (!night || k === 'arena'));
      // Drawn at random. Pictures come up most, and the other screens never twice in a row.
      const LIKELY = { arena: 10, booth: 2, memory: 2 }, bag = [];
      kinds.forEach((k) => { if (!shown || k !== shown.kind || k === 'arena') for (let i = 0; i < (LIKELY[k] || 1); i++) bag.push(k); });
      if (!bag.length) kinds.forEach((k) => bag.push(k));
      for (let n = 0; n < 6; n++) {
        const k = only || (n === 5 || !bag.length ? 'loading' : bag[Math.floor(Math.random() * bag.length)]);
        try {
          const s = await SAVERS[k].make();
          shown = { kind: k, at: Date.now(), open: s.open, night, id: s.id, bright: s.bright };
          const d = document.createElement('div'); d.className = 'page';
          d.innerHTML = s.html + (night ? '<p class="night" data-clock>' + clock() + '</p>' : foot());
          if (night) d.innerHTML += '<div style="position:absolute;right:56px;bottom:62px" class="nx">' + xo(today()) + '</div>';
          if (s.canvas) d.querySelector('[data-canvas]').appendChild(s.canvas);
          await Promise.all([].map.call(d.querySelectorAll('img'), (i) => (i.decode ? i.decode().catch(() => {}) : 0)));
          const was = saver.firstChild;
          d.style.cssText = 'opacity:0;transition:opacity 1.4s;background:#000';
          saver.appendChild(d); d.offsetWidth; d.style.opacity = 1;
          setTimeout(() => { if (was) { was.querySelectorAll('canvas').forEach((c) => { c.width = c.height = 0; }); was.remove(); } }, 1600);
          if (s.after) s.after(d);
          setPane(s); showHeart();
          break;
        } catch (e) { if (only) break; }
      }
    } finally { changing = false; }
  }

  function rest() { W.saver = true; W.page = 'home'; W.q = {}; W.hist = []; full = 0; draw(); light(); }
  function wake(where) { W.saver = false; touched = Date.now(); woke = Date.now(); slept = 0; full = 0; if (where) to(where); else to('home'); light(true); }
  const black = () => !!slept || part() === 'black';
  function light(fast) {
    if (playing) return;
    const p = part(), v = W.saver ? (black() ? 1 : { morning: 0.2, day: 0, evening: 0.4, night: 0.82 }[p]) : { morning: 0.1, day: 0, evening: 0.4, night: 0.62, black: 0.72 }[p], sun = conf().look !== 'black' && p !== 'night' && !black();
    // At rest the wall stays on Home. The big idle screen is for the night, or for a tap on the picture.
    saver.classList.toggle('on', W.saver && (!!full || p === 'night' || black()));
    const large = W.saver && !!full && p !== 'night' && !black(); saver.classList.toggle('large', large); root.querySelector('#big').classList.toggle('on', large);
    dim.classList.toggle('fast', !!fast); dim.style.opacity = sun ? Math.max(0, Sky.dim() - (W.saver ? 0 : 0.1)) : v;
  }
  let lastMin = '', lastDay = '', code = null;
  async function newer() {
    // When a new version is online, load it, but only while nobody is using the wall.
    try {
      const t = (await Promise.all(['index.html', 'app.css', 'app.js', 'store.js', 'feeds.js', 'voice.js', 'match.js', 'sky.js', 'config.js'].map((f) => fetch(f, { cache: 'no-store' }).then((r) => { if (!r.ok) throw 0; return r.text(); })))).join('');
      if (code !== null && t !== code) { if (!Voice.busy() && (isPhone ? document.hidden : W.saver)) location.reload(); return; }
      code = t;
    } catch (e) {}
  }
  function beatMinute() {
    if (playing) return;
    paintSky();
    // Night has come and a bright picture is still up: change it now.
    if (shown && shown.bright && nightly()) { shown.at = 0; if (!changing) change(); }
    const c = clock();
    if (c !== lastMin) {
      lastMin = c;
      root.querySelectorAll('[data-clock]').forEach((e) => { e.textContent = c; });
      root.querySelectorAll('[data-temp]').forEach((e) => { e.textContent = temp(); });
      root.querySelectorAll('[data-due]').forEach((e) => { e.textContent = due() || '\u00a0'; });
      Feeds.weather();
    }
    if (today() !== lastDay) { const first = !lastDay; lastDay = today(); tidy(); if (!first) { if (!isPhone && W.saver) change(); draw(); } }
  }
  function tickWall() {
    beatMinute();
    if (slept && part() !== 'black' && Date.now() - slept > 3600000 && part() === 'morning') slept = 0;
    const idle = Date.now() - touched, p = part(), limit = p === 'black' || slept ? 60000 : p === 'night' ? 3 * 60000 : 10 * 60000;
    if (Voice.busy()) touched = Date.now(); else if (!W.saver && idle > limit) rest();
    if (full && Date.now() - full > 2 * 60000) full = 0;
    light();
    const night = p === 'night' || p === 'black';
    if (!black()) wantPictures();
    if (W.saver && !black() && shown && (Date.now() - shown.at > conf().every * 60000 || shown.night !== night)) change();
  }

  // ==================================================== the phone
  const P = { tab: 'home', day: '', sheet: null, msg: '' };
  const phoneTop = (t, right) => btn('tab', '<i>&lsaquo;</i> Home', 'up', ' data-k="home" data-back="1"') + '<div class="top"><h1>' + t + '</h1>' + (right || '') + '</div>';
  const phoneSection = (kind) => {
    const k = P.day || today(), l = things(kind, k), past = k < today() && kind !== 'event';
    let more = '';
    if (kind === 'todo') { const s = Store.all('todo').filter((i) => !i.data.done && !i.data.date); more = s.length ? '<h2>No day set</h2>' + s.map((i) => item({ id: i.id, text: i.data.text, tick: true }, true)).join('') : ''; }
    if (kind === 'reminder') { const s = Store.all('reminder').filter((r) => r.data.next).sort((a, b) => a.data.next.localeCompare(b.data.next)); more = s.length ? '<h2>All reminders</h2>' + s.map((r) => item({ id: r.id, text: r.data.text, when: near(r.data.next) }, true)).join('') : ''; }
    return phoneTop(NAME[kind], viewBtn(kind)) + '<main>' + days(kind, k) + '<div class="fill">' +
      (l.map((i) => item(i, true)).join('') || '<p class="none">' + NONE[kind] + '</p>') + (past ? '' : btn('add', '+ Add ' + (kind === 'event' ? 'an event' : kind === 'reminder' ? 'a reminder' : 'something to do'), 'plus', ' data-k="' + kind + '" data-day="' + k + '"')) + more + '</div>' +
      (kind === 'event' ? btn('swap', '<span>Swap x and o</span><span class="g">Today is ' + mark(today()) + '</span>', 'swap') : '') + '</main>';
  };
  // ---- asking Claude to change this app. Each request starts a session that opens a pull request, and merging that puts it live.
  async function askClaude(text) {
    const f = new FormData(); f.append('ask', text);
    const j = await Store.voice(f);
    Store.put('ask', { text, url: /^https:\/\/claude\.ai\//.test(j.url || '') ? j.url : '', at: Date.now() });
  }
  let ready = null, looked = 0;
  // What is waiting for an OK. GitHub answers this without a login, up to 60 times an hour.
  async function pulls() {
    if (!window.WALL.repo || Date.now() - looked < 60000) return;
    looked = Date.now();
    try {
      const r = await fetch('https://api.github.com/repos/' + window.WALL.repo + '/pulls?state=open&per_page=20'); if (!r.ok) throw 0;
      ready = (await r.json()).filter((p) => p.head && /^claude\//.test(p.head.ref) && p.head.repo && p.head.repo.full_name === window.WALL.repo).map((p) => ({ title: String(p.title), url: String(p.html_url) }));
    } catch (e) { ready = ready || false; }
    if (isPhone && P.tab === 'claude' && !P.sheet && !(document.activeElement && document.activeElement.value)) phone();
  }
  const away = (u, t) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + t + '</a>';
  const PHONE = {
    claude() {
      pulls();
      const l = Store.all('ask').sort((a, b) => b.data.at - a.data.at).slice(0, 20), day = (ms) => { const d = new Date(ms); return near(key(d)) + ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
      return phoneTop('Claude') + '<main><h2 style="margin-top:0">Waiting for your OK</h2>' + (ready === null ? '<p class="g">Checking</p>' : ready === false ? '<p class="g">Can\u2019t check GitHub right now</p>' : ready.map((p) => '<p class="ask">' + esc(p.title) + '<br>' + away(p.url, 'Look and approve') + '</p>').join('') || '<p class="g">Nothing yet</p>') +
        '<p class="msg">On GitHub, press Merge pull request to put it live, or Close to drop it.</p>' + form('ask', 'Ask Claude to change the wall', 'Make the clock bigger', '').replace('maxlength="200"', 'maxlength="1000"').replace('>Add<', '>Send<') + '<p class="msg" role="status">' + esc(P.msg || '') + '</p>' +
        '<h2>Asked</h2>' + (l.map((i) => '<p class="ask">' + esc(i.data.text) + '<br><span class="g">' + day(i.data.at) + '</span>' + (i.data.url ? ' &nbsp;' + away(i.data.url, 'Watch it work') : '') + '</p>').join('') || '<p class="g">Nothing yet. You can also tell the wall: \u201cTell Claude to\u2026\u201d</p>') + '</main>';
    },
    todo: () => phoneSection('todo'), reminders: () => phoneSection('reminder'), events: () => phoneSection('event'),
    home() {
      const t = today(), d = date(t), w = Feeds.now(), l = shop().filter((i) => !i.on);
      const block = (k, tab, rows, none) => '<section><div class="bar">' + btn('tab', NAME[k] + ' <i>&rsaquo;</i>', 'ttl', ' data-k="' + tab + '"') + btn('add', '+', 'add', ' data-k="' + k + '" aria-label="Add ' + ONE[k] + '"') + '</div>' + (rows.slice(0, 6).map((i) => item(i)).join('') || '<p class="none">' + none + '</p>') + (rows.length > 6 ? btn('tab', (rows.length - 6) + ' more', 'g more', ' data-k="' + tab + '"') : '') + '</section>';
      return '<div class="top"><h1>' + DAY[d.getDay()] + ' ' + d.getDate() + ' ' + xo(t) + '</h1>' + (w ? '<span class="g" style="padding-right:8px">' + deg(w.temp) + '</span>' : '') + '</div><main>' + ['todo', 'reminder', 'event'].map((k) => block(k, PAGE[k], coming(k), 'Nothing this week')).join('') + block('shop', 'shopping', l.map((i) => ({ id: i.id, text: i.text, tick: true })), 'Nothing to buy') + '<section><div class="bar">' + btn('tab', 'Hearts <i>&rsaquo;</i>', 'ttl', ' data-k="hearts"') + '</div><p class="g">' + ((n) => n ? n + (n === 1 ? ' picture' : ' pictures') : 'None yet')(hearts().length) + '</p></section>' + (Store.cloud() ? '<section><div class="bar">' + btn('tab', 'Claude <i>&rsaquo;</i>', 'ttl', ' data-k="claude"') + '</div><p class="g">Ask for changes to the wall</p></section>' : '') + '<section><div class="bar">' + btn('tab', 'More <i>&rsaquo;</i>', 'ttl', ' data-k="more"') + '</div><p class="g">Notes, photos, Are.na</p></section></main>';
    },
    shopping() { return phoneTop('Shopping') + '<main>' + (shop().map((i) => item(Object.assign(i, { tick: true }), true)).join('') || '<p class="none">Nothing to buy</p>') + form('shop', 'Add to shopping', 'Oat milk', '') + '</main>'; },
    hearts() {
      const l = hearts();
      return phoneTop('Hearts') + '<main>' + (l.length ? '<div class="shots">' + l.map((p) => btn('seepic', '<img alt="' + esc(p.title || 'Picture') + '" loading="lazy" ' + (p.photo ? 'data-photo="' + p.photo + '"' : 'src="' + esc(p.small || p.src) + '"') + '>', '', ' data-id="' + esc(p.id) + '"')).join('') + '</div>' : '<p class="none">Tap the heart on a picture on the wall and it shows up here.</p>') + '</main>';
    },
    picture() {
      const k = P.pic && Store.get('pic-' + P.pic), p = k && k.data.pic;
      if (!p) return PHONE.hearts();
      return btn('tab', '<i>&lsaquo;</i> Hearts', 'up', ' data-k="hearts" data-back="1"') + '<main><img class="one" alt="" ' + (p.photo ? 'data-photo="' + p.photo + '"' : 'src="' + esc(p.src) + '"') + '><p>' + esc(p.title || p.from) + '<br><span class="g">' + esc(p.channel || '') + '</span></p>' + heart(p.id) + (/^arena-\d+$/.test(p.id) ? '<p><a href="https://www.are.na/block/' + p.id.slice(6) + '" target="_blank" rel="noopener">See it on Are.na</a></p>' : '') + '</main>';
    },
    more() {
      const c = Feeds.channels(), s = Store.status(), n = Store.all('note').sort((a, b) => b.data.at - a.data.at), ph = Store.all('photo').sort((a, b) => b.edited_at - a.edited_at).slice(0, 30), msg = P.msg ? '<p class="msg" role="status">' + esc(P.msg) + '</p>' : '';
      return phoneTop('More') + '<main>' + (conf().off.note ? '' : '<h2 style="margin-top:0">Notes on the wall</h2>' + n.map((i) => item({ id: i.id, text: i.data.text }, true)).join('') + form('note', 'Leave a note', 'There is soup in the fridge', '')) +
        '<h2>Photos on the wall</h2>' + btn('pickphoto', 'Add memories', 'go', ' data-k="memory"') + btn('pickphoto', 'Add a photo booth strip', 'go', ' data-k="booth"') + '<p class="msg">For a strip, pick one photo of the whole strip, or its four frames in order.</p>' + msg + '<div class="shots" style="margin-top:16px">' + ph.map((p) => btn('photo', '<img alt="" data-photo="' + p.id + '">', '', ' data-id="' + p.id + '" aria-label="Remove this photo"')).join('') + '</div>' +
        '<h2>Are.na</h2><p class="msg">' + 'Channels the wall shows pictures from.' + '</p>' + c.map((i) => '<div class="line"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(i.title) + '</span>' + (i.shares ? '<span class="g">' + i.shares + '</span>' : '') + btn('unchannel', 'Remove', 'x', ' data-id="' + esc(i.slug) + '"') + '</div>').join('') + form('arena', 'Add a channel by its link', 'are.na/name/channel', '') +
        '<h2>Background</h2>' + btn('look', LOOKS[conf().look] || 'Picture', 'go') + (conf().look === 'black' ? '' : btn('play', 'Play the day', 'go')) + '<h2>Saved</h2><p>' + (!s.cloud ? 'Only on this phone. Add your Supabase details to config.js to share with the wall.' : s.failing ? 'No connection. Changes are kept and will be sent.' : s.waiting ? 'Saving' : 'Up to date') + '</p>' + (s.signedIn ? btn('signout', 'Sign out', 'go g') : '') + '</main>';
    }
  };
  // Adding or changing one thing on a phone.
  function sheet() {
    const s = P.sheet, i = s.id && Store.get(s.id), d = (i && i.data) || {}, k = s.kind, f = (id, label, control) => '<label for="' + id + '">' + label + '</label>' + control;
    return '<div class="phone sheet"><div class="top"><h1>' + (i ? 'Edit ' + ONE[k] : 'Add ' + (k === 'shop' ? 'to shopping' : (k === 'event' ? 'an ' : 'a ') + ONE[k])) + '</h1>' + btn('unsheet', 'Cancel', 'g') + '</div><main><form data-kind="sheet">' + f('s-text', 'What', '<input id="s-text" name="text" maxlength="200" autocomplete="off" enterkeyhint="done" value="' + esc(d.text || '') + '">') +
      (k === 'todo' || k === 'event' || k === 'reminder' ? f('s-day', k === 'reminder' ? 'Next on' : k === 'todo' ? 'Day (leave empty for no day)' : 'Day', '<input id="s-day" name="day" type="date" value="' + (i ? d.date || d.next || '' : s.day) + '">') : '') +
      (k === 'event' ? f('s-time', 'Time (leave empty for all day)', '<input id="s-time" name="time" type="time" value="' + esc(d.time || '') + '">') + f('s-where', 'Where', '<input id="s-where" name="where" autocomplete="off" value="' + esc(d.where || '') + '">') : '') +
      (k === 'reminder' ? f('s-every', 'Repeats', '<select id="s-every" name="every">' + EVERY.map((e) => '<option value="' + e[0] + '"' + (e[0] === d.every ? ' selected' : '') + '>' + e[1] + '</option>').join('') + '</select>') : '') +
      '<div class="two"><button class="go">' + (i ? 'Save' : 'Add') + '</button>' + (i ? btn('erase', 'Delete', 'go g', ' data-id="' + esc(s.id) + '" type="button"') : '') + '</div></form></main></div>';
  }
  const form = (kind, label, hint, more) => '<form data-kind="' + kind + '"><label for="f-' + kind + '">' + label + '</label><input id="f-' + kind + '" name="text" placeholder="' + hint + '" autocomplete="off" maxlength="200" enterkeyhint="done">' + more + '<button class="go">Add</button></form>';
  let waiting = false;
  function phone() {
    if (P.sheet) { if (!root.querySelector('.sheet')) { root.innerHTML = sheet(); if (!P.sheet.id) root.querySelector('#s-text').focus(); } return; }
    if (root.querySelector('.sheet')) root.innerHTML = '';
    const a = document.activeElement;
    // Never redraw under someone's typing.
    if (a && /INPUT|SELECT/.test(a.tagName) && root.contains(a)) { waiting = true; return; }
    waiting = false;
    const m = root.querySelector('main'), y = m && m.dataset.tab === P.tab ? m.scrollTop : 0, keepText = {};
    root.querySelectorAll('form').forEach((f) => { keepText[f.dataset.kind] = [].map.call(f.elements, (e) => e.value); });
    root.innerHTML = '<div class="phone ' + (P.tab === 'home' ? 'first ' : '') + motion + '">' + PHONE[P.tab]() + mic() + '</div><input id="file" type="file" accept="image/jpeg,image/png" multiple hidden>';
    motion = '';
    const n = root.querySelector('main'); n.dataset.tab = P.tab; n.scrollTop = y;
    root.querySelectorAll('form').forEach((f) => (keepText[f.dataset.kind] || []).forEach((v, i) => { const e = f.elements[i]; if (e && e.tagName !== 'BUTTON' && v) e.value = v; }));
    photos(root);
    root.querySelector('#file').addEventListener('change', addPhotos);
    paintSky();
  }
  let photoKind = 'memory';
  async function addPhotos(e) {
    const f = [].slice.call(e.target.files), group = photoKind === 'booth' && f.length > 1 ? Store.id() : null; let bad = 0;
    for (let i = 0; i < f.length; i++) {
      P.msg = 'Adding ' + (i + 1) + ' of ' + f.length; phone();
      try { await Store.addPhoto(f[i], { kind: photoKind, group: group ? group + Math.floor(i / 4) : null, order: i }); } catch (err) { bad++; }
    }
    P.msg = bad ? bad + ' could not be read. Try saving as JPEG first.' : f.length ? 'Added. They will come up on the wall.' : ''; phone();
  }

  // A line at the bottom saying what just happened, with a way back.
  let toasting = 0;
  function toast(text, undo) {
    const old = document.getElementById('toast'); if (old) old.remove();
    const el = document.createElement('div'); el.id = 'toast'; el.className = isPhone ? 'on-phone' : ''; el.setAttribute('role', 'status');
    el.innerHTML = '<span>' + esc(text) + '</span><button>Undo</button>';
    el.addEventListener('click', (e) => { e.stopPropagation(); touched = Date.now(); if (e.target.tagName === 'BUTTON') undo(); el.remove(); });
    if (isPhone) document.body.appendChild(el); else root.querySelector('#stage').insertBefore(el, dim);
    clearTimeout(toasting); toasting = setTimeout(() => el.remove(), 7000);
  }

  // ==================================================== what buttons do
  const ACT = {
    go: (d) => to(d.to, d.back), back, swap,
    view(d) { ls.set('view.' + d.k, wide(d.k) ? 'week' : 'month'); slide('m-fade'); draw(); },
    hearts() { W.saver = false; full = 0; light(true); to('hearts'); },
    recent() { W.saver = false; full = 0; light(true); to('pictures'); },
    shut() { full = 0; light(true); },
    full() { W.saver = true; full = Date.now(); light(true); },
    // The circle fills in first, then the list settles.
    tick(d, el) {
      const it = el && el.closest('.it');
      if (!it) return tick(d.id);
      if (it.dataset.busy) return;
      it.dataset.busy = 1; it.classList.toggle('done'); it.classList.add('just');
      setTimeout(() => tick(d.id), 380);
    },
    remove(d) { Store.remove(d.id); if (!isPhone && d.to) { W.hist = []; to(d.to); W.hist = []; } },
    month(d) { if (isPhone) { P.day = months((P.day || today()).slice(0, 7) + '-01', Number(d.n)); slide(d.n > 0 ? 'm-next' : 'm-prev'); phone(); } else { const m = months((W.q.m || W.q.day || today()).slice(0, 7) + '-01', Number(d.n)); W.q = { m, day: m.slice(0, 7) === today().slice(0, 7) ? today() : m }; slide(d.n > 0 ? 'm-next' : 'm-prev'); draw(); } },
    pick(d) { const was = (isPhone ? P.day : W.q.day) || today(); slide(d.day > was ? 'm-next' : d.day < was ? 'm-prev' : ''); if (isPhone) { P.day = d.day; phone(); } else { W.q = { day: d.day }; draw(); } },
    flip(d) { ACT.pick({ day: add((isPhone ? P.day : W.q.day) || today(), Number(d.n)) }); },
    day(d) { if (isPhone ? P.tab !== 'home' : W.page !== 'home') ACT.pick(d); else if (isPhone) { P.tab = 'events'; P.day = d.day; slide('m-in'); phone(); } else if (W.page === 'events') ACT.pick(d); else to('events?day=' + d.day); },
    more(d) { W.q[d.k] = (Number(W.q[d.k]) || 0) + 1; draw(); },
    add(d) { if (isPhone) { P.sheet = { kind: d.k, day: d.day || today() }; phone(); } else to('add?kind=' + d.k + '&day=' + (d.day || '')); },
    edit(d) { const i = Store.get(d.id); if (!i) return; if (isPhone) { P.sheet = { id: d.id, kind: i.kind }; phone(); } else to('add?edit=' + d.id); },
    erase(d) { const i = Store.get(d.id); if (!i) return; Store.remove(d.id); if (isPhone) { P.sheet = null; phone(); } else back(); toast('Deleted ' + i.data.text, () => Store.restore(i)); },
    unsheet() { P.sheet = null; phone(); },
    heart(d) {
      const k = Store.get('pic-' + d.id), p = ls.get('shown', []).find((i) => i.id === d.id) || (k && k.data.pic);
      if (!p) return;
      beat = Date.now(); if (full) full = beat;
      Store.put('pic', { keep: !loved(d.id), pic: p, at: Date.now(), hide: false }, 'pic-' + d.id);
    },
    // The next picture now. When it is still on its way, the loading screen holds its place.
    skip() { if (full) full = Date.now(); change(Feeds.ready('arena') ? 'arena' : 'loading'); },
    seepic(d) { P.pic = d.id; ACT.tab({ k: 'picture' }); },
    hide(d) { Store.put('pic', { hide: true, keep: false }, 'pic-' + d.id); if (shown && shown.id === d.id) shown.at = 0; back(); },
    show(d) { const off = Object.assign({}, conf().off); off[d.k] = !off[d.k]; Store.put('settings', { off }, 'settings'); },
    every(d) { Store.put('settings', { every: Math.max(5, Math.min(120, conf().every + Number(d.n))) }, 'settings'); },
    hour(d) { const c = conf(), o = { v: 2, morning: c.morning, night: c.night }; o[d.k] = (c[d.k] + Number(d.n) + 24) % 24; Store.put('settings', o, 'settings'); light(true); },
    look() { Store.put('settings', { look: { sky: 'plain', plain: 'black', black: 'sky' }[conf().look] || 'plain' }, 'settings'); paintSky(true); if (isPhone) phone(); else { draw(); light(true); } },
    play: () => playDay(),
    sleep() { slept = Date.now(); rest(); light(true); },
    kind(d) { W.q.kind = d.k; draw(); },
    key(d) { const q = W.q; if (q.text.length < 80 && !(d.k === ' ' && (!q.text || / $/.test(q.text)))) q.text += q.text ? d.k : d.k.toUpperCase(); if (d.k === ' ') q.num = false; draw(); },
    num() { W.q.num = !W.q.num; draw(); },
    del() { W.q.text = W.q.text.slice(0, -1); draw(); },
    'k-day'(d) { const n = add(W.q.day, Number(d.n)); if (n >= today()) W.q.day = n; else if (W.q.day < today()) W.q.day = today(); draw(); },
    'k-when'(d) { const q = W.q, t = today(); q.day = !q.day ? (d.n > 0 ? t : '') : add(q.day, Number(d.n)) < t ? (d.n > 0 ? t : '') : add(q.day, Number(d.n)); draw(); },
    'k-time'(d) { let i = W.q.time ? Number(W.q.time.slice(0, 2)) * 2 + (W.q.time.slice(3) >= '30' ? 1 : 0) + Number(d.n) : d.n > 0 ? 18 : 34; W.q.time = i < 12 || i > 47 ? '' : p2(Math.floor(i / 2)) + ':' + (i % 2 ? '30' : '00'); draw(); },
    'k-every'(d) { const i = EVERY.findIndex((e) => e[0] === W.q.every); W.q.every = EVERY[(i + Number(d.n) + EVERY.length) % EVERY.length][0]; draw(); },
    done() {
      const q = W.q, text = q.text.trim();
      if (!text) return;
      const data = { text };
      if (q.kind === 'todo') data.date = q.day || null;
      if (q.kind === 'event') { data.date = q.day; data.time = q.time; }
      if (q.kind === 'reminder') { data.next = q.day; data.every = q.every; }
      if (!q.edit) data.made = Date.now();
      if (q.kind === 'note') data.at = Date.now();
      const id = q.edit || Store.id(); fresh[id] = Date.now(); Store.put(q.kind, data, id);
      W.hist = []; to(PAGE[q.kind] + (data.date || data.next ? '?day=' + (data.date || data.next) : '')); W.hist = [];
    },
    tab(d) { P.tab = d.k; P.msg = ''; P.day = ''; P.sheet = null; slide(d.back ? 'm-back' : 'm-in'); phone(); },
    pickphoto(d) { photoKind = d.k; root.querySelector('#file').click(); },
    photo(d, el) { if (el.dataset.sure) Store.remove(d.id); else { el.dataset.sure = 1; el.innerHTML = '<span style="display:grid;place-items:center;height:100%;font-size:16px">Remove?</span>'; } },
    unchannel(d) { const a = (Store.get('arena') || { data: {} }).data; Store.put('arena', { added: (a.added || []).filter((x) => x !== d.id), skip: (a.skip || []).concat(d.id) }, 'arena'); },
    signout() { Store.signOut(); },
    speak() {
      const s = root.querySelector('#stage');
      Voice.open({ phone: isPhone, into: isPhone ? document.body : s, before: isPhone ? null : dim, touch() { touched = Date.now(); }, esc, today, add, date, key, near, time, swap, tick, ask: askClaude, now: clock24,
        // Everything it may look at or change.
        list() {
          const out = [], put = (kind, i, more) => out.push(Object.assign({ id: i.id, kind, text: i.data.text }, more)), t = today();
          Store.all('todo').forEach((i) => put('todo', i, { date: i.data.date || 'none', done: !!i.data.done }));
          Store.all('reminder').forEach((i) => put('reminder', i, { date: i.data.next || i.data.last, every: i.data.every, done: i.data.last === t }));
          events(add(t, -7), add(t, 180)).forEach((i) => put('event', i, { date: i.data.date, time: i.data.time || 'none' }));
          Store.all('shop').forEach((i) => put('shop', i, { done: !!i.data.done }));
          Store.all('note').forEach((i) => put('note', i));
          return out;
        },
        fresh(id) { fresh[id] = Date.now(); },
        go(kind, day) { if (isPhone) { P.sheet = null; P.tab = PAGE[kind] || 'home'; P.day = day || ''; phone(); } else to((PAGE[kind] || 'home') + (day ? '?day=' + day : '')); },
        every: (k) => { const e = EVERY.find((x) => x[0] === k); return e && e[1]; } });
    }
  };
  root.addEventListener('click', (e) => {
    if (!running) return;
    const b = e.target.closest('[data-act]');
    if (!isPhone) {
      touched = Date.now();
      if (b && b.parentNode.id === 'big' && saver.classList.contains('large')) return void ACT[b.dataset.act](b.dataset);
      if (saver.classList.contains('large')) return void ACT.shut();
      if (saver.classList.contains('on')) { const dark = black(); wake(!dark && shown && !shown.night && shown.open); return; }
      if (W.saver) { W.saver = false; light(true); }
      if (Date.now() - woke < 450) return;
    }
    if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset, b);
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, k = f.dataset.kind, v = {};
    [].forEach.call(f.elements, (i) => { if (i.name) v[i.name] = i.value.trim(); });
    if (k === 'sign') {
      const m = f.querySelector('.msg'), b = f.querySelector('button'); b.disabled = true; m.textContent = 'Signing in';
      if (document.activeElement) document.activeElement.blur();
      try { await Store.signIn(v.email, f.elements.password.value); start(); } catch (err) { m.textContent = err.message; b.disabled = false; }
      return;
    }
    if (!v.text) return;
    if (k === 'sheet') {
      const s = P.sheet, d = { text: v.text };
      if (s.kind === 'todo') d.date = v.day || null;
      if (s.kind === 'event') { d.date = v.day || today(); d.time = v.time; d.where = v.where; }
      if (s.kind === 'reminder') { d.next = v.day || today(); d.every = v.every; }
      if (!s.id) { d.made = Date.now(); if (s.kind === 'note') d.at = Date.now(); }
      f.elements.text.blur(); P.sheet = null; if (P.tab !== 'home') P.day = d.date || d.next || '';
      const id = s.id || Store.id(); fresh[id] = Date.now(); slide('m-back'); Store.put(s.kind, d, id); phone();
      return;
    }
    f.reset(); f.elements.text.blur();
    if (k === 'ask') { P.msg = 'Sending'; phone(); try { await askClaude(v.text); P.msg = 'Sent. It takes a few minutes.'; } catch (err) { P.msg = err.message; } if (P.tab === 'claude') phone(); return; }
    if (k === 'arena') { const s = Feeds.slug(v.text), a = (Store.get('arena') || { data: {} }).data; P.msg = s ? '' : 'That does not look like a channel link'; if (s) Store.put('arena', { added: (a.added || []).filter((x) => x !== s).concat(s), skip: (a.skip || []).filter((x) => x !== s) }, 'arena'); }
    else {
      const d = { text: v.text, made: Date.now() };
      if (k === 'note') d.at = Date.now();
      Store.put(k, d);
    }
    phone();
    // Lists are usually typed several at a time.
    if (k === 'shop') { const n = root.querySelector('form[data-kind=' + k + '] input'); if (n) n.focus(); }
  });
  // Swipe sideways to flip through the days.
  let from = null;
  root.addEventListener('touchstart', (e) => { const t = e.touches[0]; from = e.touches.length === 1 ? [t.clientX, t.clientY] : null; }, { passive: true });
  root.addEventListener('touchend', (e) => {
    if (!from || !running) return;
    const t = e.changedTouches[0], dx = t.clientX - from[0], dy = t.clientY - from[1], p = isPhone ? (P.sheet ? '' : P.tab) : saver.classList.contains('on') ? '' : W.page;
    from = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && ['todo', 'reminders', 'events'].indexOf(p) >= 0) { touched = Date.now(); ACT.flip({ n: dx < 0 ? 1 : -1 }); }
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (waiting) phone(); }, 150));

  // ==================================================== keep iOS out of sight
  ['contextmenu', 'gesturestart', 'dragstart', 'selectstart'].forEach((n) => document.addEventListener(n, (e) => { if (!/INPUT/.test(e.target.tagName || '')) e.preventDefault(); }));
  if (!isPhone) document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  function fit() { const s = document.getElementById('stage'); if (s) s.style.transform = 'scale(' + Math.min(innerWidth / 1024, innerHeight / 1366) + ')'; }
  let running = false;
  function start() {
    if (Store.cloud() && !Store.signedIn()) {
      running = false;
      paintSky();
      root.innerHTML = '<div class="phone sign"><form data-kind="sign"><h1>Wall</h1><label for="em">Email</label><input id="em" name="email" type="email" autocomplete="username" autocapitalize="off" required><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required><button class="go">Sign in</button><p class="msg" role="status"></p></form></div>';
      return;
    }
    running = true;
    if (isPhone) { phone(); return; }
    root.innerHTML = '<div id="stage"><div id="main"></div><div id="saver"></div><div id="big">' + btn('recent', 'Recent pictures') + btn('hearts', 'Hearts') + '<button class="love" hidden></button>' + skip() + btn('shut', 'Close', 'g') + '</div><div id="dim"></div></div>';
    main = document.getElementById('main'); saver = document.getElementById('saver'); dim = document.getElementById('dim');
    W.saver = true; W.page = 'home'; W.hist = []; shown = null; changing = false; full = 0; pane = null;
    fit(); draw(); light(true); change(Q.get('show'));
  }
  let hadChannels = 0;
  Store.onChange(() => {
    if (Store.cloud() && !Store.signedIn()) { if (running) start(); return; }
    if (!running) return;
    if (isPhone) return phone();
    draw();
    saver.querySelectorAll('[data-due]').forEach((e) => { e.textContent = due() || '\u00a0'; });
    saver.querySelectorAll('.xo').forEach((e) => { e.textContent = mark(today()); });
    // A new note goes up straight away.
    const n = Store.all('note').find((i) => Date.now() - i.data.at < 120000 && !seenAt(i.id));
    if (n && W.saver && !black() && part() !== 'night' && !conf().off.note) change('note');
    if (Feeds.channels().length !== hadChannels) { hadChannels = Feeds.channels().length; if (hadChannels) Feeds.prepare('arena'); }
  });
  window.App = { pictureReady(k) { if (running && !isPhone && (W.saver || W.page === 'home') && !black() && shown && shown.kind === 'loading') change(k); }, refresh() { if (running && !isPhone) { if (W.page === 'home' || W.page === 'weather') draw(); saver.querySelectorAll('[data-temp]').forEach((e) => { e.textContent = temp(); }); } }, mark, swap, part };
  addEventListener('resize', fit);
  start(); Feeds.weather(); Store.sync();
  setInterval(() => { if (running) isPhone ? beatMinute() : tickWall(); }, 1000);
  if (location.protocol.indexOf('http') === 0) { setTimeout(newer, 4000); setInterval(newer, 15 * 60000); if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); }
})();
