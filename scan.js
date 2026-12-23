/* Reads text from a photo, screenshot or PDF on this device. Nothing is uploaded. Libraries load only on first use. */
const VENDOR = new URL('./vendor/', location.href).href;
const SCAN_MAX = 25 * 1024 * 1024;
const problem = m => Object.assign(new Error(m), { friendly: true });
let scanJob = 0, scanWorker = null, pdfTask = null;

function cancelScan() {
  scanJob++;
  if (scanWorker) { scanWorker.terminate(); scanWorker = null; }
  if (pdfTask) { pdfTask.destroy(); pdfTask = null; }
}
function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(problem('The bill reader could not load. Connect to the internet for the first scan.')); }; document.head.append(s); });
}
const hasSimd = () => WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));

/* Greyscale, a sensible size, and dark screenshots flipped to dark text on white. */
function prepare(src, w, h) {
  const long = Math.max(w, h), scale = long > 2400 ? 2400 / long : w < 1000 ? Math.min(2, 1000 / w, 2400 / long) : 1;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), p = im.data;
  let total = 0;
  for (let i = 0; i < p.length; i += 4) { const g = p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114; p[i] = g; total += g; }
  const flip = total / (p.length / 4) < 110;
  for (let i = 0; i < p.length; i += 4) { const g = flip ? 255 - p[i] : p[i]; p[i] = p[i + 1] = p[i + 2] = g; }
  x.putImageData(im, 0, 0);
  /* Divide by a very blurred copy, so shadows across a photographed bill disappear. */
  const t = document.createElement('canvas'), b = document.createElement('canvas');
  t.width = Math.max(2, Math.round(c.width / 48)); t.height = Math.max(2, Math.round(c.height / 48)); b.width = c.width; b.height = c.height;
  const tx = t.getContext('2d'), bx = b.getContext('2d', { willReadFrequently: true });
  tx.imageSmoothingQuality = bx.imageSmoothingQuality = 'high';
  tx.drawImage(c, 0, 0, t.width, t.height); bx.drawImage(t, 0, 0, b.width, b.height);
  const bg = bx.getImageData(0, 0, b.width, b.height).data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.min(255, p[i] / Math.max(40, bg[i]) * 235);
  /* Light smoothing. Without it, camera grain makes reading very slow and inaccurate. */
  const W = c.width, H = c.height, g = new Uint8ClampedArray(W * H);
  for (let i = 0; i < g.length; i++) g[i] = p[i * 4];
  for (let r = 1; r < H - 1; r++) for (let i = r * W + 1, end = i + W - 2; i < end; i++) {
    const v = (g[i - W - 1] + 2 * g[i - W] + g[i - W + 1] + 2 * g[i - 1] + 4 * g[i] + 2 * g[i + 1] + g[i + W - 1] + 2 * g[i + W] + g[i + W + 1]) / 16;
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v;
  }
  x.putImageData(im, 0, 0);
  return c;
}
async function readCanvases(list, job, tell) {
  if (!window.Tesseract) await loadScript(VENDOR + 'tesseract.min.js');
  if (job !== scanJob) return '';
  let page = 0, fail;
  const failed = new Promise((_, no) => { fail = no; });
  failed.catch(() => {});
  const start = Tesseract.createWorker('eng', 1, {
    workerPath: VENDOR + 'worker.min.js', corePath: VENDOR + (hasSimd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'), langPath: VENDOR.replace(/\/$/, ''),
    workerBlobURL: false, cacheMethod: 'none', gzip: true, errorHandler: () => fail(problem('The bill reader could not start. Check your connection and try again.')),
    logger: m => { if (job === scanJob && m.status === 'recognizing text') tell('Reading the bill', (page + m.progress) / list.length); }
  });
  const w = await Promise.race([start, failed]);
  if (job !== scanJob) { w.terminate(); return ''; }
  scanWorker = w;
  const limit = setTimeout(() => fail(problem('This picture is taking too long to read. Crop it to just the bill, or try a clearer photo.')), 45000);
  /* 3 = automatic layout, best for screenshots. 6 = straight rows, which keeps prices beside their labels on paper bills. */
  let best = '';
  for (const mode of ['3', '6']) {
    await w.setParameters({ tessedit_pageseg_mode: mode, preserve_interword_spaces: '1' });
    const out = [];
    for (page = 0; page < list.length; page++) { out.push((await Promise.race([w.recognize(list[page]), failed])).data.text); if (job !== scanJob) return ''; }
    const text = out.join('\n');
    best = mode === '3' ? text : text + '\n' + best;
    if (parseBill(best).sure) break;
    tell('Checking the amount again', .02);
  }
  clearTimeout(limit); w.terminate(); scanWorker = null;
  return best;
}
async function readPdf(file, job, tell) {
  tell('Opening the PDF');
  let lib;
  try { lib = await import(VENDOR + 'pdf.min.mjs'); } catch (e) { throw problem('The PDF reader could not load. Connect to the internet for the first scan, or use a screenshot.'); }
  lib.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.mjs';
  const data = await file.arrayBuffer();
  if (job !== scanJob) return {};
  const task = pdfTask = lib.getDocument({ data });
  let doc;
  try { doc = await task.promise; }
  catch (e) { throw problem(e?.name === 'PasswordException' ? 'This PDF has a password. Open it and take a screenshot instead.' : 'This PDF could not be opened. Try a screenshot of it.'); }
  if (job !== scanJob) return {};
  const pages = [], canvases = [];
  for (let n = 1; n <= Math.min(5, doc.numPages); n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items.filter(i => i.str && i.str.trim()), rows = [];
    for (const i of items) { const y = i.transform[5], r = rows.find(r => Math.abs(r.y - y) < 3); if (r) r.t.push([i.transform[4], i.str]); else rows.push({ y, t: [[i.transform[4], i.str]] }); }
    pages.push(rows.sort((a, b) => b.y - a.y).map(r => r.t.sort((a, b) => a[0] - b[0]).map(t => t[1]).join(' ')).join('\n'));
  }
  const text = pages.join('\n'), typed = text.replace(/\s/g, '').length > 20;
  for (let n = 1; n <= (typed ? 1 : Math.min(2, doc.numPages)); n++) {
    const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(4, (typed ? 700 : 1600) / v.width) }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
    if (job !== scanJob) return {};
    canvases.push(c);
  }
  const preview = canvases[0].toDataURL('image/jpeg', .8);
  task.destroy(); pdfTask = null;
  return { text: typed ? text : await readCanvases(canvases.map(c => prepare(c, c.width, c.height)), job, tell), preview };
}
/* Returns { text, preview }, or null if it was cancelled. */
async function scanFile(file, tell) {
  cancelScan();
  const job = scanJob;
  if (file.size > SCAN_MAX) throw problem('That file is over 25 MB. Try a screenshot of the bill.');
  let res;
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) res = await readPdf(file, job, tell);
  else {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { throw problem('This picture type cannot be opened. Use a JPG, PNG or screenshot.'); }
    const c = prepare(bmp, bmp.width, bmp.height); bmp.close();
    if (job !== scanJob) return null;
    tell('Getting the bill reader ready');
    res = { text: await readCanvases([c], job, tell), preview: c.toDataURL('image/jpeg', .7) };
  }
  return job === scanJob ? res : null;
}
