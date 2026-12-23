/* Screens and interaction. Calculations live in core.js. */
const $ = s => document.querySelector(s);
const ICON = {
  home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z', insights: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', plan: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8', more: 'M4 7h16M4 12h16M4 17h16',
  plus: 'M12 5v14M5 12h14', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4', moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  Transport: 'M5 16V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8zM5 11h14M8 16v3M16 16v3', Food: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 21V3c-3 1-4 5-3 10h3', 'Personal & Friends': 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6',
  'Utilities & Study': 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11', 'Health & Grooming': 'M12 20s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11z', Accessories: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  Other: 'M6 4h12v16l-3-2-3 2-3-2-3 2zM9 9h6M9 13h6', bill: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4', goal: 'M6 21V4h12l-3 4 3 4H6', person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-5 4-7 8-7s8 2 8 7',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', up: 'M12 16V5M7 9l5-5 5 5M5 20h14', scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9h8M8 12h8M8 15h5', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', note: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${Object.hasOwn(ICON, n) ? ICON[n] : ICON.Other}"/></svg>`;

let S, custom = [], tab = 'home', view = 'overview', sel = null, openDom = null, undoState = null, toastT, installEvt = null;
let F = { q: '', domain: '', pay: '', min: '', max: '' };

/* ---------- Saving ---------- */
function readStore(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function writeStore(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function load() {
  const raw = readStore(KEY);
  let o = null;
  try { o = JSON.parse(raw); } catch (e) { /* kept below */ }
  S = sanitize(o);
  if (raw && !S) writeStore(BADKEY, raw);
  if (S && !Array.isArray(o.goals) && !readStore(OLDKEY)) writeStore(OLDKEY, raw);
  if (!S) S = emptyState();
  try { custom = sanitizeDomains(JSON.parse(readStore(DKEY) || '[]')); } catch (e) { custom = []; }
}
function save() {
  const ok = writeStore(KEY, JSON.stringify(S)) && writeStore(DKEY, JSON.stringify(custom));
  if (!ok) toast('Not saved. Browser storage is full or blocked.');
  return ok;
}
/* Every edit goes through here, so every edit can be undone. */
function change(msg, fn) {
  undoState = JSON.stringify({ S, custom });
  fn();
  const ok = save();
  closeModal(); render();
  if (ok && msg) toast(msg, true);
}
function toast(msg, undo) {
  const t = $('#toast'), d = $('#modal');
  (d.open ? d : document.body).append(t); /* an open dialog would cover it */
  t.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button data-a="undo">Undo</button>' : '');
  t.classList.add('on'); clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), undo ? 6000 : 3000);
}
function modal(h) {
  $('#sheet').innerHTML = h;
  /* Tie each label to the field after it, so tapping the label works and screen readers announce it. */
  $('#sheet').querySelectorAll('label:not([for])').forEach((l, i) => { const f = l.nextElementSibling; if (f?.matches('input,select,textarea')) { f.id ||= 'field' + i; l.htmlFor = f.id; } });
  const d = $('#modal'); if (!d.open) d.showModal(); d.scrollTop = 0;
}
function closeModal() { const d = $('#modal'); if (d.open) d.close(); }

/* ---------- Helpers ---------- */
const M = () => S.months[S.active];
const stats = () => monthStats(S, S.active);
const mName = ym => MN[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
const mShort = ym => MN[+ym.slice(5, 7) - 1].slice(0, 3);
const dShort = d => +d.slice(8) + ' ' + mShort(d);
function dLong(d) { const t = isoOf(new Date()); if (d === t) return 'Today'; const x = new Date(d + 'T00:00:00'); return WD[x.getDay()] + ', ' + dShort(d); }
const domains = () => [...new Set([...BASE, ...custom, ...allItems(S).map(i => i.domain), ...S.recurring.map(r => r.domain), 'Other'])];
const opts = (list, on) => list.map(x => `<option${x === on ? ' selected' : ''}>${esc(x)}</option>`).join('');
const payPick = on => `<label id="pl">Paid with</label><div class="seg" role="radiogroup" aria-labelledby="pl">${PAY.map(p => `<label><input type="radio" name="pay" value="${p}"${p === on ? ' checked' : ''}>${p}</label>`).join('')}</div>`;
const lastPay = () => (allItems(S).filter(i => i.pay).pop() || {}).pay || 'UPI';
const section = (title, body, act = '') => `<section><div class="sh"><h2>${title}</h2>${act}</div>${body}</section>`;
const empty = t => `<p class="empty">${t}</p>`;
const itemRow = (i, withDate) => `<button class="li" data-a="edit" data-id="${esc(i.id)}"><span class="ic">${icon(i.domain)}</span><span class="t"><b>${esc(i.name)}</b><span>${[withDate ? dShort(i.date) + ' ' + i.date.slice(0, 4) : '', esc(i.domain), esc(i.pay || '')].filter(Boolean).join(', ')}</span></span><span class="v">${inr(i.amt)}</span></button>`;
const hbar = (name, val, max, right, attrs = '', cls = '') => `<${attrs ? 'button' : 'div'} class="hb" ${attrs}><span class="h"><span>${esc(name)}</span><span>${right}</span></span><span class="track ${cls}"><i style="width:${Math.max(1, Math.min(100, max ? val / max * 100 : 0)).toFixed(1)}%"></i></span></${attrs ? 'button' : 'div'}>`;
function addMonth(ym, pool) { if (!S.months[ym]) S.months[ym] = { pool, items: [], budgets: { ...M().budgets } }; S.active = ym; sel = null; openDom = null; }
/* Saves an expense in the month its date belongs to. */
function putItem(rec) { const ym = rec.date.slice(0, 7); if (!S.months[ym]) S.months[ym] = { pool: 0, items: [], budgets: { ...M().budgets } }; S.months[ym].items.push(rec); }
function findItem(id) { for (const k of Object.keys(S.months)) { const i = S.months[k].items.find(x => x.id === id); if (i) return [k, i]; } return null; }

/* ---------- Home ---------- */
function hero(st) {
  if (!st.pool) return `<div class="hero"><div class="amt">${inr(st.spent)}</div><p class="lead">spent in ${MN[st.m - 1]}</p><p style="margin-top:18px"><button data-a="pool">Set your money for the month</button> to see what is left and how much you can spend a day.</p></div>`;
  const pct = Math.min(100, st.spent / st.pool * 100), day = st.today / st.D * 100, over = st.rem < 0;
  const lead = over ? 'over your money for the month' : 'left to spend';
  const line = st.cur && !over ? `${inr0(st.pace)} a day for ${st.left} ${st.left === 1 ? 'day' : 'days'}${st.todaySpent ? `, ${inr(st.todaySpent)} used today` : ''}` : st.cur ? 'Anything more this month adds to the overspend.' : `${mName(st.ym)} ${st.future ? 'has not started' : 'is finished'}.`;
  return `<div class="hero"><div class="amt">${inr(Math.abs(st.rem))}</div><p class="lead">${lead}</p><p>${line}</p>
  <div class="pace" role="img" aria-label="${pct.toFixed(0)}% of money spent${st.cur ? `, ${day.toFixed(0)}% of the month gone` : ''}"><i style="width:${pct}%"></i>${st.cur ? `<b style="left:${day}%"></b><span style="left:${Math.min(94, Math.max(6, day))}%">Today</span>` : ''}</div>
  <div class="ends"><span>${inr(st.spent)} spent</span><button data-a="pool">of ${inr(st.pool)}</button></div></div>`;
}
function billRow(b, st) {
  const when = b.paid ? 'Paid ' + dShort(b.paid.date) : !st.cur ? 'Not recorded' : b.inDays === 0 ? 'Due today' : b.inDays === 1 ? 'Due tomorrow' : b.inDays < 0 ? `${-b.inDays} ${b.inDays === -1 ? 'day' : 'days'} late` : `Due in ${b.inDays} days`;
  return `<div class="li"><span class="ic">${icon('bill')}</span><button class="t" style="text-align:left" data-a="billedit" data-id="${esc(b.id)}"><b>${esc(b.name)}</b><span class="${b.late && st.cur ? 'bad' : ''}">${when}</span></button><span class="v">${inr(b.amt)}</span>${b.paid || st.future ? '' : `<button class="link" data-a="pay" data-id="${esc(b.id)}">Mark paid</button>`}</div>`;
}
function homeHTML(st) {
  const now = ymOf(new Date()), its = M().items, today = isoOf(new Date());
  const freq = {};
  allItems(S).forEach(i => { const k = nameKey(i.name), o = freq[k] || (freq[k] = { c: 0 }); o.c++; o.amt = i.amt; o.name = i.name.split(' – ')[0]; });
  const top = Object.values(freq).filter(o => o.c > 1).sort((a, b) => b.c - a.c).slice(0, 6);
  const due = st.cur ? bills(S, S.active).filter(b => !b.paid && b.inDays <= 10) : [];
  const tl = st.cur ? its.filter(i => i.date === today) : [];
  const rest = its.filter(i => !st.cur || i.date !== today).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).slice(0, 8);
  let lastD = '';
  const recent = rest.map(i => { const h = i.date !== lastD ? `<div class="day"><span>${dLong(i.date)}</span><span>${inr(st.dayTot(+i.date.slice(8)))}</span></div>` : ''; lastD = i.date; return h + itemRow(i); }).join('');
  return `${hero(st)}
  ${S.months[now] ? '' : `<div class="note"><span>${mName(now)} has not been set up yet.</span><button class="btn" data-a="startmonth">Start ${MN[+now.slice(5) - 1]}</button></div>`}
  <form class="quick" id="fquick" autocomplete="off"><input class="field" name="q" placeholder="250 chai" aria-label="Quick add: amount, then item" enterkeyhint="done"><button class="btn">Add</button><button type="button" class="btn alt scanb" data-a="scan" aria-label="Scan bill">${icon('scan')}</button></form>
  ${top.length ? `<div class="chips">${top.map(o => `<button class="chip" data-a="fill" data-v="${esc(o.amt + ' ' + o.name)}">${esc(o.name)} ${inr(o.amt)}</button>`).join('')}</div>` : '<p class="small mut" style="margin-top:10px">Type the amount, then the item. Add “cash” or “card” at the end if it was not UPI.</p>'}
  <div class="cols"><div>
  ${st.cur ? section('Today', tl.length ? tl.map(i => itemRow(i)).join('') : empty('Nothing spent today.')) : ''}
  ${due.length ? section('Upcoming bills', due.map(b => billRow(b, st)).join('')) : ''}
  </div><div>${section(st.cur ? 'Recent' : 'Latest expenses', recent || empty(`No ${st.cur ? 'earlier ' : ''}expenses in ${MN[st.m - 1]}.`), its.length ? '<button class="link" data-a="search">Search all</button>' : '')}</div></div>`;
}

/* ---------- Insights ---------- */
function overviewHTML(st) {
  if (!M().items.length) return section(MN[st.m - 1], empty('Insights appear once you add expenses for this month.'));
  const c = compareMonths(S, S.active), f = forecast(S, S.active), D = [...Array(st.D)].map((_, k) => st.dayTot(k + 1)), mx = Math.max(...D), peak = D.indexOf(mx) + 1;
  const doms = Object.entries(st.dom).sort((a, b) => b[1] - a[1]), pays = Object.entries(st.pay).sort((a, b) => b[1] - a[1]);
  const names = {}; M().items.forEach(i => { const k = nameKey(i.name); names[k] = r2((names[k] || 0) + i.amt); });
  const items = Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const ms = Object.keys(S.months).sort().filter(k => k <= S.active).slice(-6).map(k => [k, sum(S.months[k].items)]), mm = Math.max(...ms.map(x => x[1]), 1);
  let cmp = empty(`Add ${mName(prevYm(S.active))} to compare the two months.`);
  if (c) {
    const top = Math.max(c.now, c.before, 1), diff = r2(c.now - c.before), pm = MN[+c.prev.slice(5) - 1];
    cmp = `<p class="stat">${diff === 0 ? 'Same as ' + pm : inr(Math.abs(diff)) + (diff > 0 ? ' more' : ' less')}</p><p class="mut small" style="margin-bottom:10px">${c.partial ? `First ${c.upTo} days of each month` : 'Full months'}${c.pct !== null && diff ? `, ${diff > 0 ? 'up' : 'down'} ${Math.abs(c.pct).toFixed(0)}%` : ''}</p>
    ${hbar(MN[st.m - 1], c.now, top, inr(c.now))}${hbar(pm, c.before, top, inr(c.before), '', 'past')}
    ${c.ups.length ? `<p style="margin-top:14px">Biggest increases: ${c.ups.map(([d, v]) => `${esc(d)} (+${inr(v)})`).join(', ')}.</p>` : ''}`;
  }
  return `<div class="cols"><div>
  ${section('Compared with last month', cmp)}
  ${f ? section('Expected by month end', `<p class="stat">${inr(f.total)}</p><p class="mut small">At your average daily spending so far.${st.pool ? (f.over > 0 ? ` <span class="bad">${inr(f.over)} more than you have.</span>` : ` You would have ${inr(-f.over)} left.`) : ''}</p>`) : ''}
  ${section('Day by day', `<p class="small mut" id="dayread" aria-live="polite">Highest: ${inr(mx)} on ${peak} ${MN[st.m - 1].slice(0, 3)}</p><div class="days">${D.map((v, k) => `<button data-a="openday" data-d="${st.ym}-${pad(k + 1)}" data-r="${k + 1} ${MN[st.m - 1].slice(0, 3)}: ${inr(v)}" aria-label="${k + 1} ${MN[st.m - 1]}, ${inr(v)}"><i style="height:${v ? Math.max(3, v / mx * 100).toFixed(1) : 0}%"></i></button>`).join('')}</div><div class="axis"><span>1</span><span>${Math.round(st.D / 2)}</span><span>${st.D}</span></div>`)}
  ${ms.length > 1 ? section('Month by month', `<div class="months">${ms.map(([k, v]) => `<div>${inr0(v)}<i style="height:${Math.max(2, v / mm * 110).toFixed(0)}px"></i>${mShort(k)}</div>`).join('')}</div>`) : ''}
  </div><div>
  ${section('Where it went', doms.map(([d, v]) => hbar(d, v, doms[0][1], `${inr(v)} <span class="mut small">${(v / st.spent * 100).toFixed(0)}%</span>`, `data-a="dom" data-d="${esc(d)}" aria-expanded="${openDom === d}"`) + (openDom === d ? `<div class="sub">${M().items.filter(i => i.domain === d).sort((a, b) => a.date < b.date ? 1 : -1).map(i => itemRow(i, true)).join('')}</div>` : '')).join(''))}
  ${section('How you paid', pays.map(([p, v]) => hbar(p, v, st.spent, inr(v), `data-a="paysearch" data-p="${esc(p)}"`)).join(''))}
  ${section('Top items', items.map(([k, v]) => `<button class="li" data-a="itemsearch" data-k="${esc(k)}"><span class="t"><b>${esc(k[0].toUpperCase() + k.slice(1))}</b></span><span class="v">${inr(v)}</span></button>`).join(''))}
  </div></div>`;
}
function calendarHTML(st) {
  const off = new Date(st.y, st.m - 1, 1).getDay();
  if (!sel || !sel.startsWith(S.active)) sel = st.cur ? isoOf(new Date()) : null;
  let c = WD.map(w => `<span class="w">${w}</span>`).join('') + '<span></span>'.repeat(off);
  for (let d = 1; d <= st.D; d++) { const k = st.ym + '-' + pad(d), t = st.dayTot(d); c += `<button data-a="day" data-d="${k}" class="${t ? 'has' : ''}${st.cur && d === st.today ? ' now' : ''}" aria-pressed="${sel === k}" aria-label="${d} ${MN[st.m - 1]}, ${t ? inr(t) : 'no spending'}">${d}<small>${t >= 1000 ? (t / 1000).toFixed(1) + 'k' : t ? Math.round(t) : ''}</small></button>`; }
  const list = sel ? st.by[sel] || [] : [];
  return `<div class="cols"><div><p class="mut small" style="margin-top:22px">Spent on ${st.active} of ${st.D} days</p><div class="cal">${c}</div></div><div>${sel ? section(`${dLong(sel)}${list.length ? ', ' + inr(sum(list)) : ''}`, list.map(i => itemRow(i)).join('') || empty('No spending on this day.'), `<button class="link" data-a="add" data-d="${sel}">Add expense</button>`) : section('Pick a day', empty('Choose a day to see what you spent.'))}</div></div>`;
}
function insightsHTML(st) {
  return `<div class="seg"><button data-a="view" data-v="overview" aria-pressed="${view === 'overview'}">Overview</button><button data-a="view" data-v="calendar" aria-pressed="${view === 'calendar'}">Calendar</button></div>` + (view === 'calendar' ? calendarHTML(st) : overviewHTML(st));
}

/* ---------- Plan ---------- */
function planHTML(st) {
  const B = Object.entries(M().budgets).sort((a, b) => (st.dom[b[0]] || 0) / b[1] - (st.dom[a[0]] || 0) / a[1]), T = debtTotals(S), open = S.debts.filter(d => !d.settled), done = S.debts.length - open.length;
  const bud = B.map(([d, b]) => { const s = st.dom[d] || 0, p = s / b; return hbar(d, s, b, p > 1 ? `<span class="bad">${inr(r2(s - b))} over</span>` : `${inr(r2(b - s))} left of ${inr(b)}`, '', p > 1 ? 'over' : p >= .8 ? 'warn' : ''); }).join('');
  const goals = S.goals.map(g => { const p = goalPlan(g), msg = !p.need ? 'Reached' : p.late ? `${inr(p.need)} short, date has passed` : p.perMonth ? `Save ${inr(p.perMonth)} a month until ${dShort(g.by)} ${g.by.slice(0, 4)}` : `${inr(p.need)} to go`;
    return `<div style="padding:8px 0">${hbar(g.name, g.saved, g.target, `${inr(g.saved)} of ${inr(g.target)}`, `data-a="goaledit" data-id="${esc(g.id)}"`)}<div class="sh"><span class="small ${p.late ? 'bad' : 'mut'}">${msg}</span>${p.need ? `<button class="link" data-a="goaladd" data-id="${esc(g.id)}">Add money</button>` : ''}</div></div>`; }).join('');
  const debts = open.map(d => `<div class="li"><span class="ic">${icon('person')}</span><button class="t" style="text-align:left" data-a="debtedit" data-id="${esc(d.id)}"><b>${esc(d.person)}</b><span>${d.dir === 'owed' ? 'Owes you' : 'You owe'}${d.note ? ' for ' + esc(d.note) : ''}, ${dShort(d.date)}</span></button><span class="v ${d.dir === 'owed' ? 'good' : 'brass'}">${inr(d.amt)}</span><button class="link" data-a="settle" data-id="${esc(d.id)}">Settle</button></div>`).join('');
  return `<div class="cols"><div>
  ${section('Bills', bills(S, S.active).map(b => billRow(b, st)).join('') || empty('Add things that repeat every month, like recharge, rent or gym. You will see them before they are due.'), '<button class="link" data-a="billadd">Add bill</button>')}
  ${section('Budgets', bud || empty('Set a monthly limit for a category and see how much of it is left.'), `<button class="link" data-a="budgets">${B.length ? 'Edit' : 'Set'} budgets</button>`)}
  </div><div>
  ${section('Savings goals', goals || empty('Name something you are saving for and see how much to put aside each month.'), '<button class="link" data-a="goalnew">Add goal</button>')}
  ${section('Udhaar', (open.length ? `<p class="small mut">You will get ${inr(T.owed)}. You have to give ${inr(T.owe)}.</p>` : '') + (debts || empty('Keep track of money you lent or borrowed, or split a bill with friends.')) + (done ? `<button class="link" data-a="settled">Show ${done} settled</button>` : ''), '<span><button class="link" data-a="split">Split a bill</button> <button class="link" data-a="debtnew">Add</button></span>')}
  </div></div>`;
}

/* ---------- More ---------- */
function moreHTML() {
  const r = (a, i, t, s) => `<button class="li" data-a="${a}"><span class="ic">${icon(i)}</span><span class="t"><b>${t}</b><span>${s}</span></span></button>`;
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<div class="cols"><div>
  ${section('Find and view', r('search', 'search', 'Search all months', 'By item, category, payment or amount') + r('months', 'bill', 'All months', 'Compare totals or add a month') + r('theme', 'moon', dark ? 'Switch to light mode' : 'Switch to dark mode', 'Saved on this device'))}
  ${installEvt ? section('App', r('install', 'down', 'Install app', 'Open it from your home screen')) : ''}
  </div><div>
  ${section('Bring in and take out', r('note', 'note', 'Google Keep note', 'Paste a note in, or copy this month out') + r('pdf', 'file', 'PDF statement', mName(S.active)) + r('csv', 'file', 'Excel or Sheets file', mName(S.active) + ' as CSV') + r('backup', 'down', 'Download backup', 'Everything in this app') + r('restore', 'up', 'Restore backup', 'Replaces what is here now'))}
  <input type="file" id="jf" accept=".json,application/json" hidden>
  <p class="small mut" style="margin-top:16px">Your expenses are stored only in this browser. Download a backup now and then, and before clearing browser data.</p>
  </div></div>`;
}

/* ---------- Frame ---------- */
function render() {
  const st = stats(), ks = Object.keys(S.months).sort(), k = ks.indexOf(S.active);
  document.querySelectorAll('.nav [data-t]').forEach(b => { const t = b.dataset.t; b.innerHTML = icon(t) + `<span>${t[0].toUpperCase() + t.slice(1)}</span>`; if (t === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('.fab').innerHTML = icon('plus') + '<span>Add expense</span>'; $('.fab').setAttribute('aria-label', 'Add expense');
  $('#top').innerHTML = `<h1>${tab === 'more' ? 'More' : mName(S.active)}</h1><div class="tools"><button class="ib" data-a="search" aria-label="Search all months">${icon('search')}</button>${tab === 'more' ? '' : `<button class="ib" data-a="prev" aria-label="Previous month"${k <= 0 ? ' disabled' : ''}>${icon('left')}</button><button class="ib" data-a="next" aria-label="Next month"${k >= ks.length - 1 ? ' disabled' : ''}>${icon('right')}</button>`}</div>`;
  $('#app').innerHTML = { home: homeHTML, insights: insightsHTML, plan: planHTML, more: moreHTML }[tab](st);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}

/* ---------- Dialogs ---------- */
const buttons = (label, del) => `<div class="row">${del || '<button type="button" class="btn alt" data-a="close">Cancel</button>'}<button class="btn">${label}</button></div>`;
const delBtn = (kind, id) => `<button type="button" class="btn del" data-a="remove" data-k="${kind}" data-id="${esc(id)}">Delete</button>`;
const money = (name, v = '', extra = 'required min="0.01"') => `<input class="field" type="number" step="0.01" inputmode="decimal" name="${name}" value="${v}" ${extra}>`;
const text = (name, v = '', max = 60, extra = 'required') => `<input class="field" name="${name}" value="${esc(v)}" maxlength="${max}" ${extra}>`;

function expenseForm(it, pre = {}) {
  const st = stats(), v = it || { date: pre.date || (st.cur ? isoOf(new Date()) : S.active + '-01'), amt: pre.amt || '', name: pre.name || '', domain: pre.domain || '', pay: pre.pay || lastPay() };
  modal(`<div class="sh"><h2>${it ? 'Edit' : pre.scan ? 'Check' : 'Add'} expense</h2>${it ? '' : `<button class="link" data-a="scan">${pre.scan ? 'Scan another' : 'Scan bill'}</button>`}</div>${pre.scan || ''}<form id="fexp" data-id="${it ? esc(it.id) : ''}">
  <div class="two"><div><label for="ea">Amount in ₹</label>${money('amt', v.amt, 'id="ea" required min="0.01"')}</div><div><label for="ed">Date</label><input class="field" id="ed" type="date" name="date" value="${v.date}" required></div></div>
  <label for="en">Item</label>${text('name', v.name, 80, 'id="en" required')}
  <label for="ec">Category</label><select class="field" name="domain" id="ec">${it || v.domain ? '' : '<option value="">Choose for me</option>'}${opts(domains(), v.domain)}<option value="__new">New category</option></select>
  <input class="field" name="newdom" id="newdom" placeholder="Category name" aria-label="Category name" maxlength="40" hidden style="margin-top:8px">
  ${payPick(v.pay)}${buttons(it ? 'Save changes' : 'Add expense', it && delBtn('item', it.id))}</form>`);
}
function billForm(b) { modal(`<h2>${b ? 'Edit' : 'Add'} bill</h2><form id="fbill" data-id="${b ? esc(b.id) : ''}"><label>Name</label>${text('name', b?.name)}<div class="two"><div><label>Amount in ₹</label>${money('amt', b?.amt)}</div><div><label>Due day (1 to 28)</label><input class="field" type="number" name="day" min="1" max="28" required value="${b?.day || 1}"></div></div><label>Category</label><select class="field" name="domain">${opts(domains(), b?.domain || 'Utilities & Study')}</select>${payPick(b?.pay || lastPay())}${buttons(b ? 'Save changes' : 'Add bill', b && delBtn('bill', b.id))}</form>`); }
function goalForm(g) { modal(`<h2>${g ? 'Edit' : 'Add'} goal</h2><p class="mut small">Savings are tracked on their own and do not count as spending.</p><form id="fgoal" data-id="${g ? esc(g.id) : ''}"><label>Saving for</label>${text('name', g?.name)}<div class="two"><div><label>Target in ₹</label>${money('target', g?.target)}</div><div><label>Saved so far in ₹</label>${money('saved', g?.saved ?? 0, 'min="0"')}</div></div><label>Target date (optional)</label><input class="field" type="date" name="by" value="${g?.by || ''}">${buttons(g ? 'Save changes' : 'Add goal', g && delBtn('goal', g.id))}</form>`); }
function debtForm(d) { const dir = d?.dir || 'owed'; modal(`<h2>${d ? 'Edit' : 'Add'} udhaar</h2><form id="fdebt" data-id="${d ? esc(d.id) : ''}"><div class="seg" style="margin-top:14px"><label><input type="radio" name="dir" value="owed"${dir === 'owed' ? ' checked' : ''}>They owe me</label><label><input type="radio" name="dir" value="owe"${dir === 'owe' ? ' checked' : ''}>I owe them</label></div><label>Person</label>${text('person', d?.person, 40)}<label>Amount in ₹</label>${money('amt', d?.amt)}<label>What for (optional)</label>${text('note', d?.note, 80, '')}${buttons(d ? 'Save changes' : 'Add udhaar', d && delBtn('debt', d.id))}</form>`); }
function splitForm() { modal(`<h2>Split a bill</h2><p class="mut small">For a bill you paid. Your share is added as spending and each friend’s share goes to udhaar.</p><form id="fsplit"><label>Total bill in ₹</label>${money('amt')}<label>What for</label>${text('name')}<label>Friends, separated by commas</label>${text('people', '', 200, 'required placeholder="Aman, Riya"')}${payPick(lastPay())}<p id="shares" class="small" style="margin-top:14px" aria-live="polite"></p>${buttons('Split equally')}</form>`); }
function poolForm() { modal(`<h2>Money for ${MN[+S.active.slice(5) - 1]}</h2><p class="mut small">Everything you have to spend this month.</p><form id="fpool"><label>Amount in ₹</label>${money('pool', M().pool || '', 'required min="0"')}${buttons('Save')}</form>`); }
function budgetForm() { modal(`<h2>Budgets</h2><p class="mut small">Monthly limit for each category. Leave blank for no limit. New months copy these.</p><form id="fbud">${domains().map(d => `<label>${esc(d)}</label><input class="field" type="number" min="0" step="0.01" inputmode="decimal" data-d="${esc(d)}" value="${M().budgets[d] || ''}">`).join('')}${buttons('Save budgets')}</form>`); }
function monthsModal() {
  const ks = Object.keys(S.months).sort(), [y, m] = ks[ks.length - 1].split('-').map(Number), nx = m === 12 ? (y + 1) + '-01' : y + '-' + pad(m + 1);
  modal(`<h2>All months</h2>${ks.slice().reverse().map(k => { const s = sum(S.months[k].items), p = S.months[k].pool; return `<button class="li" data-a="gomonth" data-k="${k}"><span class="t"><b>${mName(k)}</b><span>${p ? (p >= s ? inr(r2(p - s)) + ' left' : inr(r2(s - p)) + ' over') : 'No money set'}</span></span><span class="v">${inr(s)}</span></button>`; }).join('')}
  <form id="fmonth"><div class="two"><div><label>Add a month</label><input class="field" type="month" name="ym" value="${nx}" required pattern="\\d{4}-\\d{2}"></div><div><label>Money in ₹</label>${money('pool', M().pool || '', 'min="0"')}</div></div>${buttons('Add month')}</form>`);
}
function noteModal() { modal(`<h2>Google Keep note</h2><p class="mut small">Start with your money (- 12000 + 500), then a date (18/11), then one expense a line (250 bla bla). It goes into ${mName(S.active)}.</p><label for="ta">Note</label><textarea class="field" id="ta"></textarea><div class="row"><button class="btn alt" data-a="noterep">Replace month</button><button class="btn" data-a="noteadd">Add to month</button></div><div class="row"><button class="btn alt" data-a="notecopy">Copy this month as a note</button></div><div class="row"><button class="btn alt" data-a="close">Close</button></div>`); }
function searchResults() {
  const on = F.q.trim() || F.domain || F.pay || F.min || F.max;
  if (!on) return empty('Type an item or choose a filter.');
  const L = searchItems(S, { ...F, min: +F.min, max: +F.max });
  if (!L.length) return empty('Nothing matches. Try fewer filters.');
  return `<p style="margin:18px 0 4px"><b>${inr(sum(L))}</b> <span class="mut">in ${L.length} ${L.length === 1 ? 'expense' : 'expenses'}</span></p>${L.slice(0, 200).map(i => itemRow(i, true)).join('')}${L.length > 200 ? '<p class="small mut">Showing the newest 200.</p>' : ''}`;
}
function searchModal() {
  modal(`<div class="sh"><h2>Search all months</h2><button class="link" data-a="close">Close</button></div><form id="fsearch"><input class="field" type="search" name="q" value="${esc(F.q)}" placeholder="Item or category" aria-label="Item or category" autocomplete="off">
  <div class="two" style="margin-top:10px"><select class="field" name="domain" aria-label="Category"><option value="">Any category</option>${opts(domains(), F.domain)}</select><select class="field" name="pay" aria-label="Paid with"><option value="">Any payment</option>${opts([...PAY, 'Not set'], F.pay)}</select>
  <input class="field" type="number" name="min" min="0" placeholder="Min ₹" aria-label="Minimum amount" value="${esc(F.min)}"><input class="field" type="number" name="max" min="0" placeholder="Max ₹" aria-label="Maximum amount" value="${esc(F.max)}"></div></form><div id="results">${searchResults()}</div>`);
}
const blankF = x => { F = { q: '', domain: '', pay: '', min: '', max: '', ...x }; searchModal(); };
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function importNote(replace) {
  const ym = S.active, p = parseNote($('#ta').value, ym);
  if (!p.items.length && p.pool === null) { toast('No dates and expenses found in that note.'); return; }
  p.items.forEach(i => { const r = recall(S, i.name); if (r) i.domain = r.domain; });
  const key = i => i.date + '|' + i.amt + '|' + i.name.toLowerCase(), have = new Set(replace ? [] : M().items.map(key)), add = p.items.filter(i => !have.has(key(i)));
  change(`${add.length} ${add.length === 1 ? 'expense' : 'expenses'} added${p.skipped ? `, ${p.skipped} ${p.skipped === 1 ? 'line' : 'lines'} not understood` : ''}`, () => { if (replace) { M().items = add; if (p.pool !== null) M().pool = p.pool; } else M().items.push(...add); });
}

/* ---------- Scan bill ---------- */
function scanModal(err = '') {
  modal(`<h2>Scan bill</h2><p class="mut small">Pick a screenshot, photo or PDF. It is read on this device and never uploaded.</p>${err ? `<p class="bad" role="alert" style="margin-top:14px">${esc(err)}</p>` : ''}
  <div style="margin-top:10px"><button class="li" data-a="pickfile" data-f="gal"><span class="ic">${icon('file')}</span><span class="t"><b>Choose screenshot, photo or PDF</b><span>From your gallery or files</span></span></button>
  <button class="li" data-a="pickfile" data-f="cam"><span class="ic">${icon('camera')}</span><span class="t"><b>Take a photo</b><span>Lay the bill flat in good light</span></span></button></div>
  <input type="file" id="gal" data-scan accept="image/*,application/pdf" hidden><input type="file" id="cam" data-scan accept="image/*" capture="environment" hidden>
  <div class="row"><button class="btn alt" data-a="close">Cancel</button></div>`);
}
async function runScan(file) {
  modal(`<h2>Scan bill</h2><p id="sstep" style="margin-top:14px" role="status">Opening the file</p><span class="track" style="margin-top:12px"><i id="sbar" style="width:4%"></i></span><p class="small mut" style="margin-top:12px">The first scan takes longer while the reader downloads.</p><div class="row"><button class="btn alt" data-a="close">Cancel</button></div>`);
  let res;
  try {
    res = await scanFile(file, (msg, p) => { if ($('#sstep')) { $('#sstep').textContent = msg; if (p) $('#sbar').style.width = Math.max(4, p * 100) + '%'; } });
  } catch (e) {
    cancelScan();
    if (!e.friendly) console.error(e);
    if ($('#sstep')) scanModal(e.friendly ? e.message : 'The bill could not be read. Try a clearer picture.');
    return;
  }
  if (!res || !$('#sstep')) return; /* cancelled */
  const b = parseBill(res.text), r = b.name ? recall(S, b.name) : null, dup = b.amt && b.date && allItems(S).find(i => i.amt === b.amt && i.date === b.date);
  const missing = [!b.amt && 'amount', !b.name && 'item', !b.date && 'date'].filter(Boolean);
  const notes = [b.warn, dup ? `You already have ${inr(dup.amt)} for ${dup.name} on this date.` : '', missing.length ? `Could not find the ${missing.join(' or ')}.${b.date ? '' : ' The date is set to today.'}` : ''].filter(Boolean);
  const scan = `<div class="scan"><img src="${esc(res.preview)}" alt="Your bill"><div><p class="small">Compare these details with your bill before adding.</p>${notes.map(n => `<p class="small brass">${esc(n)}</p>`).join('')}</div></div>${b.amounts.length > 1 ? `<div class="picks"><span class="small mut">Wrong amount?</span>${b.amounts.map(a => `<button class="chip" data-a="setamt" data-v="${a}">${inr(a)}</button>`).join('')}</div>` : ''}`;
  expenseForm(null, { scan, amt: b.amt || '', name: b.name, date: b.date || isoOf(new Date()), domain: r ? r.domain : b.domain === 'Other' ? '' : b.domain, pay: b.pay || lastPay() });
}

/* ---------- Actions ---------- */
const byId = (list, id) => list.find(x => x.id === id);
const step = d => { const ks = Object.keys(S.months).sort(), k = ks[ks.indexOf(S.active) + d]; if (k) { S.active = k; sel = null; openDom = null; save(); render(); } };
const ACT = {
  tab: d => { tab = d.t; openDom = null; render(); scrollTo(0, 0); }, view: d => { view = d.v; render(); },
  prev: () => step(-1), next: () => step(1), close: closeModal,
  add: d => expenseForm(null, { date: d.d }), edit: d => { const f = findItem(d.id); if (f) expenseForm(f[1]); },
  fill: d => { const i = $('#fquick input'); i.value = d.v; i.focus(); },
  day: d => { sel = d.d; render(); }, openday: d => { sel = d.d; view = 'calendar'; render(); scrollTo(0, 0); },
  dom: d => { openDom = openDom === d.d ? null : d.d; render(); },
  search: () => searchModal(), paysearch: d => blankF({ pay: d.p }), itemsearch: d => blankF({ q: d.k }),
  pool: poolForm, budgets: budgetForm, months: monthsModal, note: noteModal, split: splitForm,
  scan: () => scanModal(), pickfile: d => $('#' + d.f).click(), setamt: d => { $('#ea').value = d.v; },
  startmonth: () => { const ym = ymOf(new Date()); change(mName(ym) + ' started', () => addMonth(ym, 0)); poolForm(); },
  gomonth: d => { S.active = d.k; sel = null; openDom = null; if (tab === 'more') tab = 'home'; save(); closeModal(); render(); },
  billadd: () => billForm(), billedit: d => billForm(byId(S.recurring, d.id)), goalnew: () => goalForm(), goaledit: d => goalForm(byId(S.goals, d.id)), debtnew: () => debtForm(), debtedit: d => debtForm(byId(S.debts, d.id)),
  goaladd: d => { const g = byId(S.goals, d.id); modal(`<h2>Add money</h2><p class="mut small">${esc(g.name)} needs ${inr(goalPlan(g).need)} more.</p><form id="fgoaladd" data-id="${esc(g.id)}"><label>Amount in ₹</label>${money('amt')}${buttons('Add money')}</form>`); },
  pay: d => { const b = bills(S, S.active).find(x => x.id === d.id), st = stats(); if (!b || b.paid) return; change(`${b.name} marked paid`, () => { const rec = { id: uid(), date: st.cur ? isoOf(new Date()) : b.date, amt: b.amt, name: b.name, domain: b.domain, rid: b.id }; if (b.pay) rec.pay = b.pay; putItem(rec); }); },
  settled: () => modal(`<h2>Settled udhaar</h2>${S.debts.filter(d => d.settled).sort((a, b) => a.settled < b.settled ? 1 : -1).map(d => `<div class="li"><span class="t"><b>${esc(d.person)}, ${inr(d.amt)}</b><span>${d.dir === 'owed' ? 'Paid you back' : 'You paid back'} on ${dShort(d.settled)}${d.note ? ' for ' + esc(d.note) : ''}</span></span><button class="link" data-a="reopen" data-id="${esc(d.id)}">Reopen</button></div>`).join('')}<div class="row"><button class="btn alt" data-a="close">Close</button></div>`),
  reopen: d => { const x = byId(S.debts, d.id); change(`${x.person} reopened`, () => { x.settled = null; }); },
  settle: d => { const x = byId(S.debts, d.id); change(`Settled with ${x.person}`, () => { x.settled = isoOf(new Date()); }); },
  remove: d => change('Deleted', () => { if (d.k === 'item') { const f = findItem(d.id); S.months[f[0]].items = S.months[f[0]].items.filter(i => i.id !== d.id); } else { const k = { bill: 'recurring', goal: 'goals', debt: 'debts' }[d.k]; S[k] = S[k].filter(x => x.id !== d.id); } }),
  undo: () => { if (!undoState) return; const u = JSON.parse(undoState); S = u.S; custom = u.custom; undoState = null; save(); render(); $('#toast').classList.remove('on'); },
  theme: () => { const n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; writeStore(TKEY, n); render(); },
  install: () => { if (installEvt) { installEvt.prompt(); installEvt = null; render(); } },
  pdf: () => { download(`Expenses ${mName(S.active)}.pdf`, makePdf(stats())); toast('PDF downloaded'); },
  csv: () => { download(`Expenses ${mName(S.active)}.csv`, csvText(M().items), 'text/csv'); toast('CSV downloaded'); },
  backup: () => { download(`expense-backup-${isoOf(new Date())}.json`, JSON.stringify({ S, custom }), 'application/json'); toast('Backup downloaded'); },
  restore: () => $('#jf').click(), noterep: () => importNote(true), noteadd: () => importNote(false),
  notecopy: async () => { const t = noteText(S, S.active); try { await navigator.clipboard.writeText(t); toast('Note copied'); } catch (e) { $('#ta').value = t; $('#ta').select(); } }
};
document.addEventListener('click', e => {
  if (e.target.id === 'modal') { closeModal(); return; }
  const t = e.target.closest('[data-a]');
  if (t && Object.hasOwn(ACT, t.dataset.a)) ACT[t.dataset.a](t.dataset);
});

const SUBMIT = {
  fquick: (d, f) => {
    const p = parseQuick(d.get('q'));
    if (!p) { toast('Start with the amount, like 250 chai'); return; }
    const r = recall(S, p.name), rec = { amt: p.amt, name: p.name, domain: r ? r.domain : guess(p.name), pay: p.pay || r?.pay || 'UPI' };
    if (!stats().cur) { expenseForm(null, { ...rec }); return; }
    change(`${rec.name}, ${inr(rec.amt)} added to ${rec.domain}`, () => putItem({ id: uid(), date: isoOf(new Date()), ...rec }));
    $('#fquick input').focus();
  },
  fexp: (d, f) => {
    const name = clean(d.get('name')) || 'Expense';
    let dom = d.get('domain');
    if (dom === '__new') { dom = clean(d.get('newdom')).slice(0, 40) || 'Other'; const same = domains().find(x => x.toLowerCase() === dom.toLowerCase()); if (same) dom = same; }
    else if (!dom) dom = recall(S, name)?.domain || guess(name);
    const old = f.dataset.id ? findItem(f.dataset.id) : null, rec = { ...(old ? old[1] : { id: uid() }), date: d.get('date'), amt: r2(+d.get('amt')), name, domain: dom };
    if (d.get('pay')) rec.pay = d.get('pay');
    change(old ? 'Changes saved' : `${name}, ${inr(rec.amt)} added`, () => { if (!domains().includes(dom)) custom.push(dom); if (old) S.months[old[0]].items = S.months[old[0]].items.filter(i => i.id !== rec.id); putItem(rec); });
  },
  fpool: d => change('Money updated', () => { M().pool = r2(+d.get('pool')); }),
  fbud: (d, f) => change('Budgets saved', () => { const B = {}; f.querySelectorAll('[data-d]').forEach(i => { if (+i.value > 0) B[i.dataset.d] = r2(+i.value); }); M().budgets = B; }),
  fmonth: d => { const ym = d.get('ym'); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) { toast('Write the month like 2027-01'); return; } tab = 'home'; change(mName(ym) + (S.months[ym] ? ' opened' : ' added'), () => addMonth(ym, r2(+d.get('pool') || 0))); },
  fbill: (d, f) => upsert('recurring', f, { name: clean(d.get('name')) || 'Bill', amt: r2(+d.get('amt')), day: Math.round(+d.get('day')), domain: d.get('domain'), pay: d.get('pay') }, 'Bill'),
  fgoal: (d, f) => upsert('goals', f, { name: clean(d.get('name')) || 'Goal', target: r2(+d.get('target')), saved: r2(+d.get('saved') || 0), by: d.get('by') || null }, 'Goal'),
  fdebt: (d, f) => upsert('debts', f, { person: clean(d.get('person')) || 'Someone', amt: r2(+d.get('amt')), dir: d.get('dir'), note: clean(d.get('note')) }, 'Udhaar', { date: isoOf(new Date()), settled: null }),
  fgoaladd: (d, f) => { const g = byId(S.goals, f.dataset.id); change(`${inr(+d.get('amt'))} added to ${g.name}`, () => { g.saved = r2(g.saved + +d.get('amt')); }); },
  fsplit: d => {
    const who = people(d), total = r2(+d.get('amt')), name = clean(d.get('name')) || 'Shared bill', today = isoOf(new Date());
    if (!who.length) { toast('Add at least one friend'); return; }
    const s = splitEqual(total, who.length);
    if (!(s.each > 0)) { toast('That bill is too small to split'); return; }
    change(`Split with ${who.join(', ')}`, () => { putItem({ id: uid(), date: today, amt: s.mine, name, domain: recall(S, name)?.domain || guess(name), pay: d.get('pay') }); who.forEach(p => S.debts.push({ id: uid(), person: p, amt: s.each, dir: 'owed', note: name, date: today, settled: null })); });
  }
};
const people = d => String(d.get('people')).split(',').map(x => clean(x).slice(0, 40)).filter((x, i, l) => x && l.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i);
function upsert(list, f, rec, label, extra = {}) { const old = byId(S[list], f.dataset.id); change(`${label} ${old ? 'updated' : 'added'}`, () => { if (old) Object.assign(old, rec); else S[list].push({ id: uid(), ...extra, ...rec }); }); }
document.addEventListener('submit', e => { e.preventDefault(); if (Object.hasOwn(SUBMIT, e.target.id)) SUBMIT[e.target.id](new FormData(e.target), e.target); });

document.addEventListener('input', e => {
  const f = e.target.form;
  if (f?.id === 'fsearch') { new FormData(f).forEach((v, k) => { F[k] = v; }); $('#results').innerHTML = searchResults(); }
  if (f?.id === 'fsplit') { const d = new FormData(f), n = people(d).length, t = +d.get('amt'); $('#shares').textContent = n && t > 0 ? `You ${inr(splitEqual(t, n).mine)}, each friend ${inr(splitEqual(t, n).each)}` : ''; }
  if (e.target.id === 'ec') { const n = $('#newdom'); n.hidden = e.target.value !== '__new'; n.required = !n.hidden; if (!n.hidden) n.focus(); }
});
$('#modal').addEventListener('close', () => { if (!$('#modal').open) cancelScan(); }); /* this event can arrive after the dialog has reopened */
document.addEventListener('change', async e => {
  if (e.target.dataset.scan !== undefined && e.target.files[0]) { runScan(e.target.files[0]); return; }
  if (e.target.id !== 'jf' || !e.target.files[0]) return;
  let o = null, s = null;
  try { o = JSON.parse(await e.target.files[0].text()); s = sanitize(o.S); } catch (x) { /* handled below */ }
  if (!s) { toast('That file is not a backup from this app.'); return; }
  change('Backup restored', () => { S = s; custom = sanitizeDomains(o.custom); });
});
for (const ev of ['pointerover', 'focusin']) document.addEventListener(ev, e => { const b = e.target.closest?.('[data-r]'); if (b && $('#dayread')) $('#dayread').textContent = b.dataset.r; });
addEventListener('storage', e => { if (e.key === KEY) { load(); render(); } });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'more') render(); });

load(); save(); render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
