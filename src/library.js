/* ---------- The school library, the entry station, portfolios, and pages picked from publications ---------- */
const LIB = { data: null, bytes: {} };
async function libData(force) { if (!LIB.data || force) { LIB.data = await Api.call('libLoad', {}); LIB.stale = false; } return LIB.data; }
const libKind = it => it.type === 'link' ? 'link' : /^image\//.test(it.mime || it.type || '') ? 'image' : /pdf/.test(it.mime || it.type || '') ? 'pdf' : 'file';
const FKINDS = { student: 'Students', publication: 'Publications', general: 'Other' };
function thumbHtml(kind, src, label, sub) {
  const pic = kind === 'image' && src ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<span class="ficon ${kind}">${kind === 'pdf' ? 'PDF' : kind === 'link' ? 'Link' : 'File'}</span>`;
  return `<span class="th">${pic}</span><span class="tl">${esc(label || '')}</span>${sub ? `<span class="muted small">${esc(sub)}</span>` : ''}`;
}

/* ----- drag and drop anywhere a .drop zone is ----- */
const DROP = {};
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('.drop'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('.drop'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('.drop'); if (!z || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); z.classList.remove('over'); const fn = DROP[z.dataset.drop]; if (fn) fn([...e.dataTransfer.files], z).catch(err => toast(err.message, 'bad', 7000)); });
CHG.dropPick = el => { const z = el.closest('.drop'), fn = DROP[z.dataset.drop]; if (fn && el.files.length) fn([...el.files], z).catch(err => toast(err.message, 'bad', 7000)); el.value = ''; };
const dropZone = (name, text, accept, extra) => `<div class="drop" data-drop="${name}" ${extra || ''}><p>${text} <label class="link file">choose files<input type="file" multiple accept="${accept || 'image/*,application/pdf,.doc,.docx'}" data-chg="dropPick" hidden></label></p></div>`;

/* ===================== portfolio piece actions (used on portfolio pages) ===================== */
CHG.libCap = el => Api.call('libItemSave', { id: el.dataset.id, patch: { caption: el.value } }).then(() => toast('Caption saved.'));
ACT.libOpenFile = async el => { const r = await Api.call('libUrl', { id: el.dataset.id }); window.open(r.url, '_blank', 'noopener'); };
ACT.libPages = async el => { const it = LIB.data.items.find(i => i.id === el.dataset.id); await pickPages(it, { view: true }); };
async function toLibrary(files, folder, extra) {
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i], meta = /^image\//.test(f.type) ? await readPhoto(f).catch(() => ({})) : {};
    toast(`Uploading ${i + 1} of ${files.length}: ${f.name}`, "wait");
    out.push(await uploadFile(f, { kind: 'lib', target: folder || '', meta: Object.assign(meta, extra ? extra(f, i) : {}) }));
  }
  return out;
}

/* ===================== picking from the library ===================== */
function pickFromLibrary(opts) {
  const o = opts || {}, D = LIB.data, ok = it => !o.kinds || o.kinds.includes(libKind(it));
  let folder = o.folder || '';
  const body = () => { const list = D.items.filter(i => ok(i) && (!folder || i.folder === folder));
    return `<h2>${esc(o.title || 'Choose from your library')}</h2><div class="row"><select id="lpf" aria-label="Folder">${opt('', 'Everything', folder)}${D.folders.map(f => opt(f.id, f.name, folder)).join('')}</select><span class="muted">${plural(list.length, 'item')}</span></div>
      <div class="lgrid pick">${list.map(it => `<label class="litem pickable"><input type="${o.multi === false ? 'radio' : 'checkbox'}" name="lp" value="${it.id}"><span class="lthumb">${thumbHtml(libKind(it), it.thumb, it.type === 'link' ? it.title || it.url : it.name, it.fromPages || (it.pages ? plural(it.pages, 'page') : ''))}</span></label>`).join('') || '<p class="muted">Nothing that fits here.</p>'}</div>
      <div class="row end"><button class="btn" data-act="askNo">Cancel</button><button class="btn primary" data-act="lpDone">Use selected</button></div>`; };
  return new Promise(res => {
    modal(`<div class="wide">${body()}</div>`); S._ask = v => res(v ? v : []);
    const m = $('#modal'); m.onchange = e => { if (e.target.id === 'lpf') { folder = e.target.value; m.querySelector('.wide').innerHTML = body(); } };
    ACT.lpDone = () => { const ids = $$('input[name=lp]:checked', m).map(x => x.value); m.onchange = null; closeModal(); res(ids); };
  });
}

/* ===================== pages from a publication PDF ===================== */
let pdfjs = null, pdflib = null;
async function loadPdfJs() { if (!pdfjs) { pdfjs = await import('/vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs'; } return pdfjs; }
function loadPdfLib() { return pdflib ? Promise.resolve(pdflib) : new Promise((ok, bad) => { const s = document.createElement('script'); s.src = '/vendor/pdf-lib.min.js'; s.onload = () => ok(pdflib = window.PDFLib); s.onerror = () => bad(new Error('The PDF tools did not load. Reload and try again.')); document.head.appendChild(s); }); }
async function libBytes(it) {
  if (LIB.bytes[it.id]) return LIB.bytes[it.id];
  const r = await Api.call('libUrl', { id: it.id }), res = await fetch(r.url); if (!res.ok) throw new Error('That publication could not be opened.');
  return (LIB.bytes[it.id] = new Uint8Array(await res.arrayBuffer()));
}
/* Shows every page as a thumbnail; returns the selections as entries: [{ pages: [4, 5], spread: true }, …] */
async function pickPages(it, opts) {
  const o = opts || {}, bytes = await libBytes(it), lib = await loadPdfJs(), doc = await lib.getDocument({ data: bytes.slice() }).promise, n = doc.numPages, sel = new Set();
  return new Promise(res => {
    modal(`<div class="wide"><h2>${esc(it.name)} <span class="muted">${plural(n, 'page')}</span></h2>
      ${o.view ? '' : `<p class="muted">Click the pages you want to enter. Facing pages can become one spread, the way judges like to see them.</p><div class="row wrap"><label class="check"><input type="radio" name="pmode" value="spread" checked> Pairs of facing pages as spreads</label><label class="check"><input type="radio" name="pmode" value="each"> Each page is its own entry</label><label class="check"><input type="radio" name="pmode" value="one"> All the pages I pick as one entry</label></div>`}
      <div class="pgrid">${Array.from({ length: n }, (_, i) => `<button class="pg" data-p="${i + 1}" aria-label="Page ${i + 1}" aria-pressed="false"><canvas></canvas><span>${i + 1}</span></button>`).join('')}</div>
      <div class="row end"><span class="muted grow" id="pcount">${o.view ? '' : 'No pages picked'}</span><button class="btn" data-act="askNo">${o.view ? 'Close' : 'Cancel'}</button>${o.view ? '' : '<button class="btn primary" data-act="pgDone">Add these pages</button>'}</div></div>`);
    S._ask = () => res([]);
    const m = $('#modal');
    m.onclick = e => { const b = e.target.closest('.pg'); if (!b || o.view) return; const p = +b.dataset.p; if (sel.has(p)) sel.delete(p); else sel.add(p); b.classList.toggle('on', sel.has(p)); b.setAttribute('aria-pressed', sel.has(p)); $('#pcount').textContent = sel.size ? plural(sel.size, 'page') + ' picked' : 'No pages picked'; };
    ACT.pgDone = () => {
      const mode = (m.querySelector('input[name=pmode]:checked') || {}).value || 'spread', ps = [...sel].sort((a, b) => a - b), out = [];
      if (!ps.length) { toast('Pick at least one page.'); return; }
      if (mode === 'one') out.push({ pages: ps, spread: false });
      else if (mode === 'each') ps.forEach(p => out.push({ pages: [p], spread: false }));
      else for (let i = 0; i < ps.length; i++) { if (ps[i + 1] === ps[i] + 1) { out.push({ pages: [ps[i], ps[i + 1]], spread: true }); i++; } else out.push({ pages: [ps[i]], spread: false }); }
      m.onclick = null; closeModal(); res(out);
    };
    (async () => { for (let i = 1; i <= n; i++) { const c = m.querySelector(`.pg[data-p="${i}"] canvas`); if (!c) return; const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1 }), sc = 130 / v.width, vp = pg.getViewport({ scale: sc }); c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; } })().catch(() => {});
  });
}
const pageLabel = ps => ps.length === 1 ? 'p. ' + ps[0] : ps.every((p, i) => !i || p === ps[i - 1] + 1) ? `pp. ${ps[0]}–${ps[ps.length - 1]}` : 'pp. ' + ps.join(', ');
/* Cuts the chosen pages into a new PDF; two facing pages become one wide spread page. */
async function extractPages(bytes, pages, spread) {
  const P = await loadPdfLib(), src = await P.PDFDocument.load(bytes), out = await P.PDFDocument.create();
  if (spread && pages.length === 2) {
    const [a, b] = await out.embedPages([src.getPage(pages[0] - 1), src.getPage(pages[1] - 1)]), pg = out.addPage([a.width + b.width, Math.max(a.height, b.height)]);
    pg.drawPage(a, { x: 0, y: 0 }); pg.drawPage(b, { x: a.width, y: 0 });
  } else for (const p of await out.copyPages(src, pages.map(x => x - 1))) out.addPage(p);
  return new Uint8Array(await out.save());
}

