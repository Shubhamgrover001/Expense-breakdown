/* Data and calculations only. No page code here, so tests.html can check it. */
const KEY = 'shubham_expense_breakdown_v2';
const DKEY = 'shubham_expense_custom_domains_v2';
const TKEY = 'shubham_expense_theme_v2';
const OLDKEY = KEY + '_before_redesign';
const BADKEY = KEY + '_unreadable';

const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PAY = ['UPI', 'Cash', 'Card'];
const BASE = ['Transport', 'Personal & Friends', 'Food', 'Utilities & Study', 'Health & Grooming', 'Accessories'];
const RULES = [
  ['Transport', ['cng', 'petrol', 'diesel', 'bus', 'rapido', 'uber', 'ola', 'metro', 'car wash', 'bla bla', 'blabla', 'auto', 'fuel', 'train', 'taxi', 'cab', 'parking', 'toll']],
  ['Accessories', ['mobile cover', 'cover', 'charger', 'cable', 'earphone']],
  ['Health & Grooming', ['medicine', 'haircut', 'biotin', 'doctor', 'salon', 'gym']],
  ['Utilities & Study', ['a4', 'photocopy', 'recharge', 'sheet', 'print', 'book', 'pen', 'notebook', 'electricity', 'wifi', 'internet', 'rent']],
  ['Personal & Friends', ['russian night', 'happy', 'mukul', 'gift', 'party', 'movie']],
  ['Food', ['parshad', 'golgappa', 'gol gappa', 'chowmin', 'chowmein', 'chow mein', 'ladu', 'manchuriyan', 'momo', 'ghee', 'cold-drink', 'cold drink', 'bhal puri', 'chai', 'tea', 'coffee', 'food', 'breakfast', 'lunch', 'dinner', 'burger', 'pizza', 'chocolate', 'cola', 'milk', 'snack', 'grocery', 'groceries', 'zomato', 'swiggy']]
];

const pad = n => String(n).padStart(2, '0');
const dim = (y, m) => new Date(y, m, 0).getDate();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = list => r2(list.reduce((a, i) => a + i.amt, 0));
const ymOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
const isoOf = d => ymOf(d) + '-' + pad(d.getDate());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function inr(n) {
  n = r2(n);
  const whole = Number.isInteger(n), v = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return (n < 0 ? '−' : '') + '₹' + v;
}
const inr0 = n => inr(Math.round(n));

/* Whole words only, so "chocolate" and "coca cola" no longer match "ola". */
const MATCHERS = RULES.map(([d, ks]) => [d, new RegExp('(^|[^a-z0-9])(' + ks.join('|') + ')s?(?=$|[^a-z0-9])')]);
function guess(name) {
  const n = String(name).toLowerCase();
  for (const [d, re] of MATCHERS) if (re.test(n)) return d;
  return 'Other';
}
const clean = n => String(n ?? '').replace(/\s+/g, ' ').replace(/^[\s\-–]+|[\s\-–]+$/g, '').replace(/\s-\s/g, ' – ').slice(0, 80);
const nameKey = n => String(n).toLowerCase().split(' – ')[0].replace(/\s+/g, ' ').trim();

/* "250 bla bla", "99.50 chai", "₹1,200 rent" */
function parseLine(line) {
  const m = String(line).trim().match(/^(?:₹|rs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s+(.*))?$/i);
  if (!m) return null;
  const amt = r2(+m[1].replace(/,/g, ''));
  return amt > 0 ? { amt, name: clean(m[2]) || 'Expense' } : null;
}
/* A trailing "cash", "upi" or "card" sets the payment method. */
function parseQuick(text) {
  const p = parseLine(text);
  if (!p) return null;
  const m = p.name.match(/^(.*?)\s+(upi|cash|card)$/i);
  if (m) { p.name = m[1]; p.pay = PAY.find(x => x.toLowerCase() === m[2].toLowerCase()); }
  return p;
}
function parseNote(text, ym) {
  const [y, m] = ym.split('-').map(Number), D = dim(y, m), items = [];
  let pool = null, day = null, seenDate = false, skipped = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    const h = l.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
    if (h) { seenDate = true; day = (+h[2] === m && +h[1] >= 1 && +h[1] <= D) ? +h[1] : null; continue; }
    if (/^[-–]/.test(l) && pool === null && !seenDate) {
      const ns = l.replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
      if (ns) { pool = r2(ns.reduce((a, b) => a + +b, 0)); continue; }
    }
    const it = day ? parseLine(l) : null;
    if (it) items.push({ id: uid(), date: ym + '-' + pad(day), amt: it.amt, name: it.name, domain: guess(it.name) });
    else skipped++;
  }
  return { pool, items, skipped };
}

function emptyState(now = new Date()) {
  const ym = ymOf(now);
  return { active: ym, months: { [ym]: { pool: 0, items: [], budgets: {} } }, recurring: [], goals: [], debts: [] };
}
/* Rebuilds saved or restored data field by field. Anything malformed is left out. */
function sanitize(o) {
  if (!o || typeof o !== 'object' || !o.months || typeof o.months !== 'object') return null;
  const seen = new Set();
  const id = v => { let x = typeof v === 'string' && /^[\w-]{1,40}$/.test(v) && !seen.has(v) ? v : uid(); seen.add(x); return x; };
  const txt = (v, n, d) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? String(v).trim().slice(0, n) : d;
  const num = v => { const n = r2(Number(v)); return Number.isFinite(n) && n >= 0 && n < 1e10 ? n : null; };
  const okDate = v => { const m = typeof v === 'string' && v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= dim(+m[1], +m[2]); };
  const arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
  const out = { active: '', months: {}, recurring: [], goals: [], debts: [] };

  for (const ym of Object.keys(o.months)) {
    const M = o.months[ym];
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym) || !M || typeof M !== 'object') continue;
    const items = [], budgets = {};
    for (const i of arr(M.items)) {
      const amt = num(i.amt);
      if (amt === null || !okDate(i.date) || !i.date.startsWith(ym)) continue;
      const rec = { id: id(i.id), date: i.date, amt, name: txt(i.name, 80, 'Expense'), domain: txt(i.domain, 40, 'Other') };
      if (PAY.includes(i.pay)) rec.pay = i.pay;
      if (typeof i.rid === 'string' && /^[\w-]{1,40}$/.test(i.rid)) rec.rid = i.rid;
      items.push(rec);
    }
    if (M.budgets && typeof M.budgets === 'object') for (const k of Object.keys(M.budgets)) { const b = num(M.budgets[k]); if (b > 0) budgets[k.slice(0, 40)] = b; }
    out.months[ym] = { pool: num(M.pool) ?? 0, items, budgets };
  }
  const keys = Object.keys(out.months).sort();
  if (!keys.length) return null;
  out.active = keys.includes(o.active) ? o.active : keys[keys.length - 1];

  for (const r of arr(o.recurring)) {
    const amt = num(r.amt);
    if (!(amt > 0)) continue;
    const rec = { id: id(r.id), name: txt(r.name, 60, 'Bill'), amt, day: Math.min(28, Math.max(1, Math.round(Number(r.day)) || 1)), domain: txt(r.domain, 40, 'Other') };
    if (PAY.includes(r.pay)) rec.pay = r.pay;
    out.recurring.push(rec);
  }
  for (const g of arr(o.goals)) {
    const target = num(g.target);
    if (!(target > 0)) continue;
    out.goals.push({ id: id(g.id), name: txt(g.name, 60, 'Goal'), target, saved: num(g.saved) ?? 0, by: okDate(g.by) ? g.by : null });
  }
  for (const d of arr(o.debts)) {
    const amt = num(d.amt);
    if (!(amt > 0)) continue;
    out.debts.push({ id: id(d.id), person: txt(d.person, 40, 'Someone'), amt, dir: d.dir === 'owe' ? 'owe' : 'owed', note: txt(d.note, 80, ''), date: okDate(d.date) ? d.date : isoOf(new Date()), settled: okDate(d.settled) ? d.settled : null });
  }
  return out;
}
const sanitizeDomains = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 40)))] : [];

function allItems(S) { return Object.keys(S.months).sort().flatMap(k => S.months[k].items); }
/* What you chose last time for the same item wins over the keyword guess. */
function recall(S, name) {
  const k = nameKey(name);
  return allItems(S).filter(i => nameKey(i.name) === k).reduce((a, b) => !a || b.date >= a.date ? b : a, null);
}

function monthStats(S, ym, now = new Date()) {
  const [y, m] = ym.split('-').map(Number), D = dim(y, m), M = S.months[ym], by = {}, dom = {}, pay = {};
  for (const i of M.items) {
    (by[i.date] = by[i.date] || []).push(i);
    dom[i.domain] = r2((dom[i.domain] || 0) + i.amt);
    const p = i.pay || 'Not set';
    pay[p] = r2((pay[p] || 0) + i.amt);
  }
  const cur = ymOf(now) === ym, future = ym > ymOf(now), today = now.getDate();
  const spent = sum(M.items), rem = r2(M.pool - spent);
  const left = cur ? D - today + 1 : future ? D : 0;
  const dayTot = d => sum(by[ym + '-' + pad(d)] || []);
  /* Today's allowance counts what was already spent today. */
  const todaySpent = cur ? dayTot(today) : 0;
  const pace = left ? Math.max(0, r2(rem + todaySpent)) / left : 0;
  return { ym, y, m, D, by, dom, pay, spent, pool: M.pool, rem, left, pace, cur, future, today, todaySpent, active: Object.keys(by).length, dayTot };
}
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + pad(m - 1); };
/* Compares the same number of days in both months while the month is still running. */
function compareMonths(S, ym, now = new Date()) {
  const p = prevYm(ym);
  if (!S.months[p]) return null;
  const st = monthStats(S, ym, now), upTo = st.cur ? st.today : 31;
  const cut = k => S.months[k].items.filter(i => +i.date.slice(8) <= upTo);
  const a = cut(ym), b = cut(p), delta = {};
  a.forEach(i => delta[i.domain] = r2((delta[i.domain] || 0) + i.amt));
  b.forEach(i => delta[i.domain] = r2((delta[i.domain] || 0) - i.amt));
  const now_ = sum(a), before = sum(b);
  return { prev: p, upTo, partial: st.cur && upTo < st.D, now: now_, before, pct: before ? (now_ - before) / before * 100 : null, ups: Object.entries(delta).filter(e => e[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 3) };
}
/* Average per day so far, carried to the end of the month. Too early before day 5. */
function forecast(S, ym, now = new Date()) {
  const st = monthStats(S, ym, now);
  if (!st.cur || st.today < 5 || !st.spent) return null;
  const upToNow = sum(S.months[ym].items.filter(i => +i.date.slice(8) <= st.today)), total = st.spent + upToNow / st.today * (st.D - st.today);
  return { total: Math.round(total), over: Math.round(total - st.pool) };
}
function bills(S, ym, now = new Date()) {
  const st = monthStats(S, ym, now), used = new Set();
  return S.recurring.map(r => {
    const paid = S.months[ym].items.find(i => i.rid === r.id) || S.months[ym].items.find(i => !i.rid && !used.has(i.id) && i.amt === r.amt && nameKey(i.name) === nameKey(r.name));
    if (paid) used.add(paid.id);
    const inDays = st.cur ? r.day - st.today : null;
    return { ...r, date: ym + '-' + pad(r.day), paid: paid || null, inDays, late: !paid && (st.cur ? inDays < 0 : !st.future) };
  }).sort((a, b) => a.day - b.day);
}
function goalPlan(g, now = new Date()) {
  const need = Math.max(0, r2(g.target - g.saved));
  if (!need || !g.by) return { need, months: null, perMonth: null, late: false };
  const [y, m, d] = g.by.split('-').map(Number), late = g.by < isoOf(now);
  const months = Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()) + (d > now.getDate() ? 1 : 0));
  return { need, months, perMonth: late ? need : Math.ceil(need / months), late };
}
/* Equal split in paise. You take the leftover paise. */
function splitEqual(total, others) {
  const paise = Math.round(total * 100), each = Math.floor(paise / (others + 1));
  return { each: each / 100, mine: (paise - each * others) / 100 };
}
function debtTotals(S) {
  const open = S.debts.filter(d => !d.settled);
  return { owed: sum(open.filter(d => d.dir === 'owed')), owe: sum(open.filter(d => d.dir === 'owe')) };
}
function searchItems(S, f) {
  const q = (f.q || '').trim().toLowerCase();
  return allItems(S).filter(i =>
    (!q || i.name.toLowerCase().includes(q) || i.domain.toLowerCase().includes(q)) &&
    (!f.domain || i.domain === f.domain) &&
    (!f.pay || (i.pay || 'Not set') === f.pay) &&
    (!(f.min > 0) || i.amt >= f.min) && (!(f.max > 0) || i.amt <= f.max)
  ).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
}
function noteText(S, ym) {
  const L = ['- ' + S.months[ym].pool], by = {};
  S.months[ym].items.forEach(i => (by[i.date] = by[i.date] || []).push(i));
  Object.keys(by).sort().forEach(d => { L.push('', +d.slice(8) + '/' + +d.slice(5, 7)); by[d].forEach(i => L.push(i.amt + ' ' + i.name)); });
  return L.join('\n');
}
function csvText(items) {
  const q = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  return '\ufeff' + ['Date,Amount,Item,Category,Paid with', ...items.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(i => [i.date, i.amt, q(i.name), q(i.domain), q(i.pay || '')].join(','))].join('\n');
}
