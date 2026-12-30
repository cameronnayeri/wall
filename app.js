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
  const DEF = { off: {}, every: 10, morning: 7.5, day: 11, evening: 18, night: 3 };
  const conf = () => {
    const d = Object.assign({}, (Store.get('settings') || { data: {} }).data);
    // Times saved before the hours changed (no more black, dim from 3 to 7:30) no longer count.
    if (d.v !== 2) { delete d.morning; delete d.night; }
    return Object.assign({}, DEF, d);
  };
  const SHOW = [['met', 'The Met'], ['arena', 'Are.na'], ['booth', 'Photo booth'], ['memory', 'Memories'], ['pattern', 'Moving patterns'], ['note', 'Notes'], ['count', 'Counts']];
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
    Store.all('todo').forEach((i) => { if (i.data.done ? i.data.done === t : i.data.date && i.data.date <= t) out.push({ id: i.id, text: i.data.text, on: !!i.data.done, at: i.data.made || 0 }); });
    Store.all('reminder').forEach((i) => { if (i.data.last === t || (i.data.next && i.data.next <= t)) out.push({ id: i.id, text: i.data.text, on: i.data.last === t, at: 0 }); });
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
  const row = (i) => '<button class="t' + (i.on ? ' on' : '') + '" data-act="tick" data-id="' + esc(i.id) + '" aria-pressed="' + !!i.on + '"><i></i><span>' + esc(i.text) + '</span></button>';
  const shop = () => Store.all('shop').map((i) => ({ id: i.id, text: i.data.text, on: !!i.data.done, at: i.data.made || 0 })).sort((a, b) => a.on - b.on || a.at - b.at);
  const temp = () => { const w = Feeds.now(); return w ? w.temp : ''; };
  const offline = () => { const s = Store.status(); return s.cloud && s.signedIn && s.failing && Date.now() - s.lastOk > 90000; };
  const mic = () => Store.cloud() ? btn('speak', '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>', 'mic', ' aria-label="Speak"') : '';
  function monthGrid(first, sel) {
    const d = date(first), lead = (d.getDay() + 6) % 7, m = first.slice(0, 7), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), n = Math.ceil((lead + days) / 7) * 7;
    let h = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => '<span class="g s">' + x + '</span>').join('');
    for (let i = 0; i < n; i++) {
      const k = add(first, i - lead);
      h += '<button data-act="day" data-day="' + k + '" class="' + (k.slice(0, 7) !== m ? 'out ' : '') + (on(k).length ? 'has ' : '') + (k === today() ? 'now ' : '') + (k === sel ? 'sel' : '') + '"><b>' + date(k).getDate() + '</b>' + xo(k) + '</button>';
    }
    return '<div class="month">' + h + '</div>';
  }
  const evTime = () => { let o = '<option value="">No time</option>'; for (let i = 0; i < 48; i++) { const h = (i + 12) % 48, t = p2(Math.floor(h / 2)) + ':' + (h % 2 ? '30' : '00'); o += '<option value="' + t + '">' + time(t) + (h < 24 ? ' am' : ' pm') + '</option>'; } return o; };

  // ==================================================== the wall
  const W = { page: 'home', q: {}, saver: true, hist: [] };
  let main, saver, dim, touched = 0, woke = 0, slept = 0, shown = null, changing = false, full = 0;

  const NAV = [['home', 'Home'], ['todo', 'To do'], ['shopping', 'Shopping'], ['week', 'Calendar'], ['weather', 'Weather'], ['pictures', 'Pictures'], ['settings', 'Settings']];
  const nav = (cur) => '<div class="nav">' + NAV.map((n) => go(n[0], n[1], n[0] === cur ? 'on' : '')).join('') + '</div>';
  const head = (t, right) => '<div class="head"><h1>' + t + '</h1><div>' + (right || '') + '</div></div>';
  const page = (h) => '<div class="page">' + h + '</div>';
  const rows = (a) => '<div class="rows">' + a.map((r) => '<span>' + r[0] + '</span><span>' + r[1] + '</span>').join('') + '</div>';

  const PAGES = {
    home() {
      const t = today(), w = Feeds.now(), first = t.slice(0, 7) + '-01', off = offline(), grid = monthGrid(first, ''), past = clock24();
      // Today: what is happening, then what needs doing.
      const now = events(t, t).map((e) => '<button class="t e' + (e.data.time && e.data.time < past ? ' g' : '') + '" data-act="go" data-to="event?id=' + esc(e.id) + '"><span>' + esc(e.data.text) + '</span><em>' + (time(e.data.time) || 'All day') + '</em></button>').concat(todays().map(row));
      // The seven days after today: events, to-dos and reminders together.
      const week = [];
      for (let i = 1; i <= 7; i++) { const k = add(t, i); on(k).forEach((e, n) => week.push('<button data-act="' + (e.id ? 'go" data-to="event?id=' + esc(e.id) : 'day" data-day="' + k) + '"><span class="g">' + (n ? '' : i === 1 ? 'Tomorrow' : i === 7 ? 'Next ' + DAY[date(k).getDay()].slice(0, 3) : DAY[date(k).getDay()]) + '</span><span>' + esc(e.text) + '</span><span class="g">' + e.time + '</span></button>')); }
      // Show as much of both as the screen has room for.
      const room = 460 + (6 - (grid.split('<button').length - 1) / 7) * 48 - (off ? 100 : 0);
      let a = now.length, b = week.length;
      while (a * 48 + (a < now.length ? 38 : 0) + b * 38 + (b < week.length ? 38 : 0) > room) { if (a * 48 >= b * 38) a--; else b--; }
      const day = (l, k) => { const d = w && w.days.find((x) => x.date === k); return '<span>' + l + '</span>' + (d ? '<span>' + d.hi + '°</span><span>' + d.lo + '°</span><span>' + esc(d.wet || '') + '</span>' : '<span class="g">–</span><span class="g">–</span><span class="g">–</span>'); }, real = key(new Date());
      return '<div class="home"><button class="pic" data-act="full" aria-label="See this picture whole"></button>' + mic() + '<div class="side"><div><div class="top"><h1 class="clock" data-clock>' + clock() + '</h1><button class="clock" data-act="go" data-to="weather" aria-label="Weather">' + (w ? w.temp : '') + '</button></div><div class="top"><span>' + DAY[date(t).getDay()] + ', ' + MON[date(t).getMonth()] + ' ' + date(t).getDate() + ' &nbsp;' + xo(t) + '</span><span class="g">' + (w ? esc(w.word) : '') + '</span></div></div>' +
        (off ? '<p>No internet since ' + clock(new Date(Store.status().lastOk)) + '<br><span class="g">Lists still work and will catch up.</span></p>' : '') +
        '<div class="fore"><span class="s g"></span><span class="s g">High</span><span class="s g">Low</span><span class="s g">Rain or snow</span>' + day('Today', real) + day('Tomorrow', add(real, 1)) + '</div>' +
        '<div><h2 class="s g">Today</h2>' + (now.length ? now.slice(0, a).join('') + (a < now.length ? go('todo', (now.length - a) + ' more today', 'g') : '') : '<p>Nothing today</p>') + '</div>' +
        '<div class="ahead"><h2 class="s g">Next 7 days</h2>' + (week.length ? week.slice(0, b).join('') + (b < week.length ? go('week', (week.length - b) + ' more this week', 'g') : '') : '<p>Nothing coming up</p>') + '</div>' +
        '<div class="cal">' + go('month', MON[date(first).getMonth()], 's g') + grid + '</div><div class="nav">' + NAV.slice(1).map((n) => go(n[0], n[1])).join('') + '</div></div></div>';
    },
    todo() {
      const l = todays(), t = today(), later = Store.all('todo').filter((i) => !i.data.done && (!i.data.date || i.data.date > t)).sort((a, b) => (a.data.date || '9').localeCompare(b.data.date || '9')).slice(0, 5);
      return page(head('Today', go('add?kind=todo', 'Add')) + '<div class="in col">' + (l.length ? l.slice(0, 9).map(row).join('') : '<p class="none">Nothing to do</p>') + '</div>' +
        rows(later.map((i) => [i.data.date ? near(i.data.date) : 'Some time', esc(i.data.text)])) + '<div class="in acts g">' + go('reminders', 'Reminders') + go('counts', 'Counts') + '</div>' + nav('todo'));
    },
    shopping() {
      const l = shop();
      return page(head('Shopping', go('add?kind=shop', 'Add')) + '<div class="in col" style="min-height:832px">' + (l.length ? l.slice(0, 13).map(row).join('') : '<p class="none">Nothing to buy</p>') + '</div>' + nav('shopping'));
    },
    week() {
      let h = '';
      for (let i = 0; i < 7; i++) {
        const k = add(today(), i), l = on(k);
        h += '<span>' + date(k).getDate() + xo(k) + '</span><span class="g">' + DAY[date(k).getDay()].slice(0, 3) + '</span><span>' + (l.length ? l.map((e) => e.id ? btn('go', esc(e.text), '', ' data-to="event?id=' + e.id + '"') : esc(e.text)).join('<br>') : '<span class="g">Free</span>') + '</span><span class="g r">' + l.map((e) => e.time).join('<br>') + '</span>';
      }
      const after = events(add(today(), 7), add(today(), 60)).slice(0, 2);
      return page(head('This week', btn('swap', 'Swap x and o', 'g') + go('month', 'Month', 'g') + go('add?kind=event', 'Add')) + '<div class="week">' + h + '</div>' + (after.length ? rows(after.map((e, i) => [i ? '' : 'After that', esc(e.data.text) + ', ' + near(e.data.date)])) : '<span></span>') + nav('week'));
    },
    month(q) {
      const first = q.m || today().slice(0, 7) + '-01', sel = q.day || '', l = sel ? on(sel).map((e) => [e.time || near(sel), e]) : events(first.slice(0, 7) === today().slice(0, 7) ? today() : first, add(months(first, 1), 6)).slice(0, 4).map((e) => [near(e.data.date), { id: e.id, text: e.data.text + (e.data.time ? ', ' + time(e.data.time) : '') }]);
      return page(head(MON[date(first).getMonth()], btn('swap', 'Swap x and o', 'g') + btn('month', '&lt;', 'g', ' data-n="-1" aria-label="Month before"') + btn('month', '&gt;', 'g', ' data-n="1" aria-label="Month after"') + go('week', 'Week', 'g')) + monthGrid(first, sel) +
        '<div style="min-height:220px">' + (l.length ? rows(l.slice(0, 4).map((r) => [r[0], r[1].id ? btn('go', esc(r[1].text), '', ' data-to="event?id=' + r[1].id + '"') : esc(r[1].text)])) : sel ? rows([[near(sel), '<span class="g">Free</span>']]) : '') + '</div><div class="in acts">' + go('add?kind=event' + (sel ? '&day=' + sel : ''), 'Add' + (sel ? ' to ' + (near(sel) === 'Today' || near(sel) === 'Tomorrow' ? near(sel).toLowerCase() : near(sel)) : '')) + '</div>' + nav('week'));
    },
    event(q) {
      const e = Store.get(q.id);
      if (!e) return PAGES.week();
      const d = date(e.data.date);
      return page(head(esc(e.data.text), btn('back', 'Back', 'g')) + rows([['When', DAY[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate() + ' &nbsp;' + xo(e.data.date) + (e.data.time ? '<br>' + time(e.data.time) : '')]].concat(e.data.where ? [['Where', esc(e.data.where)]] : [])) + '<div class="in acts">' + go('add?edit=' + e.id, 'Change') + btn('remove', 'Remove', 'g', ' data-id="' + e.id + '" data-to="week"') + '</div>' + nav('week'));
    },
    reminders() {
      const l = Store.all('reminder').filter((r) => r.data.next).sort((a, b) => a.data.next.localeCompare(b.data.next)).slice(0, 14);
      return page(head('Reminders', btn('back', 'Back', 'g') + go('add?kind=reminder', 'Add')) + '<div style="min-height:900px">' + (l.length ? rows(l.map((r) => [near(r.data.next), btn('go', esc(r.data.text) + (r.data.every !== 'once' ? ' <span class="g">' + EVERY.find((e) => e[0] === r.data.every)[1].toLowerCase() + '</span>' : ''), '', ' data-to="reminder?id=' + r.id + '"')])) : '<p class="in none">No reminders</p>') + '</div>' + nav('todo'));
    },
    reminder(q) {
      const r = Store.get(q.id);
      if (!r) return PAGES.reminders();
      return page(head(esc(r.data.text), btn('back', 'Back', 'g')) + rows([['Next', r.data.next ? near(r.data.next) : 'Done'], ['Repeats', EVERY.find((e) => e[0] === r.data.every)[1]]]) + '<div class="in acts">' + go('add?edit=' + r.id, 'Change') + btn('remove', 'Remove', 'g', ' data-id="' + r.id + '" data-to="reminders"') + '</div>' + nav('todo'));
    },
    counts() {
      const c = counts().slice(0, 5);
      return page(head('Counts', btn('back', 'Back', 'g')) + (c.length ? '<div class="counts">' + c.map((x) => '<span>' + x.n + '</span><span>' + esc(x.text) + '<br><span class="g">' + x.tail + '</span></span>').join('') + '</div>' : '<p class="in none">Check things off a few times and they add up here.</p>') + '<span></span>' + nav('todo'));
    },
    weather() {
      const w = Feeds.now();
      if (!w) return page(head('Weather') + '<p class="none">No forecast right now</p><span></span>' + nav('weather'));
      const hs = [0, 2, 4, 6, 8, 10, 12].map((i) => w.hours[i]).filter(Boolean);
      return page(head('Weather') + '<div><p class="big">' + w.temp + '</p><p style="margin-top:36px">' + esc(w.word) + ', feels like ' + w.feels + '<br><span class="g">' + esc(w.more || w.next || 'Nothing on the way') + '</span></p></div><div class="seven">' + hs.map((h, i) => '<span class="g">' + (i ? h.h % 12 || 12 : 'Now') + '</span>').join('') + hs.map((h) => '<span>' + h.temp + '°</span>').join('') + '</div><div class="three">' +
        w.days.filter((d) => d.date > today()).slice(0, 4).map((d) => '<span>' + DAY[date(d.date).getDay()] + '</span><span class="g">' + Feeds.words(d.code) + '</span><span>' + d.hi + '° ' + d.lo + '°</span>').join('') + '</div>' + nav('weather'));
    },
    pictures() {
      const l = ls.get('shown', []).filter((p) => { if (/^own-/.test(p.id)) return false; const x = Store.get('pic-' + p.id); return !(x && x.data.hide); }).slice(0, 9);
      return page(head('Pictures', '<span class="g">Shown lately</span>') + '<div class="tiles" style="min-height:990px;align-content:start">' + l.map((p) => btn('go', '<div><img alt="" ' + (p.photo ? 'data-photo="' + p.photo + '"' : 'src="' + esc(p.small || p.src) + '"') + '></div><span class="s">' + esc(p.from) + '</span>', '', ' data-to="picture?id=' + encodeURIComponent(p.id) + '"')).join('') + (l.length ? '' : '<p class="none">Nothing yet</p>') + '</div>' + nav('pictures'));
    },
    picture(q) {
      const p = ls.get('shown', []).find((x) => x.id === q.id);
      if (!p) return PAGES.pictures();
      const k = Store.get('pic-' + p.id), info = [['Artist', p.artist], ['Title', p.title], ['Made', [p.made, p.medium].filter(Boolean).join(', ')], ['From', p.from + (p.channel ? ', ' + p.channel : '')]].filter((r) => r[1]).map((r) => [r[0], esc(String(r[1]).slice(0, 110))]);
      return page('<div class="shot"><img alt="" ' + (p.photo ? 'data-photo="' + p.photo + '"' : 'src="' + esc(p.src) + '"') + '></div>' + rows(info) + '<div class="in acts">' + (p.photo ? '' : btn('keep', k && k.data.keep ? 'Kept' : 'Keep', '', ' data-id="' + esc(p.id) + '"') + btn('hide', 'Never show again', 'g', ' data-id="' + esc(p.id) + '"')) + btn('back', 'Back', 'g') + '</div>' + nav('pictures'));
    },
    note(q) {
      const n = Store.get(q.id);
      if (!n) return PAGES.home();
      return page('<p class="note' + (n.data.text.length > 60 ? ' long' : '') + '">' + esc(n.data.text) + '</p><div class="acts">' + btn('remove', 'Take it down', '', ' data-id="' + n.id + '" data-to="home"') + go('home', 'Leave it up', 'g') + '</div>');
    },
    add(q) {
      const KIND = [['todo', 'To do'], ['shop', 'Shopping'], ['event', 'Calendar'], ['reminder', 'Reminder'], ['note', 'Note']], line = (l, a, v) => '<span class="g">' + l + '</span>' + btn(a, '&lt;', '', ' data-n="-1" aria-label="' + l + ' before"') + '<span>' + v + '</span>' + btn(a, '&gt;', '', ' data-n="1" aria-label="' + l + ' after"');
      const o = q.kind === 'event' ? line('Day', 'k-day', near(q.day) + ' &nbsp;' + xo(q.day)) + line('Time', 'k-time', q.time ? time(q.time) + (q.time < '12' ? ' am' : ' pm') : 'No time') :
        q.kind === 'reminder' ? line('First', 'k-day', near(q.day)) + line('Repeats', 'k-every', EVERY.find((e) => e[0] === q.every)[1]) : q.kind === 'todo' ? line('Day', 'k-when', q.day ? near(q.day) : 'Some time') : '';
      const keys = (s) => '<div>' + s.split('').map((c) => btn('key', esc(c), '', ' data-k="' + esc(c) + '"')).join('') + '</div>';
      return page(head(q.edit ? 'Change' : 'Add', btn('back', 'Cancel', 'g')) + (q.edit ? '' : '<div class="kinds">' + KIND.map((k) => btn('kind', k[1], k[0] === q.kind ? 'on' : '', ' data-k="' + k[0] + '"')).join('') + '</div>') +
        '<p class="typed' + (q.text.length > 26 ? ' long' : '') + '">' + esc(q.text) + '<u></u></p><div class="opts">' + o + '</div><div class="keys">' + (q.num ? keys('1234567890') + keys('-:;()$&@') + keys(".,?!'\"/") : keys('qwertyuiop') + keys('asdfghjkl') + keys('zxcvbnm')) +
        '<div class="low">' + btn('del', 'Delete', 'g') + btn('num', q.num ? 'abc' : '123', 'g') + btn('key', 'Space', 'g', ' data-k=" "') + btn('done', q.edit ? 'Save' : 'Add') + '</div></div>');
    },
    settings() {
      const c = conf(), s = Store.status(), st = !s.cloud ? 'Only on this device' : !s.signedIn ? 'Signed out' : s.failing ? 'No connection' : s.waiting ? 'Saving' : 'Up to date';
      const time = (n, l) => '<div class="step"><span class="g">' + (n === 'morning' ? 'Brightness' : '') + '</span><span>' + l + ' <span class="g">&nbsp;' + hour(c[n]) + '</span></span>' + btn('hour', '−', '', ' data-k="' + n + '" data-n="-0.5" aria-label="Earlier"') + btn('hour', '+', '', ' data-k="' + n + '" data-n="0.5" aria-label="Later"') + '</div>';
      return page(head('Settings', btn('sleep', 'Sleep now')) + '<div class="set"><span class="g" style="padding-top:7px">Show</span><div class="col">' + SHOW.map((x) => btn('show', '<span>' + x[1] + '</span><span>' + (c.off[x[0]] ? 'Off' : 'On') + '</span>', 'w' + (c.off[x[0]] ? ' g' : ''), ' data-k="' + x[0] + '"')).join('') + '</div></div><div class="step"><span class="g">Change every</span><span>' + c.every + ' minutes</span>' + btn('every', '−', '', ' data-n="-5" aria-label="Fewer minutes"') + btn('every', '+', '', ' data-n="5" aria-label="More minutes"') + '</div><div>' +
        time('morning', 'Morning, soft') + time('day', 'Day, full') + time('evening', 'Evening, dim') + time('night', 'Night, very dim') + '</div>' + rows([['Saved', st], ['The Met', Feeds.state('met')], ['Are.na', Feeds.state('arena')]]) + nav('settings'));
    }
  };

  function to(where, back) {
    const a = where.split('?'), q = {};
    new URLSearchParams(a[1] || '').forEach((v, k) => { q[k] = v; });
    if (!back && a[0] !== 'home') W.hist.push([W.page, W.q]); else if (a[0] === 'home') W.hist = [];
    if (a[0] === 'add') {
      const old = q.edit && Store.get(q.edit);
      if (old) { q.kind = old.kind; q.text = old.data.text; q.day = old.data.date || old.data.next || today(); q.time = old.data.time || ''; q.every = old.data.every || 'once'; }
      q.kind = q.kind || 'todo'; q.text = q.text || ''; q.day = q.day || today(); q.time = q.time || ''; q.every = q.every || 'once';
    }
    W.page = a[0]; W.q = q; draw();
  }
  function back() { const h = W.hist.pop(); W.page = h ? h[0] : 'home'; W.q = h ? h[1] : {}; draw(); }
  function photos(el) { el.querySelectorAll('img[data-photo]').forEach((i) => Store.photoUrl(i.dataset.photo).then((u) => { i.src = u; }, () => {})); }
  // The picture column on Home. It is kept between redraws so nothing flickers.
  let pane = null, gotPicture = false;
  const clear = (el) => { el.querySelectorAll('canvas').forEach((c) => { c.width = c.height = 0; }); el.remove(); };
  function setPane(s) {
    const was = pane, box = main.querySelector('.home .pic');
    pane = document.createElement('div'); pane.className = 'pane';
    if (s.strip) pane.appendChild(s.strip); else pane.innerHTML = s.pane || '';
    if (box) { pane.style.opacity = 0; box.appendChild(pane); pane.offsetWidth; pane.style.opacity = 1; }
    if (was) setTimeout(() => clear(was), 1600);
    const c = pane.querySelector('.pat'); if (c) pattern(c, () => W.page === 'home' && !saver.classList.contains('on'));
  }
  function draw() {
    if (isPhone) return phone();
    main.innerHTML = (PAGES[W.page] || PAGES.home)(W.q);
    photos(main);
    const pic = main.querySelector('.home .pic');
    if (pic && pane) { pane.style.opacity = 1; pic.appendChild(pane); }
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
    met: { can: () => Feeds.ready('met'), make: () => art('met') },
    arena: { can: () => Feeds.channels().length > 0 && Feeds.ready('arena'), make: () => art('arena') },
    booth: {
      can: () => groups('booth').length > 0,
      async make() {
        const g = oldest(groups('booth'), (x) => x[0].id), u = [];
        ls.set('seen.' + g[0].id, Date.now());
        for (const p of g.slice(0, 4)) u.push(await Store.photoUrl(p.id));
        showing({ id: 'photo-' + g[0].id, photo: g[0].id, from: 'Photo booth', title: g[0].data.taken ? ago(g[0].data.taken) : '' });
        return { pane: '<div class="frames">' + u.map((x) => '<img alt="" src="' + x + '">').join('') + '</div>', html: '<div class="find"><p class="s g">Photo booth' + (g[0].data.taken ? '<br>' + ago(g[0].data.taken) : '') + '</p><div class="strip' + (u.length === 1 ? ' one' : '') + '">' + u.map((x) => '<img alt="" src="' + x + '">').join('') + '</div></div>' };
      }
    },
    memory: {
      can: () => groups('memory').length > 0,
      async make() {
        const all = groups('memory').map((g) => g[0]), t = today(), same = all.filter((p) => p.data.taken && p.data.taken.slice(5) === t.slice(5) && p.data.taken < t && Date.now() - seenAt(p.id) > 3 * 3600000), p = oldest(same.length ? same : all, (x) => x.id);
        ls.set('seen.' + p.id, Date.now());
        const u = await Store.photoUrl(p.id);
        showing({ id: 'photo-' + p.id, photo: p.id, from: 'Memory', title: p.data.taken ? ago(p.data.taken) : '' });
        return { pane: '<div class="frames"><img alt="" src="' + u + '"></div>', html: '<div class="full"><img alt="" src="' + u + '"><p class="s g">' + (p.data.taken ? ago(p.data.taken) : '&nbsp;') + '</p></div>' };
      }
    },
    pattern: { can: () => true, make: async () => ({ pane: '<canvas class="pat" width="800" height="2732"></canvas>', html: '<canvas class="pat" width="1824" height="2016" style="width:912px;height:1008px"></canvas>', after: (d) => pattern(d.querySelector('.pat'), () => saver.classList.contains('on')) }) },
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
    gotPicture = true; showing(g.pic);
    const p = g.pic, c = g.canvas;
    // Too small or too wide to crop well: the column shows it whole instead.
    let strip = g.strip;
    if (!strip) { strip = document.createElement('canvas'); const f = Math.min(1, 800 / c.width, 2732 / c.height); strip.width = Math.round(c.width * f); strip.height = Math.round(c.height * f); const x = strip.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, strip.width, strip.height); strip.className = 'whole'; }
    if (kind === 'arena') return { html: '<div class="find"><p class="s g">Are.na<br>' + esc(p.channel || '') + '</p><div data-canvas></div></div>', id: p.id, canvas: c, strip };
    const f = Math.min(912 / c.width, 1010 / c.height); c.style.width = Math.round(c.width * f) + 'px';
    return { html: '<div class="art"><div data-canvas></div><p class="s g">' + esc([p.artist, p.title, p.made].filter(Boolean).join(', ').slice(0, 170)) + '</p></div>', id: p.id, canvas: c, strip };
  }
  function lines(c, t) {
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath();
    for (let j = 0; j * 96 < c.height; j++) for (let i = 0; i * 96 < c.width; i++) {
      const x = 48 + i * 96, y = 48 + j * 96, a = Math.sin(i * 0.31 + t) * 1.5 + Math.cos(j * 0.27 - t * 0.7) * 1.5 + Math.sin((i + j) * 0.14 + t * 0.4), dx = Math.cos(a) * 38, dy = Math.sin(a) * 38;
      g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy);
    }
    g.stroke();
  }
  function pattern(c, seen) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = Math.random() * 100, last = 0;
    lines(c, t);
    const loop = (now) => {
      if (!c.isConnected && last) return;
      if (seen() && !document.hidden && now - last > 64) { t += Math.min(0.012, (now - last) / 5500 || 0); last = now; lines(c, t); }
      requestAnimationFrame(loop);
    };
    if (!still) requestAnimationFrame(loop);
  }

  const wantPictures = () => ['met', 'arena'].forEach((k) => { if (!conf().off[k] && (k === 'met' || Feeds.channels().length)) Feeds.prepare(k); });
  async function change(only) {
    if (changing) return;
    changing = true;
    try {
      const off = conf().off, night = part() === 'night' || part() === 'black';
      wantPictures();
      const kinds = SHOW.map((s) => s[0]).filter((k) => !off[k] && SAVERS[k].can() && (!night || ['met', 'arena', 'pattern'].indexOf(k) >= 0));
      // Drawn at random. Pictures come up most, and the other screens never twice in a row.
      const LIKELY = { met: 5, arena: 5, booth: 2, memory: 2 }, bag = [];
      kinds.forEach((k) => { if (!shown || k !== shown.kind || k === 'met' || k === 'arena') for (let i = 0; i < (LIKELY[k] || 1); i++) bag.push(k); });
      for (let n = 0; n < 6; n++) {
        const k = only || (n === 5 || !bag.length ? 'pattern' : bag[Math.floor(Math.random() * bag.length)]);
        try {
          const s = await SAVERS[k].make();
          shown = { kind: k, at: Date.now(), open: s.open, night, id: s.id };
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
          setPane(s);
          break;
        } catch (e) { if (only) break; }
      }
    } finally { changing = false; }
  }

  function rest() { W.saver = true; W.page = 'home'; W.q = {}; W.hist = []; full = 0; draw(); light(); }
  function wake(where) { W.saver = false; touched = Date.now(); woke = Date.now(); slept = 0; full = 0; if (where) to(where); else to('home'); light(true); }
  const black = () => !!slept || part() === 'black';
  function light(fast) {
    const p = part(), v = W.saver ? (black() ? 1 : { morning: 0.2, day: 0, evening: 0.4, night: 0.82 }[p]) : { morning: 0.1, day: 0, evening: 0.4, night: 0.62, black: 0.72 }[p];
    // At rest the wall stays on Home. The big idle screen is for the night, or for a tap on the picture.
    saver.classList.toggle('on', W.saver && (!!full || p === 'night' || black()));
    dim.classList.toggle('fast', !!fast); dim.style.opacity = v;
  }
  let lastMin = '', lastDay = '', code = null;
  async function newer() {
    // When a new version is online, load it, but only while nobody is using the wall.
    try {
      const t = (await Promise.all(['index.html', 'app.css', 'app.js', 'store.js', 'feeds.js', 'voice.js', 'config.js'].map((f) => fetch(f, { cache: 'no-store' }).then((r) => { if (!r.ok) throw 0; return r.text(); })))).join('');
      if (code !== null && t !== code) { if (!Voice.busy() && (isPhone ? document.hidden : W.saver)) location.reload(); return; }
      code = t;
    } catch (e) {}
  }
  function beatMinute() {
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
  const P = { tab: 'today', m: '', day: '', msg: '', busy: false };
  const TABS = [['today', 'Today'], ['shopping', 'Shopping'], ['calendar', 'Calendar'], ['wall', 'Wall'], ['more', 'More']];
  const PHONE = {
    today() {
      const l = todays(), t = today(), later = Store.all('todo').filter((i) => !i.data.done && (!i.data.date || i.data.date > t)).sort((a, b) => (a.data.date || '9').localeCompare(b.data.date || '9')), d = date(t);
      return '<div class="top"><h1>' + DAY[d.getDay()] + ' ' + d.getDate() + ' ' + xo(t) + '</h1>' + btn('swap', 'Swap', '', ' aria-label="Swap x and o"') + '</div><main>' + (l.map(line).join('') || '<p class="none">Nothing to do today</p>') + form('todo', 'Add something to do', 'Take out the trash', '<select name="when" aria-label="Day"><option value="0">Today</option><option value="1">Tomorrow</option><option value="">Some time</option></select>') +
        (later.length ? '<h2>Later</h2>' + later.map((i) => '<div class="ev"><span class="g">' + (i.data.date ? near(i.data.date).slice(0, 9) : '') + '</span><span>' + esc(i.data.text) + '</span>' + x(i.id) + '</div>').join('') : '') + '</main>';
    },
    shopping() { return '<div class="top"><h1>Shopping</h1></div><main>' + (shop().map(line).join('') || '<p class="none">Nothing to buy</p>') + form('shop', 'Add to shopping', 'Oat milk', '') + '</main>'; },
    calendar() {
      const first = P.m || today().slice(0, 7) + '-01', sel = P.day || today(), l = on(sel);
      return '<div class="top"><h1>' + MON[date(first).getMonth()] + '</h1><span>' + btn('month', '&lt;', 'x', ' data-n="-1" aria-label="Month before"') + btn('month', '&gt;', 'x', ' data-n="1" aria-label="Month after"') + '</span></div><main>' + monthGrid(first, sel) +
        btn('swap', '<span>Swap x and o</span><span class="g">Today is ' + mark(today()) + '</span>', 'swap') + '<h2>' + near(sel) + '</h2>' + (l.map((e) => '<div class="ev"><span class="g">' + e.time + '</span><span>' + esc(e.text) + '</span>' + (e.id ? x(e.id) : '<span></span>') + '</div>').join('') || '<p class="none">Free</p>') +
        form('event', 'Add to ' + (near(sel) === 'Today' ? 'today' : near(sel) === 'Tomorrow' ? 'tomorrow' : near(sel)), 'Dentist', '<select name="time" aria-label="Time">' + evTime() + '</select><input name="where" aria-label="Where" placeholder="Where, if it matters" autocomplete="off">') + '</main>';
    },
    wall() {
      const n = Store.all('note').sort((a, b) => b.data.at - a.data.at), ph = Store.all('photo').sort((a, b) => b.edited_at - a.edited_at).slice(0, 30);
      return '<div class="top"><h1>On the wall</h1></div><main>' + form('note', 'Leave a note', 'There is soup in the fridge', '') + n.map((i) => '<div class="line"><span style="flex:1">' + esc(i.data.text) + '</span>' + x(i.id) + '</div>').join('') +
        '<h2>Photos</h2>' + btn('pickphoto', 'Add memories', 'go', ' data-k="memory"') + btn('pickphoto', 'Add a photo booth strip', 'go', ' data-k="booth"') + '<p class="msg">For a strip, pick one photo of the whole strip, or its four frames in order.</p>' + (P.msg ? '<p class="msg" role="status">' + esc(P.msg) + '</p>' : '') +
        '<div class="shots" style="margin-top:16px">' + ph.map((p) => btn('photo', '<img alt="" data-photo="' + p.id + '">', '', ' data-id="' + p.id + '" aria-label="Remove this photo"')).join('') + '</div></main>';
    },
    more() {
      const r = Store.all('reminder').filter((i) => i.data.next).sort((a, b) => a.data.next.localeCompare(b.data.next)), c = Feeds.channels(), s = Store.status();
      return '<div class="top"><h1>More</h1></div><main><h2 style="margin-top:0">Reminders</h2>' + r.map((i) => '<div class="ev"><span class="g">' + near(i.data.next).slice(0, 9) + '</span><span>' + esc(i.data.text) + '</span>' + x(i.id) + '</div>').join('') + form('reminder', 'Add a reminder', 'Water filter', '<select name="every" aria-label="Repeats">' + EVERY.map((e) => '<option value="' + e[0] + '">' + e[1] + '</option>').join('') + '</select><input name="first" type="date" aria-label="First day" value="' + today() + '">') +
        '<h2>Are.na channels</h2>' + c.map((i, n) => '<div class="line"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(i) + '</span>' + btn('unchannel', 'Remove', 'x', ' data-n="' + n + '"') + '</div>').join('') + form('arena', 'Paste a link to a public channel', 'are.na/name/channel', '') + (P.msg ? '<p class="msg" role="status">' + esc(P.msg) + '</p>' : '') +
        '<h2>Saved</h2><p>' + (!s.cloud ? 'Only on this phone. Add your Supabase details to config.js to share with the wall.' : s.failing ? 'No connection. Changes are kept and will be sent.' : s.waiting ? 'Saving' : 'Up to date') + '</p>' + (s.signedIn ? btn('signout', 'Sign out', 'go g') : '') + '</main>';
    }
  };
  const x = (id) => btn('remove', 'Remove', 'x', ' data-id="' + id + '"');
  const line = (i) => '<div class="line">' + row(i) + (Store.get(i.id).kind === 'reminder' ? '' : x(i.id)) + '</div>';
  const form = (kind, label, hint, more) => '<form data-kind="' + kind + '"><label for="f-' + kind + '">' + label + '</label><input id="f-' + kind + '" name="text" placeholder="' + hint + '" autocomplete="off" maxlength="200" enterkeyhint="done">' + more + '<button class="go">Add</button></form>';
  let waiting = false;
  function phone() {
    const a = document.activeElement;
    // Never redraw under someone's typing.
    if (a && /INPUT|SELECT/.test(a.tagName) && root.contains(a)) { waiting = true; return; }
    waiting = false;
    const m = root.querySelector('main'), y = m && m.dataset.tab === P.tab ? m.scrollTop : 0, keepText = {};
    root.querySelectorAll('form').forEach((f) => { keepText[f.dataset.kind] = [].map.call(f.elements, (e) => e.value); });
    root.innerHTML = '<div class="phone">' + PHONE[P.tab]() + mic() + '<nav>' + TABS.map((t) => btn('tab', t[1], t[0] === P.tab ? 'on' : '', ' data-k="' + t[0] + '"')).join('') + '</nav></div><input id="file" type="file" accept="image/jpeg,image/png" multiple hidden>';
    const n = root.querySelector('main'); n.dataset.tab = P.tab; n.scrollTop = y;
    root.querySelectorAll('form').forEach((f) => (keepText[f.dataset.kind] || []).forEach((v, i) => { const e = f.elements[i]; if (e && e.tagName !== 'BUTTON' && v) e.value = v; }));
    photos(root);
    root.querySelector('#file').addEventListener('change', addPhotos);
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

  // ==================================================== what buttons do
  const ACT = {
    go: (d) => to(d.to), back, swap,
    full() { W.saver = true; full = Date.now(); light(true); },
    tick: (d) => tick(d.id),
    remove(d) { Store.remove(d.id); if (!isPhone && d.to) { W.hist = []; to(d.to); W.hist = []; } },
    month(d) { if (isPhone) { P.m = months(P.m || today().slice(0, 7) + '-01', Number(d.n)); P.day = P.m; phone(); } else { W.q = { m: months(W.q.m || today().slice(0, 7) + '-01', Number(d.n)) }; draw(); } },
    day(d) { if (!isPhone && W.page === 'home') to('month?m=' + d.day.slice(0, 7) + '-01&day=' + d.day); else if (isPhone) { P.day = d.day; P.m = d.day.slice(0, 7) + '-01'; phone(); } else { W.q = { m: W.q.m, day: W.q.day === d.day ? '' : d.day }; draw(); } },
    keep(d) { const p = ls.get('shown', []).find((i) => i.id === d.id), k = Store.get('pic-' + d.id); Store.put('pic', { keep: !(k && k.data.keep), pic: p }, 'pic-' + d.id); },
    hide(d) { Store.put('pic', { hide: true, keep: false }, 'pic-' + d.id); if (shown && shown.id === d.id) shown.at = 0; back(); },
    show(d) { const off = Object.assign({}, conf().off); off[d.k] = !off[d.k]; Store.put('settings', { off }, 'settings'); },
    every(d) { Store.put('settings', { every: Math.max(5, Math.min(120, conf().every + Number(d.n))) }, 'settings'); },
    hour(d) { const c = conf(), o = { v: 2, morning: c.morning, night: c.night }; o[d.k] = (c[d.k] + Number(d.n) + 24) % 24; Store.put('settings', o, 'settings'); light(true); },
    sleep() { slept = Date.now(); rest(); light(true); },
    kind(d) { W.q.kind = d.k; draw(); },
    key(d) { const q = W.q; if (q.text.length < 80 && !(d.k === ' ' && (!q.text || / $/.test(q.text)))) q.text += q.text ? d.k : d.k.toUpperCase(); if (d.k === ' ') q.num = false; draw(); },
    num() { W.q.num = !W.q.num; draw(); },
    del() { W.q.text = W.q.text.slice(0, -1); draw(); },
    'k-day'(d) { const n = add(W.q.day, Number(d.n)); if (n >= today()) W.q.day = n; draw(); },
    'k-when'(d) { const o = [today(), add(today(), 1), add(today(), 2), add(today(), 3), add(today(), 4), add(today(), 5), add(today(), 6), '']; W.q.day = o[(Math.max(0, o.indexOf(W.q.day)) + Number(d.n) + o.length) % o.length]; draw(); },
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
      Store.put(q.kind, data, q.edit || undefined);
      W.hist = []; to({ todo: 'todo', shop: 'shopping', event: 'week', reminder: 'reminders', note: 'home' }[q.kind]); W.hist = [];
    },
    tab(d) { P.tab = d.k; P.msg = ''; if (d.k === 'calendar') { P.m = ''; P.day = ''; } phone(); },
    pickphoto(d) { photoKind = d.k; root.querySelector('#file').click(); },
    photo(d, el) { if (el.dataset.sure) Store.remove(d.id); else { el.dataset.sure = 1; el.innerHTML = '<span style="display:grid;place-items:center;height:100%;font-size:16px">Remove?</span>'; } },
    unchannel(d) { const s = Feeds.channels().slice(); s.splice(Number(d.n), 1); Store.put('arena', { slugs: s }, 'arena'); },
    signout() { Store.signOut(); },
    speak() {
      const s = root.querySelector('#stage');
      Voice.open({ phone: isPhone, into: isPhone ? document.body : s, before: isPhone ? null : dim, touch() { touched = Date.now(); }, esc, today, add, date, key, near, time, swap, tick, now: clock24,
        open: () => todays().filter((i) => !i.on).concat(shop().filter((i) => !i.on)), every: (k) => { const e = EVERY.find((x) => x[0] === k); return e && e[1]; } });
    }
  };
  root.addEventListener('click', (e) => {
    if (!running) return;
    const b = e.target.closest('[data-act]');
    if (!isPhone) {
      touched = Date.now();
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
    const day = P.day || today();
    f.reset(); f.elements.text.blur();
    if (k === 'arena') { const s = Feeds.slug(v.text), c = Feeds.channels(); P.msg = s ? '' : 'That does not look like a channel link'; if (s && c.indexOf(s) < 0) Store.put('arena', { slugs: c.concat(s) }, 'arena'); }
    else {
      const d = { text: v.text, made: Date.now() };
      if (k === 'todo') d.date = v.when === '' ? null : add(today(), Number(v.when));
      if (k === 'event') { d.date = day; d.time = v.time; d.where = v.where; }
      if (k === 'reminder') { d.every = v.every; d.next = v.first || today(); }
      if (k === 'note') d.at = Date.now();
      Store.put(k, d);
    }
    phone();
    // Lists are usually typed several at a time.
    if (k === 'shop' || k === 'todo') { const n = root.querySelector('form[data-kind=' + k + '] input'); if (n) n.focus(); }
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
      root.innerHTML = '<div class="phone sign"><form data-kind="sign"><h1>Wall</h1><label for="em">Email</label><input id="em" name="email" type="email" autocomplete="username" autocapitalize="off" required><label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" required><button class="go">Sign in</button><p class="msg" role="status"></p></form></div>';
      return;
    }
    running = true;
    if (isPhone) { phone(); return; }
    root.innerHTML = '<div id="stage"><div id="main"></div><div id="saver"></div><div id="dim"></div></div>';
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
  window.App = { pictureReady(k) { if (running && !isPhone && W.saver && !black() && shown && shown.kind === 'pattern' && !gotPicture) change(k); }, refresh() { if (running && !isPhone) { if (W.page === 'home' || W.page === 'weather') draw(); saver.querySelectorAll('[data-temp]').forEach((e) => { e.textContent = temp(); }); } }, mark, swap, part };
  addEventListener('resize', fit);
  start(); Feeds.weather(); Store.sync();
  setInterval(() => { if (running) isPhone ? beatMinute() : tickWall(); }, 1000);
  if (location.protocol.indexOf('http') === 0) { setTimeout(newer, 4000); setInterval(newer, 15 * 60000); if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); }
})();
