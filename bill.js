/* Turns the text of a bill or payment screenshot into expense details. No page code, so tests.html can check it. */
const SHOP_RULES = [
  ['Food', /\b(restaurant|cafe|caf[eé]|sweets?|bakery|dhaba|kitchen|kirana|grocer\w*|supermarket|mart|biryani|paneer|thali|juice|zomato|swiggy|blinkit|zepto|dominos?|mcdonald'?s|haldiram'?s?)\b/i],
  ['Health & Grooming', /\b(pharmacy|chemists?|medicals?|medicos?|hospital|clinic|diagnostics?|salon|parlour|tablets?|apollo)\b/i],
  ['Transport', /\b(filling station|petroleum|fuels?|indian ?oil|irctc|railways?|redbus|blablacar|travels|fastag)\b/i],
  ['Utilities & Study', /\b(stationers?|stationery|xerox|electricity|broadband|jio|airtel|books?tore)\b/i],
  ['Accessories', /\b(mobiles?|electronics|footwear|garments)\b/i]
];
const MON = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const NUM = /(₹|\brs\.?|\binr\b|[%=~])?\s*(?<![\d.,/:-])(\d{1,3}(?:,\d{2,3})+|\d+)(\.\d{1,2})?(?![\d/:-]|,\d|\.\d)(\s*%)?/gi;

function findDates(text, now) {
  const out = [], today = isoOf(now), oldest = (now.getFullYear() - 5) + today.slice(4);
  const add = (at, y, m, d) => {
    if (y !== null && y < 100) y += 2000;
    if (y === null) { y = now.getFullYear(); if (y + '-' + pad(m) + '-' + pad(d) > today) y--; }
    if (m < 1 || m > 12 || d < 1 || d > dim(y, m)) return;
    const iso = y + '-' + pad(m) + '-' + pad(d);
    if (iso <= today && iso >= oldest) out.push({ at, iso });
  };
  const mi = s => MON.split('|').indexOf(s.slice(0, 3).toLowerCase()) + 1;
  for (const m of text.matchAll(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) add(m.index, +m[1], +m[2], +m[3]);
  for (const m of text.matchAll(/(?<![\d/.-])(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d|\d\d)(?!\d)/g)) add(m.index, +m[3], +m[2], +m[1]);
  for (const m of text.matchAll(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]*(' + MON + ')[a-z]*\\.?(?:[\\s,\'-]*(20\\d\\d|\\d\\d)(?![\\d:]))?', 'gi'))) add(m.index, m[3] ? +m[3] : null, mi(m[2]), +m[1]);
  for (const m of text.matchAll(new RegExp('\\b(' + MON + ')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?(?![\\d:])', 'gi'))) add(m.index, m[3] ? +m[3] : null, mi(m[1]), +m[2]);
  return out.sort((a, b) => a.at - b.at);
}

function lineNumbers(line) {
  const out = [];
  for (const m of line.matchAll(NUM)) {
    const digits = m[2].replace(/,/g, '');
    if (m[4] || digits.length > 7) continue; /* a percentage, phone or reference number */
    const v = r2(+(digits + (m[3] || '')));
    if (v > 0) out.push({ v, money: !!m[1], dec: !!m[3], comma: m[2].includes(','), raw: digits });
  }
  return out;
}

function findAmounts(lines, upi) {
  const found = [], push = (v, score) => { const o = found.find(x => x.v === v); if (o) o.score = Math.max(o.score, score); else found.push({ v, score }); };
  const strong = /grand\s*total|(net|total|amount|bill)\s*(amount\s*)?(payable|paid|due)|net\s*(amount|amt|total)|bill\s*(amount|amt|total)|total\s*(amount|amt|bill|fare)|order\s*total|you\s*paid|amount\s*to\s*pay/i;
  const never = /sub\s*-?\s*total|total\s*(items?|qty|quantity|saving|discount|tax|gst)|discount|saved|cashback|change|tender|balance|round|(c|s|i)gst|\bgst|\btax\b(?!\s*invoice)|\bmrp\b|phone|mobile|\bmob\b|\btel\b|gstin|fssai|\butr\b|transaction id|\bref|order\s*(id|no)|(bill|invoice|receipt|table|token)\s*(no|num|#)|a\/c|account|x{2,}\d|\*{2,}/i;
  lines.forEach((l, k) => {
    const dated = findDates(l, new Date(2099, 11, 31)).length || /\d{1,2}:\d{2}/.test(l) || new RegExp('\\d\\s*(' + MON + ')', 'i').test(l);
    const isStrong = strong.test(l) && !/total\s*(saving|discount|tax|gst|qty|items?)/i.test(l), isTotal = isStrong || /\btotal\b|\bamount\b|\bpaid\b/i.test(l);
    if (!isStrong && never.test(l)) return;
    let ns = dated ? lineNumbers(l).filter(n => n.money) : lineNumbers(l);
    if (isTotal && !ns.length && lines[k + 1] && !never.test(lines[k + 1])) ns = lineNumbers(lines[k + 1]).slice(-1);
    if (!ns.length) return;
    const n = ns[ns.length - 1], alone = l.replace(/[^a-z0-9]/gi, '').replace(/^(rs|inr|z|x|f)/i, '').length <= n.raw.length + 2;
    if (isStrong) push(n.v, 100 + k / 1000);
    else if (isTotal) push(n.v, 80 + k / 1000);
    else if (upi && alone) push(n.v, 70 - k / 1000);
    else if (n.money) push(n.v, 50);
    else if (n.dec) push(n.v, 30 + Math.min(9, n.v / 10000));
    /* The rupee sign is often read as an extra 2, 3, 7 or 8. UPI apps write a comma from 1,000 up, so "2250" is really ₹250. */
    if (alone && !n.money && /^[2378]\d/.test(n.raw)) {
      const rest = r2(n.v - +n.raw[0] * 10 ** (n.raw.length - 1)), clear = n.raw.length > 3 && !n.comma && n.raw[1] !== '0';
      if (rest > 0) push(rest, upi && clear ? 75 : 5);
    }
  });
  return found.sort((a, b) => b.score - a.score || b.v - a.v);
}

function findName(lines, upi) {
  const tidy = s => { s = clean(s.replace(/[|_~©®*"“”<>{}\[\]\\]+/g, ' ').replace(/\s{2,}.*$/, '').replace(/^[^a-z0-9]+|[^a-z0-9).]+$/gi, '')).slice(0, 60); return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s&(-])[a-z]/g, c => c.toUpperCase()) : s; };
  const words = s => (s.match(/[a-z]/gi) || []).length >= 3;
  if (upi) for (let k = 0; k < lines.length; k++) {
    const m = lines[k].match(/^\W*(?:paid\s+to|payment\s+to|sent\s+to|transferred\s+to|money\s+sent\s+to|received\s+from|to)\b\s*:?\s*(.*)$/i);
    if (!m) continue;
    const s = words(m[1]) ? m[1] : lines[k + 1] || '';
    if (words(s) && !/@|bank account/i.test(s)) return tidy(s.replace(/\s*(₹|rs\.?\s*\d|[%=]\s*\d).*$/i, '').replace(/\s+\d[\d,.]+$/, ''));
  }
  const skip = /invoice|receipt|\bbill\b|gst|fssai|\bph\b|phone|mobile|\btel|www|http|@|date|time|table|order|welcome|thank|original|duplicate|cash memo|success|completed|payment|paid|transaction|google pay|phonepe|paytm|\bbhim\b|\bupi\b|\brupees\b|road|street|nagar|floor|sector|total|amount|share|\b(am|pm)\b/i;
  const s = lines.slice(0, 8).find(l => words(l) && !skip.test(l) && (l.match(/[a-z]/gi) || []).length > l.replace(/\s/g, '').length * .6);
  return s ? tidy(s) : '';
}

function parseBill(text, now = new Date()) {
  text = String(text).replace(/\r/g, '').replace(/[’‘]/g, "'");
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean), all = lines.join('\n');
  const upi = /\bupi\b|google\s*pay|\bg\s?pay\b|phone\s?pe|paytm|\bbhim\b|\butr\b/i.test(all);
  const pay = upi ? 'UPI' : /\b(visa|master\s?card|rupay|debit|credit card|card)\b/i.test(all) ? 'Card' : /\bcash\b(?!\s*(back|memo|ier))/i.test(all) ? 'Cash' : '';
  const amounts = findAmounts(lines, upi), name = findName(lines, upi);
  const dl = lines.find(l => /\bdate\b|\bdt\b/i.test(l) && findDates(l, now).length), dates = findDates(dl || all, now);
  let domain = guess(name);
  if (domain === 'Other') domain = (SHOP_RULES.find(r => r[1].test(name)) || SHOP_RULES.find(r => r[1].test(all)) || ['Other'])[0];
  const warn = /(payment|transaction)\s*(has\s*)?(failed|declined|unsuccessful)/i.test(all) ? 'This payment looks like it failed.' : /(payment|transaction)\s*(is\s*)?(pending|processing)/i.test(all) ? 'This payment looks like it is still pending.' : /received\s+from|credited\s+to\s+your|money\s+received/i.test(all) ? 'This looks like money you received, not spent.' : '';
  /* "sure": the amount came from a total line, or stood alone on a UPI screen. */
  return { sure: (amounts[0]?.score ?? 0) >= 69, amt: amounts[0]?.v ?? null, amounts: amounts.slice(0, 4).map(a => a.v), name, date: dates[0]?.iso ?? null, pay, domain, warn };
}
