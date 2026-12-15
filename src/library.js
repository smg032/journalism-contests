/* ---------- The school library, the entry station, portfolios, and pages picked from publications ---------- */
const LIB = { data: null, bytes: {} };
async function libData(force) { if (!LIB.data || force) LIB.data = await Api.call('libLoad', {}); return LIB.data; }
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

/* ===================== the library page ===================== */
async function libraryView() {
  const D = await libData(S.ui.libReload); S.ui.libReload = false;
  const cur = D.folders.find(f => f.id === S.ui.libFolder) || null, items = D.items.filter(i => cur ? i.folder === cur.id : S.ui.libFolder === 'loose' ? !D.folders.some(f => f.id === i.folder) : true);
  const side = Object.entries(FKINDS).map(([k, l]) => { const fs = D.folders.filter(f => f.kind === k); return fs.length ? `<h4>${l}</h4>${fs.map(f => `<button class="${cur && cur.id === f.id ? 'on' : ''}" data-act="libOpen" data-k="${f.id}">${esc(f.name)} <span class="muted">${D.items.filter(i => i.folder === f.id).length}</span></button>`).join('')}` : ''; }).join('');
  const card = it => `<div class="litem" data-id="${it.id}">${it.type === 'link' ? `<a class="lthumb" href="${esc(it.url)}" target="_blank" rel="noopener">${thumbHtml('link', '', it.title || it.url)}</a>` : `<button class="lthumb" data-act="libOpenFile" data-id="${it.id}">${thumbHtml(libKind(it), it.thumb, it.name, it.fromPages || (it.pages ? plural(it.pages, 'page') : '') || (it.taken ? 'taken ' + it.taken : ''))}</button>`}
    <textarea rows="2" data-chg="libCap" data-id="${it.id}" placeholder="Caption" aria-label="Caption for ${esc(it.name)}">${esc(it.caption || '')}</textarea>
    <div class="row tight"><select data-chg="libMove" data-id="${it.id}" aria-label="Move ${esc(it.name)}">${opt('', 'No folder', it.folder)}${D.folders.map(f => opt(f.id, f.name, it.folder)).join('')}</select>${libKind(it) === 'pdf' ? `<button class="link" data-act="libPages" data-id="${it.id}">Pages</button>` : ''}<button class="link bad" data-act="libDel" data-id="${it.id}">Delete</button></div></div>`;
  return page('Your library', `<section class="card"><h1>Your library</h1><p class="muted">Keep students' photos, designs, stories, links and whole publications here all year. When a contest opens, enter them in a few clicks. Entries are copies, so tidying the library never changes an entry.</p></section>
    <div class="libwrap"><nav class="lfolders card"><button class="${!cur && S.ui.libFolder !== 'loose' ? 'on' : ''}" data-act="libOpen" data-k="">Everything <span class="muted">${D.items.length}</span></button><button class="${S.ui.libFolder === 'loose' ? 'on' : ''}" data-act="libOpen" data-k="loose">Not in a folder</button>${side}
      <form data-form="libNewFolder" class="newf"><h4>New folder</h4>${inp('name', '', 'placeholder="Student or publication name" required aria-label="Folder name"')}<select name="kind" aria-label="Folder type">${Object.entries(FKINDS).map(([k, l]) => opt(k, l === 'Students' ? 'Student' : l === 'Publications' ? 'Publication' : 'Other', 'student')).join('')}</select><button class="btn small">Add folder</button></form></nav>
    <section class="card grow"><div class="row"><h2 class="grow">${cur ? esc(cur.name) : S.ui.libFolder === 'loose' ? 'Not in a folder' : 'Everything'}</h2>${cur ? `<button class="link bad" data-act="libDelFolder" data-k="${cur.id}">Delete folder</button>` : ''}</div>
      ${dropZone('libDrop', `Drag ${cur && cur.kind === 'publication' ? 'a yearbook, newspaper or magazine PDF, or page images' : 'photos, designs, PDFs or stories'} here, or`)}
      <form class="row tight" data-form="libLink">${inp('url', '', 'type="url" placeholder="https://… a video, podcast, story or site" required aria-label="Link"')}${inp('title', '', 'placeholder="Title" aria-label="Link title"')}<button class="btn">Add link</button></form>
      <div class="lgrid">${items.map(card).join('') || '<p class="muted">Nothing here yet.</p>'}</div></section></div>`);
}
ACT.libOpen = el => { S.ui.libFolder = el.dataset.k; render(); };
FORM.libNewFolder = async (f, d) => { const x = await Api.call('libFolderSave', { folder: { name: d.name, kind: d.kind } }); S.ui.libFolder = x.id; S.ui.libReload = true; render(); };
ACT.libDelFolder = async el => { if (!(await ask('Delete this folder? Files in it must be moved or deleted first.', 'Delete'))) return; await Api.call('libFolderDelete', { id: el.dataset.k }); S.ui.libFolder = ''; S.ui.libReload = true; render(); };
FORM.libLink = async (f, d) => { await Api.call('libItemLink', { folder: S.ui.libFolder && S.ui.libFolder !== 'loose' ? S.ui.libFolder : '', url: d.url, title: d.title }); S.ui.libReload = true; render(); };
CHG.libCap = el => Api.call('libItemSave', { id: el.dataset.id, patch: { caption: el.value } }).then(() => toast('Caption saved.'));
CHG.libMove = async el => { await Api.call('libItemSave', { id: el.dataset.id, patch: { folder: el.value } }); S.ui.libReload = true; render(); };
ACT.libDel = async el => { if (!(await ask('Delete this from your library? Contest entries made from it are kept.', 'Delete'))) return; await Api.call('libItemDelete', { id: el.dataset.id }); S.ui.libReload = true; render(); };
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
DROP.libDrop = async files => { await toLibrary(files, S.ui.libFolder && S.ui.libFolder !== 'loose' ? S.ui.libFolder : ''); S.ui.libReload = true; toast('Added to your library.'); render(); };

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

/* ===================== the entry station on a school's contest page ===================== */
const ST = () => (S.ui.st = S.ui.st && S.ui.st.c === S.data.adv.contest.id ? S.ui.st : { c: S.data.adv.contest.id, name: '', div: '', cards: [], ports: [] });
let stKey = 0;
function catsFor(A, kind) {
  const c = A.contest, st = ST(), mine = new Set(A.reg.roster.filter(r => r.name.toLowerCase() === st.name.trim().toLowerCase()).map(r => r.cat)), open = L.regOpen(c, Api.now());
  return c.cats.filter(x => x.kind === 'upload' && !(x.pieces > 1) && L.catOpen(c, x, Api.now()) && (open || mine.has(x.id)) && (kind === 'link' ? x.accept !== 'file' : x.accept !== 'link' && (kind === 'image' || x.area !== 'photo')));
}
/* Entering work, one student at a time, in four short steps that fit a phone: who, their work, contests, check. */
const WSTEPS = [['who', 'Student'], ['work', 'Work'], ['cats', 'Contests'], ['check', 'Enter']];
function enterView(A) {
  const c = A.contest, st = ST(), step = st.step || 'who', now = Api.now(), divs = c.divisions || [];
  const upOpen = c.cats.filter(x => x.kind === 'upload' && L.catOpen(c, x, now));
  if (!upOpen.length) return `<p>No contest is taking entries right now.</p><ul class="plain">${c.cats.filter(x => x.kind === 'upload').map(x => { const d = L.catDates(c, x); return `<li>${esc(x.name)}: <span class="muted">${esc(L.niceDate(d.from))} to ${esc(L.niceDate(d.to))}</span></li>`; }).join('')}</ul>`;
  const bar = `<ol class="wsteps">${WSTEPS.map(([k, l], i) => `<li class="${k === step ? 'on' : WSTEPS.findIndex(x => x[0] === step) > i || step === 'done' ? 'past' : ''}"><span>${i + 1}</span>${l}</li>`).join('')}</ol>`;
  const who = st.name ? `<div class="whobar"><b>${esc(st.name)}</b>${divs.length ? `<select data-chg="stDiv" aria-label="Division">${divs.map(d => opt(d, d, st.div || divs[0])).join('')}</select>` : ''}<button class="link" data-act="stStep" data-k="who">Change student</button></div>` : '';
  const nav = (back, next, label, dis) => `<div class="wnav">${back ? `<button class="btn" data-act="stStep" data-k="${back}">Back</button>` : '<span></span>'}${next ? `<button class="btn primary" data-act="stStep" data-k="${next}"${dis ? ' disabled' : ''}>${label}</button>` : ''}</div>`;
  const live = st.cards.filter(cd => cd.status !== 'ok');
  if (step === 'who') {
    const lib = LIB.data ? LIB.data.folders.filter(f => f.kind === 'student') : [], seen = {};
    for (const r of A.reg.roster) { const k = r.name.toLowerCase(); seen[k] = seen[k] || { name: r.name, n: 0, div: r.div, lib: 0 }; seen[k].n++; }
    for (const f of lib) { const k = f.name.toLowerCase(); seen[k] = seen[k] || { name: f.name, n: 0, div: f.div || '', lib: 0 }; seen[k].lib = LIB.data.items.filter(i => i.folder === f.id).length; }
    const people = Object.values(seen).filter(p => !/[&,]/.test(p.name)).sort((x, y) => x.name.localeCompare(y.name));
    return `${bar}<h2>Who is entering?</h2>
      ${people.length ? `<div class="row tight">${people.length > 8 ? `<input type="search" class="pfind grow" placeholder="Find a student" data-inp="stFind" aria-label="Find a student">` : ''}${people.length > 4 ? '<button class="btn" data-act="stNewFocus">+ New student</button>' : ''}</div><div class="people">${people.map(p => `<button class="person" data-act="stWho" data-k="${esc(p.name)}" data-div="${esc(p.div || '')}"><b>${esc(p.name)}</b><span class="muted">${[p.n ? plural(p.n, 'entry', 'entries') : '', p.lib ? p.lib + ' in library' : '', p.div].filter(Boolean).join(' · ') || 'New'}</span></button>`).join('')}</div>` : ''}
      <form data-form="stNew" class="newstu"><h3>${people.length ? 'Or add a new student' : 'Add a student'}</h3><div class="grid2">${field('Student\'s name', inp('name', '', 'required autocomplete="off"'))}${divs.length ? field('Division', `<select name="div">${divs.map(d => opt(d, d, st.div || divs[0])).join('')}</select>`) : ''}</div><button class="btn primary">Next</button></form>`;
  }
  if (step === 'work') {
    const f = LIB.data && LIB.data.folders.find(x => x.kind === 'student' && x.name.toLowerCase() === st.name.trim().toLowerCase()), inLib = f ? LIB.data.items.filter(i => i.folder === f.id).length : 0;
    return `${bar}${who}<h2>Add ${esc(st.name)}'s work</h2><p class="muted">Add everything ${esc(st.name.split(' ')[0])} is entering. You'll pick a contest for each piece next.</p>
      <div class="drop big" data-drop="stDrop"><label class="bigpick"><input type="file" multiple accept="image/*,application/pdf,.doc,.docx,.txt" data-chg="dropPick" hidden><span class="btn primary">Add photos or files</span></label><p class="muted dragtxt">or drag them here</p></div>
      <div class="wopts"><button class="btn" data-act="stLib">From the library${inLib ? ` <span class="muted">(${inLib} in ${esc(st.name.split(' ')[0])}'s folder)</span>` : ''}</button><button class="btn" data-act="stPub">Pages from a publication</button><button class="btn" data-act="stLinkOpen">Add a link</button></div>
      ${st.linkOpen ? `<div class="linkform">${inp('stUrl', '', 'type="url" placeholder="https://… video, podcast, story or site" aria-label="Link" id="stUrl"')}${inp('stTitle', '', 'placeholder="Title" aria-label="Link title" id="stTitle"')}<button class="btn" data-act="stLink">Add link</button></div>` : ''}
      ${live.length ? `<div class="minis">${live.map(cd => `<span class="mini-th">${thumbHtml(cd.type, cd.thumb, cd.label, cd.sub)}<button class="x" data-act="stDel" data-k="${cd.key}" aria-label="Remove ${esc(cd.label)}">×</button></span>`).join('')}</div>` : '<p class="muted empty">Nothing added yet.</p>'}
      ${nav('who', 'cats', live.length ? `Next: pick contests (${live.length})` : 'Next: pick contests', !live.length && !st.ports.length)}`;
  }
  if (step === 'cats') {
    const portCats = c.cats.filter(x => x.kind === 'upload' && x.pieces > 1 && L.catOpen(c, x, now));
    const card = cd => { const opts = catsFor(A, cd.type), cat = c.cats.find(x => x.id === cd.cat), inPort = st.ports.some(p => p.pieces.includes(cd.key));
      const checks = cat && cd.type === 'image' && cd.meta ? L.photoChecks(c, cat, Object.assign({}, cd.meta, { caption: cd.caption })) : [];
      return `<div class="scard${cd.error ? ' err' : ''}" data-k="${cd.key}"><div class="lthumb">${thumbHtml(cd.type, cd.thumb, cd.label, cd.sub)}</div><div class="sbody">
        <select data-chg="stCat" data-k="${cd.key}" aria-label="Contest for ${esc(cd.label)}">${opt('', inPort ? 'Only in the portfolio' : 'Pick a contest…', cd.cat)}${opts.map(x => opt(x.id, x.name, cd.cat)).join('')}</select>
        ${cd.type !== 'link' && (!cat || cat.caption !== 'none' || cd.type === 'image') ? `<textarea rows="2" data-inp="stCap" data-k="${cd.key}" placeholder="Caption" aria-label="Caption for ${esc(cd.label)}">${esc(cd.caption || '')}</textarea>` : ''}
        ${checks.map(x => `<div class="flag">${esc(x)}</div>`).join('')}${cd.error ? `<div class="flag bad">${esc(cd.error)}</div>` : ''}</div>
        <button class="x" data-act="stDel" data-k="${cd.key}" aria-label="Remove ${esc(cd.label)}">×</button></div>`; };
    const port = (p, i) => { const cat = c.cats.find(x => x.id === p.cat) || {}, n = cat.pieces || 0, pool = st.cards.filter(cd => cd.status !== 'ok' && cd.type !== 'link');
      return `<div class="port"><div class="row"><b class="grow">${esc(cat.name || 'Portfolio')}</b><span class="${p.pieces.length === n ? 'ok' : 'muted'}">${p.pieces.length} of ${n} pieces</span><button class="link bad" data-act="stPortDel" data-i="${i}">Remove</button></div>
        <p class="muted small">Tap pieces to put them in, in order. Tap again to take one out.</p>
        <div class="ptogs">${pool.map(cd => { const at = p.pieces.indexOf(cd.key); return `<button class="ptog${at >= 0 ? ' on' : ''}" data-act="stPortTog" data-i="${i}" data-k="${cd.key}" aria-pressed="${at >= 0}">${thumbHtml(cd.type, cd.thumb, '', '')}${at >= 0 ? `<span class="badge">${at + 1}</span>` : ''}</button>`; }).join('') || '<span class="muted">Add photos in the step before, or below.</span>'}</div>
        <div class="row tight"><button class="btn small" data-act="stPortLib" data-i="${i}">Add from library</button><label class="btn small file">Add new photos<input type="file" multiple accept="image/*,application/pdf" data-chg="stPortFiles" data-i="${i}" hidden></label></div></div>`; };
    const need = live.filter(cd => !cd.cat && !st.ports.some(p => p.pieces.includes(cd.key))).length;
    return `${bar}${who}<h2>Which contest is each piece for?</h2>
      ${live.length ? `<div class="scards">${live.map(card).join('')}</div>` : ''}
      ${portCats.length ? `<div class="portsec"><h3>Portfolios</h3><p class="muted small">A portfolio is one entry made of several pieces. A photo can be in a portfolio and entered on its own too.</p>${st.ports.map(port).join('')}
        <div class="row tight"><select id="stPortCat" aria-label="Portfolio contest">${portCats.map(x => opt(x.id, `${x.name} (${x.pieces} pieces)`, '')).join('')}</select><button class="btn small" data-act="stPortAdd">Start a portfolio</button></div></div>` : ''}
      ${need ? `<p class="muted">${plural(need, 'piece')} still need${need === 1 ? 's' : ''} a contest.</p>` : ''}
      ${nav('work', 'check', 'Next: check and enter')}`;
  }
  if (step === 'check') {
    const groups = {}; for (const cd of live.filter(x => x.cat)) (groups[cd.cat] = groups[cd.cat] || []).push(cd);
    const ports = st.ports.filter(p => p.pieces.length), flags = live.filter(cd => cd.type === 'image' && cd.cat && cd.meta && L.photoChecks(c, c.cats.find(x => x.id === cd.cat), Object.assign({}, cd.meta, { caption: cd.caption })).length).length;
    let fee = 0; const lines = Object.entries(groups).map(([id, list]) => { const cat = c.cats.find(x => x.id === id); fee += cat.fee ? (L.billsPerItem(cat) ? cat.fee * list.length : A.reg.roster.some(r => r.cat === id && r.name.toLowerCase() === st.name.trim().toLowerCase()) ? 0 : cat.fee) : 0;
      return `<li><b>${esc(cat.name)}</b><span class="muted">${list.map(cd => esc(cd.label)).join(', ')}</span></li>`; })
      .concat(ports.map(p => { const cat = c.cats.find(x => x.id === p.cat); fee += cat.fee || 0; return `<li><b>${esc(cat.name)}</b><span class="muted">portfolio, ${p.pieces.length} of ${cat.pieces} pieces</span></li>`; }));
    const total = Object.values(groups).reduce((n, l) => n + l.length, 0) + ports.length;
    return `${bar}${who}<h2>Check and enter</h2>
      ${lines.length ? `<ul class="review">${lines.join('')}</ul>` : '<p class="muted">Nothing to enter yet. Go back and pick contests.</p>'}
      ${fee ? `<p>Adds about <b>${L.money(fee)}</b> to your invoice.</p>` : ''}${ports.some(p => p.pieces.length < (c.cats.find(x => x.id === p.cat) || {}).pieces) ? '<p class="flag">A portfolio is short of pieces. You can enter it now and add the rest later from Entries sent in.</p>' : ''}
      ${flags ? `<p class="flag">${plural(flags, 'photo')} ${flags === 1 ? 'has' : 'have'} rule warnings (shown on the step before). You can still enter ${flags === 1 ? 'it' : 'them'}.</p>` : ''}
      <p class="muted small">Everything is also saved to ${esc(st.name)}'s folder in your library.</p>
      <div class="wnav"><button class="btn" data-act="stStep" data-k="cats">Back</button><button class="btn primary" data-act="stEnter"${total ? '' : ' disabled'}>Enter ${plural(total, 'item')}</button></div>`;
  }
  const done = st.cards.filter(cd => cd.status === 'ok'), errs = st.cards.filter(cd => cd.error && cd.status !== 'ok'), cn = id => (c.cats.find(x => x.id === id) || {}).name || 'Portfolio';
  return `${bar}<h2>${errs.length ? 'Almost done' : 'Entered'}</h2>
    ${done.length ? `<ul class="review">${done.filter(cd => cd.cat).map(cd => `<li><b>${esc(cn(cd.cat))}</b><span><span class="ok">${esc(cd.num)}</span> ${esc(cd.label)}</span></li>`).join('')}${(st.portsDone || []).map(p => `<li><b>${esc(p.name)}</b><span><span class="ok">${esc(p.num)}</span> portfolio of ${p.n}</span></li>`).join('')}</ul>` : ''}
    ${errs.length ? `<div class="card warn"><p><b>${plural(errs.length, 'piece')} didn't go in:</b></p>${errs.map(cd => `<div class="flag">${esc(cd.label)}: ${esc(cd.error)}</div>`).join('')}<button class="btn" data-act="stStep" data-k="cats">Fix ${errs.length === 1 ? 'it' : 'them'}</button></div>` : ''}
    <div class="wnav"><a class="btn" href="#/c/${esc(c.slug)}/school/entries">See all entries</a><button class="btn primary" data-act="stAnother">Enter another student</button></div>`;
}
FORM.stNew = (f, d) => { const st = ST(); st.name = d.name.trim(); st.div = d.div || ''; st.step = 'work'; render(); };
ACT.stWho = el => { const st = ST(); if (st.name && st.name !== el.dataset.k) { st.cards = st.cards.filter(cd => cd.status !== 'ok'); } st.name = el.dataset.k; st.div = el.dataset.div || st.div || ''; st.step = 'work'; render(); };
ACT.stNewFocus = () => { const i = $('form[data-form=stNew] input[name=name]'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } };
INP.stFind = el => { const q = el.value.trim().toLowerCase(); for (const b of $$('.person')) b.hidden = q && !b.dataset.k.toLowerCase().includes(q); };
ACT.stLinkOpen = () => { ST().linkOpen = !ST().linkOpen; render(); setTimeout(() => { const u = $('#stUrl'); if (u) u.focus(); }, 30); };
ACT.stStep = el => {
  const st = ST(), to = el.dataset.k, c = S.data.adv.contest;
  if (to === 'check') {
    const live = st.cards.filter(cd => cd.status !== 'ok'), need = live.filter(cd => !cd.cat && !st.ports.some(p => p.pieces.includes(cd.key)));
    if (need.length) { toast(`Pick a contest for ${plural(need.length, 'piece')}, or remove ${need.length === 1 ? 'it' : 'them'} with ×.`, 'bad', 6000); return; }
    if (!live.some(cd => cd.cat) && !st.ports.some(p => p.pieces.length)) { toast('Pick a contest for at least one piece.', 'bad'); return; }
  }
  if (to === 'work' && !st.name) { st.step = 'who'; render(); return; }
  st.step = to; render(); window.scrollTo(0, 0);
};
ACT.stAnother = () => { const div = ST().div; S.ui.st = null; const st = ST(); st.div = div; st.step = 'who'; render(); window.scrollTo(0, 0); };
ACT.stPortTog = el => { const p = ST().ports[+el.dataset.i], k = el.dataset.k, at = p.pieces.indexOf(k), cat = S.data.adv.contest.cats.find(x => x.id === p.cat) || {};
  if (at >= 0) p.pieces.splice(at, 1); else if (p.pieces.length < (cat.pieces || 99)) p.pieces.push(k); else { toast(`${cat.name} takes ${cat.pieces} pieces.`); return; } render(); };
CHG.stPortFiles = async el => { await DROP.stPortDrop([...el.files], { dataset: { i: el.dataset.i } }); el.value = ''; };
const stCard = cd => Object.assign({ key: 's' + (++stKey), cat: S.ui.stLastCat || '', caption: '', status: '' }, cd);
async function addFileCards(files) {
  const st = ST(), out = [];
  for (const f of files) {
    const type = /^image\//.test(f.type) ? 'image' : /pdf/.test(f.type) ? 'pdf' : 'file', meta = type === 'image' ? await readPhoto(f).catch(() => ({})) : {};
    const cd = stCard({ src: 'file', file: f, type, label: f.name, thumb: type === 'image' ? URL.createObjectURL(f) : '', meta, sub: meta.taken ? 'taken ' + meta.taken : '' });
    const opts = catsFor(S.data.adv, type); if (!opts.some(x => x.id === cd.cat)) cd.cat = opts.length === 1 ? opts[0].id : '';
    st.cards.push(cd); out.push(cd);
  }
  return out;
}
DROP.stDrop = async files => { await addFileCards(files); render(); };
INP.stName = el => { ST().name = el.value; };
CHG.stDiv = el => { ST().div = el.value; };
CHG.stCat = el => { const cd = ST().cards.find(x => x.key === el.dataset.k); cd.cat = el.value; if (el.value) S.ui.stLastCat = el.value; cd.error = ''; render(); };
INP.stCap = el => { ST().cards.find(x => x.key === el.dataset.k).caption = el.value; };
ACT.stDel = el => { const st = ST(); st.cards = st.cards.filter(x => x.key !== el.dataset.k); for (const p of st.ports) p.pieces = p.pieces.filter(k => k !== el.dataset.k); render(); };
ACT.stClear = () => { const st = ST(); st.cards = st.cards.filter(x => x.status !== 'ok'); render(); };
ACT.stLink = () => { const u = $('#stUrl').value.trim(), t = $('#stTitle').value.trim(); if (!/^https?:\/\/\S+\.\S+/.test(u)) { toast('Paste the full link, starting with https://'); return; } const cd = stCard({ src: 'link', url: u, title: t, type: 'link', label: t || u }); const opts = catsFor(S.data.adv, 'link'); if (!opts.some(x => x.id === cd.cat)) cd.cat = opts.length === 1 ? opts[0].id : ''; ST().cards.push(cd); render(); };
const libCard = it => stCard({ src: 'lib', lib: it.id, type: libKind(it), label: it.type === 'link' ? it.title || it.url : it.name, thumb: it.thumb || '', caption: it.caption || '', meta: { w: it.w, h: it.h, taken: it.taken, gray: it.gray }, sub: it.fromPages || (it.taken ? 'taken ' + it.taken : '') });
ACT.stLib = async () => {
  await libData(true); const st = ST(), f = LIB.data.folders.find(x => x.kind === 'student' && x.name.toLowerCase() === st.name.trim().toLowerCase());
  const kinds = ['image', 'pdf', 'file', 'link'].filter(k => catsFor(S.data.adv, k).length);
  if (!kinds.length) { toast('No contest is taking entries right now.'); return; }
  const ids = await pickFromLibrary({ folder: f ? f.id : '', kinds, title: 'Choose ' + (st.name || 'the student') + '\'s work' });
  for (const id of ids) { const it = LIB.data.items.find(i => i.id === id), cd = libCard(it), opts = catsFor(S.data.adv, cd.type); if (!opts.some(x => x.id === cd.cat)) cd.cat = opts.length === 1 ? opts[0].id : ''; st.cards.push(cd); }
  render();
};
ACT.stPub = async () => {
  await libData(true); const pubs = LIB.data.items.filter(i => libKind(i) === 'pdf');
  if (!pubs.length) { toast('Add a publication PDF to your library first (Your library → a Publications folder).', 'bad', 7000); return; }
  const [id] = await pickFromLibrary({ kinds: ['pdf'], multi: false, title: 'Which publication?', folder: (LIB.data.folders.find(f => f.kind === 'publication') || {}).id || '' }); if (!id) return;
  const it = LIB.data.items.find(i => i.id === id), picks = await pickPages(it);
  for (const pk of picks) { const cd = stCard({ src: 'pages', pub: it.id, pages: pk.pages, spread: pk.spread, type: 'pdf', label: it.name.replace(/\.pdf$/i, ''), sub: pageLabel(pk.pages) + (pk.spread ? ', as a spread' : '') }); const opts = catsFor(S.data.adv, 'pdf'); if (!opts.some(x => x.id === cd.cat)) cd.cat = opts.length === 1 ? opts[0].id : ''; ST().cards.push(cd); }
  render();
};
ACT.stPortAdd = () => { ST().ports.push({ cat: $('#stPortCat').value, pieces: [] }); render(); };
ACT.stPortDel = el => { ST().ports.splice(+el.dataset.i, 1); render(); };
ACT.stPieceDel = el => { ST().ports[+el.dataset.i].pieces.splice(+el.dataset.j, 1); render(); };
const portRoom = p => { const cat = S.data.adv.contest.cats.find(x => x.id === p.cat) || {}; return (cat.pieces || 0) - p.pieces.length; };
ACT.stPortCards = async el => {
  const st = ST(), p = st.ports[+el.dataset.i], pool = st.cards.filter(cd => cd.type === 'image' && !p.pieces.includes(cd.key) && cd.status !== 'ok');
  if (!pool.length) { toast('Drop some photos above first, or add from the library.'); return; }
  const picked = await new Promise(res => { modal(`<div class="wide"><h2>Photos for the portfolio</h2><div class="lgrid pick">${pool.map(cd => `<label class="litem pickable"><input type="checkbox" name="pc" value="${cd.key}"><span class="lthumb">${thumbHtml('image', cd.thumb, cd.label, '')}</span></label>`).join('')}</div><div class="row end"><button class="btn" data-act="askNo">Cancel</button><button class="btn primary" data-act="pcDone">Add to portfolio</button></div></div>`); S._ask = () => res([]); ACT.pcDone = () => { const v = $$('input[name=pc]:checked', $('#modal')).map(x => x.value); closeModal(); res(v); }; });
  p.pieces.push(...picked.slice(0, Math.max(0, portRoom(p)))); render();
};
ACT.stPortLib = async el => {
  await libData(true); const st = ST(), p = st.ports[+el.dataset.i], f = LIB.data.folders.find(x => x.kind === 'student' && x.name.toLowerCase() === st.name.trim().toLowerCase());
  const ids = await pickFromLibrary({ folder: f ? f.id : '', kinds: ['image', 'pdf'], title: 'Pieces for the portfolio' });
  for (const id of ids.slice(0, Math.max(0, portRoom(p)))) { const cd = libCard(LIB.data.items.find(i => i.id === id)); cd.cat = ''; st.cards.push(cd); p.pieces.push(cd.key); }
  render();
};
DROP.stPortDrop = async (files, z) => { const p = ST().ports[+z.dataset.i], cds = await addFileCards(files.slice(0, Math.max(0, portRoom(p)))); for (const cd of cds) { cd.cat = ''; p.pieces.push(cd.key); } render(); };
/* Enter: files go to the student's library folder first, then the server copies them into the contest. */
ACT.stEnter = async el => {
  const A = S.data.adv, st = ST(), name = st.name.trim(); if (!name) { toast('Type or pick the student first.'); return; }
  const used = new Set(st.ports.flatMap(p => p.pieces)), todo = st.cards.filter(cd => cd.status !== 'ok' && (cd.cat || used.has(cd.key)));
  const bad = st.cards.filter(cd => cd.status !== 'ok' && !cd.cat && !used.has(cd.key)); if (bad.length) { toast(`Pick a contest for ${plural(bad.length, 'item')}, or remove ${bad.length === 1 ? 'it' : 'them'}.`, 'bad'); return; }
  el.disabled = true;
  try {
    await libData(true);
    let folder = LIB.data.folders.find(f => f.kind === 'student' && f.name.toLowerCase() === name.toLowerCase());
    if (!folder) folder = await Api.call('libFolderSave', { folder: { name, kind: 'student', div: st.div } });
    let k = 0;
    for (const cd of todo) {
      if (cd.lib) continue; k++; toast(`Saving ${k}: ${cd.label}`);
      try {
        if (cd.src === 'file') cd.lib = (await uploadFile(cd.file, { kind: 'lib', target: folder.id, meta: Object.assign({}, cd.meta || {}, { caption: cd.caption }) })).id;
        else if (cd.src === 'link') cd.lib = (await Api.call('libItemLink', { folder: folder.id, url: cd.url, title: cd.title })).id;
        else if (cd.src === 'pages') {
          const it = LIB.data.items.find(i => i.id === cd.pub), out = await extractPages(await libBytes(it), cd.pages, cd.spread);
          const fname = `${cd.label} ${pageLabel(cd.pages).replace(/[^\w.–-]+/g, ' ').trim()}.pdf`;
          cd.lib = (await uploadFile(new File([out], fname, { type: 'application/pdf' }), { kind: 'lib', target: folder.id, meta: { from: cd.pub, fromPages: pageLabel(cd.pages) + (cd.spread ? ' spread' : ''), caption: cd.caption } })).id;
        }
      } catch (err) { cd.error = err.message; }
    }
    const send = async items => (await Api.call('enterItems', { c: A.contest.id, name, div: st.div || (A.contest.divisions || [])[0] || '', items })).results;
    const singles = todo.filter(cd => cd.cat && cd.lib && !cd.error);
    if (singles.length) (await send(singles.map(cd => ({ lib: cd.lib, cat: cd.cat, caption: cd.caption })))).forEach((r, i) => { const cd = singles[i]; if (r.ok) { cd.status = 'ok'; cd.num = r.num; cd.error = ''; } else cd.error = r.error; });
    for (const p of st.ports.slice()) {
      const pieces = p.pieces.map(key => st.cards.find(x => x.key === key)).filter(cd => cd && cd.lib); if (!pieces.length) continue;
      const rs = await send(pieces.map(cd => ({ lib: cd.lib, cat: p.cat, caption: cd.caption })));
      if (rs.every(r => r.ok)) { st.ports.splice(st.ports.indexOf(p), 1); const pn = (A.contest.cats.find(x => x.id === p.cat) || {}).name; for (const cd of pieces) if (!cd.cat) { cd.status = 'ok'; cd.num = rs[0].num; cd.portName = pn; } st.portsDone = (st.portsDone || []).concat({ name: pn, num: rs[0].num, n: pieces.length }); } else for (const cd of pieces) if (!cd.cat) cd.error = 'Portfolio: ' + (rs.find(r => !r.ok) || {}).error;
    }
    const n = st.cards.filter(cd => cd.status === 'ok').length, errs = st.cards.filter(cd => cd.error).length;
    toast(errs ? `${plural(errs, 'item')} need a fix. The rest are entered.` : `Entered for ${name}.`, errs ? 'bad' : '', 5000);
    st.step = 'done'; S.ui.reload = true; render(); window.scrollTo(0, 0);
  } finally { el.disabled = false; }
};
