/* ---------- Schools: Student Work and Your Work (portfolios kept all year), Contest Entries, and entering by student or by category ---------- */
const lcs = s => String(s || '').trim().toLowerCase();
const isPhotoArea = cat => cat.area === 'photo';
/* Portfolios are library folders: one per student, plus the adviser's own ('self'). Publications live beside the students. */
const pfOf = (name, self) => LIB.data && LIB.data.folders.find(f => (self ? f.kind === 'self' : f.kind === 'student' || f.kind === 'self') && lcs(f.name) === lcs(name));
const pfItems = f => f ? LIB.data.items.filter(i => i.folder === f.id) : [];
async function ensureFolder(name, self) { await libData(); const f = pfOf(name, self); if (f) return f; const x = await Api.call('libFolderSave', { folder: { name, kind: self ? 'self' : 'student' } }); await libData(true); return x; }
const itemLabel = it => it.type === 'link' ? (it.title || it.url) : it.name;
const itemSub = it => it.fromPages || (it.pages ? plural(it.pages, 'page') : '') || (it.taken ? 'taken ' + it.taken : '');
const inUse = it => (it.entered || []).map(e => `${e.catName}${e.num ? ' ' + e.num : ''}`).join(', ');

/* ===================== the school home ===================== */
async function schoolsView(sub, id) {
  await libData(LIB.stale || S.ui.libReload); S.ui.libReload = false; S.ui.reload = false;
  if (sub === 'students' && id) return portfolioPage(LIB.data.folders.find(f => f.id === id));
  if (sub === 'students') return studentWorkView();
  if (sub === 'mine') { let f = LIB.data.folders.find(x => x.kind === 'self'); if (!f) { await Api.call('libFolderSave', { folder: { name: S.me.name || 'Your work', kind: 'self' } }); await libData(true); f = LIB.data.folders.find(x => x.kind === 'self'); } return portfolioPage(f); }
  if (sub === 'contests') return contestEntriesView();
  const D = LIB.data, studs = D.folders.filter(f => f.kind === 'student'), self = D.folders.find(f => f.kind === 'self');
  const pieces = D.items.filter(i => studs.some(f => f.id === i.folder)).length, mine = self ? pfItems(self).length : 0, n = (S.me.entered || []).length;
  const tile = (href, title, sub2) => `<a class="tile big" href="${href}"><b>${title}</b><span class="muted">${sub2}</span></a>`;
  return page('School', `<section class="hero"><h1>${esc((D.profile && D.profile.school) || 'Your school')}</h1><p class="muted">Keep students' work in their portfolios all year. Contest entries link to it, so nothing is uploaded twice.</p></section>
    <div class="tiles three">${tile('#/schools/students', 'Student Work', `${plural(studs.length, 'student')}, ${plural(pieces, 'piece')}${D.folders.some(f => f.kind === 'publication') ? ', plus publications' : ''}`)}
      ${tile('#/schools/mine', 'Your Work', mine ? plural(mine, 'piece') + ' of your own, for adviser and faculty contests' : 'Your own photos, designs and stories, for adviser and faculty contests')}
      ${tile('#/schools/contests', 'Contest Entries', n ? `Entered in ${plural(n, 'contest')}` : 'Pick a contest and the students competing')}</div>`);
}

/* ----- Student Work: one portfolio per student, plus whole publications ----- */
function studentWorkView() {
  const D = LIB.data, card = f => { const its = pfItems(f), pic = its.find(i => i.thumb);
    return `<a class="scardlink" href="#/schools/students/${f.id}"><span class="th">${pic ? `<img src="${esc(pic.thumb)}" alt="" loading="lazy">` : `<span class="ficon">${f.kind === 'publication' ? 'PDF' : esc(f.name.slice(0, 1).toUpperCase())}</span>`}</span><b>${esc(f.name)}</b><span class="muted small">${plural(its.length, 'piece')}${its.some(i => (i.entered || []).length) ? ` · ${its.filter(i => (i.entered || []).length).length} entered` : ''}</span></a>`; };
  const studs = D.folders.filter(f => f.kind === 'student'), pubs = D.folders.filter(f => f.kind === 'publication'), loose = D.items.filter(i => !D.folders.some(f => f.id === i.folder));
  return page('<a href="#/schools">School</a> · Student Work', `<p class="back"><a href="#/schools">‹ School</a></p><section class="card"><h1>Student Work</h1>
    <p class="muted">Each student has a portfolio. Add their work any time; when a contest opens, you pick from it.</p>
    <form class="row" data-form="swAdd">${inp('name', '', 'placeholder="Student\'s name" required autocomplete="off" aria-label="New student\'s name"')}<button class="btn primary">Add a student</button></form>
    ${studs.length ? `<div class="pfgrid">${studs.map(card).join('')}</div>` : '<p class="muted">No students yet.</p>'}</section>
    <section class="card"><h2>Publications</h2><p class="muted">Whole yearbooks, newspapers and magazines. Pick pages or spreads from them when you enter.</p>
    <form class="row" data-form="swAddPub">${inp('name', '', 'placeholder="Like: 2027 Yearbook" required aria-label="Publication name"')}<button class="btn">Add a publication</button></form>
    ${pubs.length ? `<div class="pfgrid">${pubs.map(card).join('')}</div>` : ''}</section>
    ${loose.length ? `<section class="card"><h2>Not sorted yet <span class="muted">${loose.length}</span></h2><p class="muted">Pieces that aren't in anyone's portfolio. Open one to move it.</p>${pieceGrid(loose, true)}</section>` : ''}`);
}
FORM.swAdd = async (f, d) => { const x = await Api.call('libFolderSave', { folder: { name: d.name.trim(), kind: 'student' } }); await libData(true); go('schools/students/' + x.id); };
FORM.swAddPub = async (f, d) => { const x = await Api.call('libFolderSave', { folder: { name: d.name.trim(), kind: 'publication' } }); await libData(true); go('schools/students/' + x.id); };

/* ----- one portfolio ----- */
function pieceGrid(items, move) {
  const D = LIB.data;
  return `<div class="lgrid">${items.map(it => `<div class="litem" data-id="${it.id}">${it.type === 'link' ? `<a class="lthumb" href="${esc(it.url)}" target="_blank" rel="noopener">${thumbHtml('link', '', itemLabel(it))}</a>` : `<button class="lthumb" data-act="libOpenFile" data-id="${it.id}">${thumbHtml(libKind(it), it.thumb, it.name, itemSub(it))}</button>`}
    ${(it.entered || []).length ? `<span class="inuse" title="Entered">Entered: ${esc(inUse(it))}</span>` : ''}
    <textarea rows="2" data-chg="libCap" data-id="${it.id}" placeholder="Caption" aria-label="Caption for ${esc(itemLabel(it))}">${esc(it.caption || '')}</textarea>
    <div class="row tight">${move ? `<select data-chg="pfMove" data-id="${it.id}" aria-label="Move ${esc(itemLabel(it))}">${opt('', 'Move to…', '')}${D.folders.filter(f => f.id !== it.folder).map(f => opt(f.id, f.name, '')).join('')}</select>` : ''}${libKind(it) === 'pdf' ? `<button class="link" data-act="libPages" data-id="${it.id}">Pages</button>` : ''}<button class="link bad" data-act="pfDel" data-id="${it.id}">Delete</button></div></div>`).join('') || '<p class="muted">Nothing here yet.</p>'}</div>`;
}
function portfolioPage(f) {
  if (!f) return page('Student Work', '<p class="card">That portfolio is gone. <a href="#/schools/students">Back to Student Work</a></p>');
  const its = pfItems(f), self = f.kind === 'self', pub = f.kind === 'publication', back = self ? '#/schools' : '#/schools/students';
  return page(`<a href="#/schools">School</a> · ${self ? 'Your Work' : `<a href="#/schools/students">Student Work</a>`}`, `<p class="back"><a href="${back}">‹ ${self ? 'School' : 'Student Work'}</a></p>
    <section class="card"><div class="row"><h1 class="grow">${self ? 'Your Work' : esc(f.name)}</h1>${self ? '' : `<button class="link" data-act="pfRename" data-id="${f.id}">Rename</button>${its.length ? '' : ` <button class="link bad" data-act="pfDelFolder" data-id="${f.id}">Delete</button>`}`}</div>
    <p class="muted">${self ? 'Your own photos, designs and stories, for adviser and faculty contests.' : pub ? 'Add the whole PDF. When you enter, pick the pages or spreads you want.' : `${esc(f.name.split(' ')[0])}'s work, kept all year. Contest entries link here; deleting a piece that's entered isn't allowed until it's taken out of the entry.`}</p>
    <div class="drop big" data-drop="pfDrop" data-id="${f.id}"><label class="bigpick"><input type="file" multiple accept="image/*,application/pdf,.doc,.docx,.txt" data-chg="dropPick" hidden><span class="btn primary">Add photos or files</span></label><p class="muted dragtxt">or drag them here, as many as you like</p></div>
    <form class="linkform" data-form="pfLink" data-id="${f.id}">${inp('url', '', 'type="url" placeholder="https://… a video, podcast, story or site" required aria-label="Link"')}${inp('title', '', 'placeholder="Title" aria-label="Link title"')}<button class="btn">Add link</button></form>
    ${pieceGrid(its, true)}</section>`);
}
DROP.pfDrop = async (files, z) => { await toLibrary(files, z.dataset.id); toast(`Added ${plural(files.length, 'piece')}.`); LIB.stale = true; render(); };
FORM.pfLink = async (f, d) => { await Api.call('libItemLink', { folder: f.dataset.id, url: d.url, title: d.title }); LIB.stale = true; render(); };
CHG.pfMove = async el => { if (!el.value) return; await Api.call('libItemSave', { id: el.dataset.id, patch: { folder: el.value } }); toast('Moved.'); LIB.stale = true; render(); };
ACT.pfDel = async el => { if (!(await ask('Delete this piece from the portfolio?', 'Delete'))) return; await Api.call('libItemDelete', { id: el.dataset.id }); LIB.stale = true; render(); };
ACT.pfRename = async el => { const f = LIB.data.folders.find(x => x.id === el.dataset.id), n = prompt('New name', f.name); if (!n || !n.trim()) return; await Api.call('libFolderSave', { folder: { id: f.id, name: n.trim(), kind: f.kind } }); LIB.stale = true; render(); };
ACT.pfDelFolder = async el => { if (!(await ask('Delete this empty portfolio?', 'Delete'))) return; await Api.call('libFolderDelete', { id: el.dataset.id }); await libData(true); go('schools/students'); };

/* ----- Contest Entries: the contests you're in, and ones you can enter ----- */
async function contestEntriesView() {
  const list = await Api.call('contests'), mine = S.me.entered || [], ids = new Set(mine.map(c => c.id));
  const open = list.filter(c => !ids.has(c.id) && L.regOpen(c, Api.now()));
  return page('<a href="#/schools">School</a> · Contest Entries', `<p class="back"><a href="#/schools">‹ School</a></p><section class="card"><h1>Contest Entries</h1>
    ${mine.length ? `<h2>Your contests</h2><ul class="biglist">${mine.map(c => `<li><a href="#/c/${esc(c.slug)}/school"><b>${esc(c.name)}</b>${c.test ? ' <span class="tag">Test meet</span>' : ''}<span class="go">Open</span></a></li>`).join('')}</ul>` : '<p class="muted">You haven\'t entered a contest yet.</p>'}</section>
    <section class="card"><h2>Enter a contest</h2>${open.length ? `<p class="muted">Pick one, then choose the students who will compete.</p><ul class="biglist">${open.map(c => `<li><a href="#/c/${esc(c.slug)}/school"><b>${esc(c.name)}</b><span class="muted">${esc(c.host || '')}${c.host ? ' · ' : ''}register by ${esc(L.niceDate(c.dates.regDeadline))}</span><span class="go">Enter</span></a></li>`).join('')}</ul>` : '<p class="muted">No contests are taking registrations right now.</p>'}</section>`);
}

/* ===================== inside one contest ===================== */
/* The students a school brought: the registration's list, plus anyone already on an entry (team entries excluded). */
function contestStudents(A) {
  const reg = A.reg, out = (reg.students || []).map(s => Object.assign({}, s));
  for (const r of reg.roster || []) if (!/[&,]/.test(r.name) && !out.some(s => lcs(s.name) === lcs(r.name))) out.push({ name: r.name, div: r.div || '' });
  return out;
}
const divOf = (A, name) => { const s = contestStudents(A).find(x => lcs(x.name) === lcs(name)); return (s && s.div) || ((A.contest.divisions || [])[0] || ''); };
const selfOf = (A, name) => { const s = contestStudents(A).find(x => lcs(x.name) === lcs(name)); return !!(s && s.self); };
const kindOk = (cat, k) => k === 'link' ? cat.accept !== 'file' : cat.accept !== 'link' && (k === 'image' || !isPhotoArea(cat));
function catsTaking(A, kind, name) {
  const c = A.contest, now = Api.now(), regOpen = L.regOpen(c, now), has = new Set(A.reg.roster.filter(r => lcs(r.name) === lcs(name || '')).map(r => r.cat));
  return c.cats.filter(x => x.kind === 'upload' && L.catOpen(c, x, now) && (regOpen || has.has(x.id)) && (!kind || kindOk(x, kind)));
}
const pieceThumbs = (A, r) => { const w = A.work[r.id] || {}; return `${(w.uploads || []).map(u => `<span class="ptn"><button class="link" data-act="openMine" data-path="${esc(u.path)}">${esc(u.name)}</button>${(u.checks || []).map(x => `<span class="flag">${esc(x)}</span>`).join('')}<button class="x" data-act="removeUpload" data-row="${r.id}" data-path="${esc(u.path)}" aria-label="Take out ${esc(u.name)}">×</button></span>`).join('')}${(w.links || []).map(l => `<span class="ptn"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title || l.url)}</a><button class="x" data-act="removeLink" data-row="${r.id}" data-id="${esc(l.id)}" aria-label="Take out link">×</button></span>`).join('')}`; };
function entryLine(A, r, show) {
  const c = A.contest, cat = c.cats.find(x => x.id === r.cat) || {}, open = L.regOpen(c, Api.now()), w = A.work[r.id] || {}, n = (w.uploads || []).length + (w.links || []).length;
  return `<div class="eline"><div class="row tight"><span class="num">${esc(r.num || '—')}</span><b class="grow">${esc(show === 'cat' ? cat.name : r.name)}</b>
    ${c.divisions && c.divisions.length ? `<select data-chg="entDiv" data-row="${r.id}" aria-label="Division" ${open ? '' : 'disabled'}>${c.divisions.map(d => opt(d, d, r.div)).join('')}</select>` : ''}
    ${cat.kind === 'upload' && cat.pieces > 1 ? `<span class="${n >= cat.pieces ? 'ok' : 'muted'} small">${n} of ${cat.pieces} pieces</span>` : ''}${open ? `<button class="link bad small" data-act="entDrop" data-row="${r.id}">Remove entry</button>` : ''}</div>
    ${cat.kind === 'upload' ? `<div class="ptns">${pieceThumbs(A, r) || '<span class="muted small">No work in this entry yet.</span>'}</div>` : `<span class="muted small">${cat.kind === 'inperson' ? 'In person' : 'Timed, on the site or on paper'}</span>`}</div>`;
}
CHG.entDiv = el => Api.call('saveReg', { c: S.data.adv.contest.id, reg: { roster: S.data.adv.reg.roster.map(r => r.id === el.dataset.row ? Object.assign({}, r, { div: el.value }) : r) } }).then(() => { toast('Division saved.'); S.ui.reload = true; render(); });
ACT.entDrop = async el => { const A = S.data.adv, r = A.reg.roster.find(x => x.id === el.dataset.row); if (!(await ask(`Remove ${r.name} from ${(A.contest.cats.find(x => x.id === r.cat) || {}).name}? The work stays in their portfolio.`, 'Remove'))) return; await Api.call('saveReg', { c: A.contest.id, reg: { roster: A.reg.roster.filter(x => x.id !== r.id) } }); S.ui.reload = true; render(); };

/* ----- Upload by Student ----- */
function byStudentList(A) {
  const base = `#/c/${esc(A.contest.slug)}/school`, studs = contestStudents(A);
  return `<p class="muted">Pick a student, then choose work from their portfolio or add new work. Each piece goes to the contest you pick.</p>
    <div class="people">${studs.map(s => { const n = A.reg.roster.filter(r => lcs(r.name) === lcs(s.name)).length; return `<a class="person" href="${base}/student/${encodeURIComponent(s.name)}"><b>${esc(s.name)}${s.self ? ' <span class="tag">You</span>' : ''}</b><span class="muted">${[s.div, n ? plural(n, 'entry', 'entries') : 'No entries yet'].filter(Boolean).join(' · ')}</span></a>`; }).join('')}</div>
    ${addStudentForm(A)}`;
}
function addStudentForm(A) {
  const c = A.contest, have = new Set(contestStudents(A).map(s => lcs(s.name))), lib = (LIB.data ? LIB.data.folders.filter(f => f.kind === 'student') : []).filter(f => !have.has(lcs(f.name)));
  const selfName = A.me.name || A.reg.adviser || 'Your work', selfIn = contestStudents(A).some(s => s.self);
  return `<form class="newstu" data-form="ctAddStudent"><h3>Add a student to this contest</h3><div class="grid2">${field('Student', `<input name="name" list="ctNames" required autocomplete="off" placeholder="Type or pick a name"><datalist id="ctNames">${lib.map(f => `<option value="${esc(f.name)}">`).join('')}</datalist>`)}${c.divisions && c.divisions.length ? field('Division', `<select name="div">${c.divisions.map(d => opt(d, d, '')).join('')}</select>`) : ''}</div>
    <div class="row"><button class="btn">Add</button>${selfIn ? '' : `<button type="button" class="link" data-act="ctAddSelf">Add your own work (${esc(selfName)})</button>`}</div></form>`;
}
FORM.ctAddStudent = async (f, d) => { const A = S.data.adv, name = d.name.trim(); if (!name) return; await ensureFolder(name); await Api.call('saveReg', { c: A.contest.id, reg: { students: (A.reg.students || []).concat({ name, div: d.div || '' }) } }); toast(name + ' added.'); S.ui.reload = true; render(); };
ACT.ctAddSelf = async () => { const A = S.data.adv, name = A.me.name || A.reg.adviser || 'Your work', divs = A.contest.divisions || [], fac = divs.find(d => /faculty|adviser|teacher/i.test(d)) || divs[0] || ''; await ensureFolder(name, true); await Api.call('saveReg', { c: A.contest.id, reg: { students: (A.reg.students || []).concat({ name, div: fac, self: true }) } }); S.ui.reload = true; render(); };

const BS = key => (S.ui.bs = S.ui.bs && S.ui.bs.key === key ? S.ui.bs : { key, sel: [] });
function byStudentPage(A, name) {
  const c = A.contest, base = `#/c/${esc(c.slug)}/school`, self = selfOf(A, name), f = pfOf(name, self), its = pfItems(f), st = BS(c.id + '|' + name);
  const rows = A.reg.roster.filter(r => lcs(r.name) === lcs(name)), here = new Set(rows.map(r => r.id)), divs = c.divisions || [];
  const inThis = it => (it.entered || []).filter(e => e.c === c.id && here.has(e.row)).map(e => e.catName);
  const pickable = its.filter(it => catsTaking(A, libKind(it), name).length);
  const later = x => x.kind === 'upload' && !L.catOpen(c, x, Api.now());      // work not taken yet: enter the student now, send work later
  const other = c.cats.filter(x => (x.kind !== 'upload' || later(x)) && (L.regOpen(c, Api.now()) || rows.some(r => r.cat === x.id)));
  const selCard = (sc, i) => { const it = LIB.data.items.find(x => x.id === sc.lib); if (!it) return ''; const opts = catsTaking(A, libKind(it), name), cat = c.cats.find(x => x.id === sc.cat);
    const checks = cat && libKind(it) === 'image' ? L.photoChecks(c, cat, { w: it.w, h: it.h, taken: it.taken, gray: it.gray, caption: sc.caption }) : [];
    return `<div class="scard"><div class="lthumb">${thumbHtml(libKind(it), it.thumb, itemLabel(it), itemSub(it))}</div><div class="sbody">
      <select data-chg="bsCat" data-i="${i}" aria-label="Contest for ${esc(itemLabel(it))}">${opt('', 'Pick a contest…', sc.cat)}${opts.map(x => opt(x.id, x.name + (x.pieces > 1 ? ` (set of ${x.pieces})` : ''), sc.cat)).join('')}</select>
      ${it.type !== 'link' ? `<textarea rows="2" data-inp="bsCap" data-i="${i}" placeholder="Caption" aria-label="Caption">${esc(sc.caption)}</textarea>` : ''}${checks.map(x => `<div class="flag">${esc(x)}</div>`).join('')}${sc.error ? `<div class="flag bad">${esc(sc.error)}</div>` : ''}</div>
      <button class="x" data-act="bsUnsel" data-i="${i}" aria-label="Don't enter this">×</button></div>`; };
  return `<p class="back"><a href="${base}/student">‹ All students</a></p>
    <div class="whobar"><b>${esc(name)}</b>${divs.length ? `<label class="mini">Division <select data-chg="bsDiv" data-k="${esc(name)}">${divs.map(d => opt(d, d, divOf(A, name))).join('')}</select></label>` : ''}<a class="link small" href="${f ? '#/schools/' + (self ? 'mine' : 'students/' + f.id) : '#/schools/students'}">Open portfolio</a></div>
    ${rows.length ? `<h2>Entered in this contest</h2>${rows.map(r => entryLine(A, r, 'cat')).join('')}` : ''}
    <h2>Add work</h2>
    <p class="muted">Tap pieces from ${esc(name.split(' ')[0])}'s portfolio, or add new work; new work is saved to the portfolio too.</p>
    ${pickable.length ? `<div class="ptogs big">${pickable.map(it => { const on = st.sel.some(x => x.lib === it.id), used = inThis(it); return `<button class="ptog${on ? ' on' : ''}" data-act="bsTog" data-id="${it.id}" aria-pressed="${on}" title="${esc(itemLabel(it))}">${thumbHtml(libKind(it), it.thumb, itemLabel(it), '')}${used.length ? `<span class="used">In ${esc(used.join(', '))}</span>` : ''}${on ? '<span class="badge">✓</span>' : ''}</button>`; }).join('')}</div>` : `<p class="muted">${its.length ? 'Nothing in the portfolio fits a contest that\'s open.' : 'The portfolio is empty.'}</p>`}
    <div class="drop" data-drop="bsDrop" data-k="${esc(name)}"><label class="bigpick"><input type="file" multiple accept="image/*,application/pdf,.doc,.docx,.txt" data-chg="dropPick" hidden><span class="btn">Add photos or files</span></label><span class="muted dragtxt"> or drag many here at once</span></div>
    <div class="wopts"><button class="btn small" data-act="bsLinkOpen">Add a link</button><button class="btn small" data-act="bsPub" data-k="${esc(name)}">Pages from a publication</button></div>
    ${S.ui.bsLink ? `<form class="linkform" data-form="bsLink" data-k="${esc(name)}">${inp('url', '', 'type="url" placeholder="https://… video, podcast, story or site" required aria-label="Link"')}${inp('title', '', 'placeholder="Title" aria-label="Link title"')}<button class="btn">Add link</button></form>` : ''}
    ${st.sel.length ? `<h3>Pick a contest for each piece</h3><p class="muted small">Pieces you put in the same set contest (a portfolio or photo story) become one entry, in the order you picked them.</p><div class="scards">${st.sel.map(selCard).join('')}</div>
      <div class="wnav"><button class="link" data-act="bsClear">Clear</button><button class="btn primary" data-act="bsEnter" data-k="${esc(name)}">Enter ${plural(st.sel.length, 'piece')}</button></div>` : ''}
    ${other.length ? `<h3>Enter without work for now</h3><p class="muted small">Timed and in-person contests, and contests whose work isn't taken yet.</p><div class="checks">${other.map(x => { const on = rows.some(r => r.cat === x.id); return `<label class="check"><input type="checkbox" data-chg="bsOther" data-cat="${x.id}" data-k="${esc(name)}"${on ? ' checked' : ''}${L.regOpen(c, Api.now()) ? '' : ' disabled'}> ${esc(x.name)}${later(x) ? ` <span class="muted small">(work from ${esc(L.niceDate(L.catDates(c, x).from))})</span>` : ''}</label>`; }).join('')}</div>` : ''}`;
}
ACT.bsTog = el => { const st = S.ui.bs, i = st.sel.findIndex(x => x.lib === el.dataset.id); if (i >= 0) st.sel.splice(i, 1); else { const it = LIB.data.items.find(x => x.id === el.dataset.id), opts = catsTaking(S.data.adv, libKind(it), st.key.split('|')[1]); st.sel.push({ lib: it.id, cat: opts.length === 1 ? opts[0].id : (S.ui.bsLast && opts.some(o => o.id === S.ui.bsLast) ? S.ui.bsLast : ''), caption: it.caption || '' }); } render(); };
ACT.bsUnsel = el => { S.ui.bs.sel.splice(+el.dataset.i, 1); render(); };
ACT.bsClear = () => { S.ui.bs.sel = []; render(); };
CHG.bsCat = el => { const sc = S.ui.bs.sel[+el.dataset.i]; sc.cat = el.value; sc.error = ''; if (el.value) S.ui.bsLast = el.value; render(); };
INP.bsCap = el => { S.ui.bs.sel[+el.dataset.i].caption = el.value; };
CHG.bsDiv = async el => { const A = S.data.adv, list = contestStudents(A).map(s => lcs(s.name) === lcs(el.dataset.k) ? Object.assign({}, s, { div: el.value }) : s); await Api.call('saveReg', { c: A.contest.id, reg: { students: list } }); toast('Division saved for new entries.'); S.ui.reload = true; render(); };
ACT.bsLinkOpen = () => { S.ui.bsLink = !S.ui.bsLink; render(); };
async function bsAddNew(name, ids) { const st = S.ui.bs; await libData(true); for (const id of ids) { const it = LIB.data.items.find(x => x.id === id), opts = it ? catsTaking(S.data.adv, libKind(it), name) : []; if (it && opts.length) st.sel.push({ lib: id, cat: opts.length === 1 ? opts[0].id : '', caption: it.caption || '' }); } render(); }
DROP.bsDrop = async (files, z) => { const name = z.dataset.k, f = await ensureFolder(name, selfOf(S.data.adv, name)), made = await toLibrary(files, f.id); toast(`Saved ${plural(made.length, 'piece')} to ${name}'s portfolio.`); await bsAddNew(name, made.map(x => x.id)); };
FORM.bsLink = async (fm, d) => { const name = fm.dataset.k, f = await ensureFolder(name, selfOf(S.data.adv, name)), it = await Api.call('libItemLink', { folder: f.id, url: d.url, title: d.title }); S.ui.bsLink = false; await bsAddNew(name, [it.id]); };
ACT.bsPub = async el => { const name = el.dataset.k, ids = await pubPagesTo(name); if (ids.length) await bsAddNew(name, ids); };
/* Pick pages from a publication; each pick is cut into its own PDF in the student's portfolio. */
async function pubPagesTo(name) {
  await libData(true); const pubs = LIB.data.items.filter(i => libKind(i) === 'pdf');
  if (!pubs.length) { toast('Add a publication PDF under Student Work › Publications first.', 'bad', 7000); return []; }
  const [id] = await pickFromLibrary({ kinds: ['pdf'], multi: false, title: 'Which publication?', folder: (LIB.data.folders.find(f => f.kind === 'publication') || {}).id || '' }); if (!id) return [];
  const it = LIB.data.items.find(i => i.id === id), picks = await pickPages(it); if (!picks.length) return [];
  const f = await ensureFolder(name, selfOf(S.data.adv, name)), bytes = await libBytes(it), out = [];
  for (const pk of picks) {
    const pdf = await extractPages(bytes, pk.pages, pk.spread), label = pageLabel(pk.pages) + (pk.spread ? ' spread' : '');
    const x = await uploadFile(new File([pdf], `${it.name.replace(/\.pdf$/i, '')} ${label}.pdf`, { type: 'application/pdf' }), { kind: 'lib', target: f.id, meta: { from: it.id, fromPages: label } }); out.push(x.id);
  }
  toast(`Saved ${plural(out.length, 'page selection')} to ${name}'s portfolio.`); return out;
}
ACT.bsEnter = async el => {
  const A = S.data.adv, name = el.dataset.k, st = S.ui.bs, todo = st.sel.filter(x => x.cat);
  if (todo.length < st.sel.length) { toast(`Pick a contest for ${plural(st.sel.length - todo.length, 'piece')}, or take ${st.sel.length - todo.length === 1 ? 'it' : 'them'} out with ×.`, 'bad'); return; }
  el.disabled = true;
  try {
    const r = await Api.call('enterItems', { c: A.contest.id, items: todo.map(x => ({ lib: x.lib, cat: x.cat, caption: x.caption, name, div: divOf(A, name), self: selfOf(A, name) })) });
    const bad = []; r.results.forEach((x, i) => { if (!x.ok) { todo[i].error = x.error; bad.push(todo[i]); } });
    st.sel = bad; toast(bad.length ? `${plural(r.entered, 'piece')} entered; ${bad.length} need a fix.` : `Entered ${plural(r.entered, 'piece')} for ${name}.`, bad.length ? 'bad' : '', 6000);
    S.ui.reload = true; LIB.stale = true; render();
  } finally { el.disabled = false; }
};
CHG.bsOther = async el => {
  const A = S.data.adv, name = el.dataset.k, cat = el.dataset.cat;
  if (el.checked) { const r = await Api.call('enterItems', { c: A.contest.id, items: [{ cat, name, div: divOf(A, name) }] }); if (!r.results[0].ok) { toast(r.results[0].error, 'bad', 7000); el.checked = false; return; } toast(`${name} is entered: ${r.results[0].num}.`); }
  else { const row = A.reg.roster.find(r => r.cat === cat && lcs(r.name) === lcs(name)); if (row) await Api.call('saveReg', { c: A.contest.id, reg: { roster: A.reg.roster.filter(x => x.id !== row.id) } }); }
  S.ui.reload = true; render();
};

/* ----- Upload by Category ----- */
function byCategoryList(A) {
  const c = A.contest, base = `#/c/${esc(c.slug)}/school`, now = Api.now(), regOpen = L.regOpen(c, now), areas = Object.keys(L.AREAS).filter(a => c.cats.some(x => x.area === a));
  const line = x => { const n = A.reg.roster.filter(r => r.cat === x.id).length, open = x.kind === 'upload' ? L.catOpen(c, x, now) : regOpen;
    return `<li><a href="${base}/category/${x.id}"><b>${esc(x.name)}</b><span class="muted">${n ? plural(n, 'entry', 'entries') + ' · ' : ''}${esc(catFacts(x, c).slice(0, 2).join(' · '))}${open ? '' : ' · <span class="bad">not taking entries now</span>'}</span><span class="go">${n ? 'Open' : 'Enter'}</span></a></li>`; };
  return `<p class="muted">Pick a contest, then add work from student portfolios or drop in new work and say whose it is.</p>
    ${areas.map(a => { const cats = c.cats.filter(x => x.area === a), n = A.reg.roster.filter(r => cats.some(x => x.id === r.cat)).length; return `<details class="area"${n || areas.length < 3 ? ' open' : ''}><summary>${esc(L.AREAS[a])} <span class="muted">${plural(cats.length, 'contest')}${n ? ' · ' + plural(n, 'entry', 'entries') : ''}</span></summary><ul class="biglist">${cats.map(line).join('')}</ul></details>`; }).join('')}`;
}
const BC = key => (S.ui.bc = S.ui.bc && S.ui.bc.key === key ? S.ui.bc : { key, cards: [], who: '' });
function byCategoryPage(A, catId) {
  const c = A.contest, base = `#/c/${esc(c.slug)}/school`, cat = c.cats.find(x => x.id === catId); if (!cat) return '<p>That contest is gone.</p>';
  const rows = A.reg.roster.filter(r => r.cat === cat.id), studs = contestStudents(A), divs = c.divisions || [], now = Api.now(), regOpen = L.regOpen(c, now), st = BC(c.id + '|' + cat.id);
  const head = `<p class="back"><a href="${base}/category">‹ All contests</a></p><h2>${esc(cat.name)}</h2><p class="muted small">${esc(catFacts(cat, c).join(' · '))}</p>${cat.kind === 'upload' ? uploadRules(c, cat) : ''}
    ${rows.length ? `<h3>Your entries</h3>${rows.map(r => entryLine(A, r, 'name')).join('')}` : ''}`;
  if (cat.kind !== 'upload') {
    const left = studs.filter(s2 => !rows.some(r => lcs(r.name) === lcs(s2.name)));
    return head + (regOpen ? `<h3>Enter students</h3>${left.length ? `<form data-form="bcTimed" data-cat="${cat.id}"><div class="checks col">${left.map(s => `<label class="check"><input type="checkbox" name="who" value="${esc(s.name)}"> ${esc(s.name)}${divs.length ? ` <span class="muted small">${esc(s.div || divs[0])}</span>` : ''}</label>`).join('')}</div><button class="btn primary">Enter checked students</button></form>` : '<p class="muted">Every student in this contest is entered. Add students under Students in this contest.</p>'}` : `<p class="note">Registration closed ${esc(L.niceDate(c.dates.regDeadline))}.</p>`);
  }
  const left = studs.filter(s => !rows.some(r => lcs(r.name) === lcs(s.name)));
  const reserve = regOpen && left.length ? `<details class="reserve"${L.catOpen(c, cat, now) ? '' : ' open'}><summary><b>Enter students now, add their work later</b></summary><form data-form="bcTimed" data-cat="${cat.id}"><div class="checks col">${left.map(s => `<label class="check"><input type="checkbox" name="who" value="${esc(s.name)}"> ${esc(s.name)}${divs.length ? ` <span class="muted small">${esc(s.div || divs[0])}</span>` : ''}</label>`).join('')}</div><button class="btn">Enter checked students</button></form></details>` : '';
  if (!L.catOpen(c, cat, now)) { const d = L.catDates(c, cat); return head + `<p class="note">Work for ${esc(cat.name)} is taken ${esc(L.niceDate(d.from))} to ${esc(L.niceDate(d.to))}.${regOpen ? ' You can enter students now and add their work then.' : ''}</p>${reserve}`; }
  const who = st.who && studs.some(s => s.name === st.who) ? st.who : '', f = who ? pfOf(who, selfOf(A, who)) : null, fit = it => kindOk(cat, libKind(it));
  const card = (cd, i) => { const it = LIB.data.items.find(x => x.id === cd.lib); if (!it) return ''; const checks = libKind(it) === 'image' ? L.photoChecks(c, cat, { w: it.w, h: it.h, taken: it.taken, gray: it.gray, caption: cd.caption }) : [];
    return `<div class="scard"><div class="lthumb">${thumbHtml(libKind(it), it.thumb, itemLabel(it), itemSub(it))}</div><div class="sbody">
      <select data-chg="bcWho" data-i="${i}" aria-label="Whose work is ${esc(itemLabel(it))}">${opt('', 'Whose work is this?', cd.name)}${studs.map(s => opt(s.name, s.name, cd.name)).join('')}</select>
      ${divs.length ? `<select data-chg="bcDiv" data-i="${i}" aria-label="Division">${divs.map(d => opt(d, d, cd.div || (cd.name ? divOf(A, cd.name) : divs[0]))).join('')}</select>` : ''}
      ${it.type !== 'link' ? `<textarea rows="2" data-inp="bcCap" data-i="${i}" placeholder="Caption" aria-label="Caption">${esc(cd.caption)}</textarea>` : ''}${checks.map(x => `<div class="flag">${esc(x)}</div>`).join('')}${cd.error ? `<div class="flag bad">${esc(cd.error)}</div>` : ''}</div>
      <button class="x" data-act="bcUnsel" data-i="${i}" aria-label="Don't enter this">×</button></div>`; };
  return head + `<h3>Add entries</h3>
    <div class="row tight"><label class="mini">From the portfolio of <select data-chg="bcWhoPick" aria-label="Student portfolio">${opt('', 'Pick a student…', who)}${studs.map(s => opt(s.name, s.name, who)).join('')}</select></label></div>
    ${who ? (pfItems(f).filter(fit).length ? `<div class="ptogs big">${pfItems(f).filter(fit).map(it => { const on = st.cards.some(x => x.lib === it.id); return `<button class="ptog${on ? ' on' : ''}" data-act="bcTog" data-id="${it.id}" data-k="${esc(who)}" aria-pressed="${on}" title="${esc(itemLabel(it))}">${thumbHtml(libKind(it), it.thumb, itemLabel(it), '')}${on ? '<span class="badge">✓</span>' : ''}</button>`; }).join('')}</div>` : `<p class="muted">Nothing in ${esc(who)}'s portfolio fits ${esc(cat.name)}.</p>`) : ''}
    ${cat.accept !== 'link' ? `<div class="drop" data-drop="bcDrop"><label class="bigpick"><input type="file" multiple accept="${isPhotoArea(cat) ? 'image/*' : 'image/*,application/pdf,.doc,.docx,.txt'}" data-chg="dropPick" hidden><span class="btn">Add photos or files</span></label><span class="muted dragtxt"> or drag many here; then say whose each one is</span></div>` : ''}
    ${cat.accept !== 'file' ? `<form class="linkform" data-form="bcLink">${inp('url', '', 'type="url" placeholder="https://… link to the entry" required aria-label="Link"')}${inp('title', '', 'placeholder="Title" aria-label="Link title"')}<button class="btn">Add link</button></form>` : ''}
    ${st.cards.length ? `<div class="scards">${st.cards.map(card).join('')}</div><div class="wnav"><button class="link" data-act="bcClear">Clear</button><button class="btn primary" data-act="bcEnter" data-cat="${cat.id}">Enter ${plural(st.cards.length, 'piece')}</button></div>` : ''}${reserve}`;
}
CHG.bcWhoPick = el => { S.ui.bc.who = el.value; render(); };
ACT.bcTog = el => { const st = S.ui.bc, i = st.cards.findIndex(x => x.lib === el.dataset.id); if (i >= 0) st.cards.splice(i, 1); else { const it = LIB.data.items.find(x => x.id === el.dataset.id); st.cards.push({ lib: it.id, name: el.dataset.k, div: divOf(S.data.adv, el.dataset.k), caption: it.caption || '' }); } render(); };
ACT.bcUnsel = el => { S.ui.bc.cards.splice(+el.dataset.i, 1); render(); };
ACT.bcClear = () => { S.ui.bc.cards = []; render(); };
CHG.bcWho = el => { const cd = S.ui.bc.cards[+el.dataset.i]; cd.name = el.value; cd.div = el.value ? divOf(S.data.adv, el.value) : ''; cd.error = ''; render(); };
CHG.bcDiv = el => { S.ui.bc.cards[+el.dataset.i].div = el.value; };
INP.bcCap = el => { S.ui.bc.cards[+el.dataset.i].caption = el.value; };
/* Dropped files go to the library first (not in a portfolio yet); entering moves each into its student's portfolio. */
DROP.bcDrop = async files => { const made = await toLibrary(files, ''); await libData(true); for (const it of made) S.ui.bc.cards.push({ lib: it.id, name: '', div: '', caption: it.caption || '', loose: true }); toast(`Added ${plural(made.length, 'piece')}. Now say whose each one is.`); render(); };
FORM.bcLink = async (f, d) => { const it = await Api.call('libItemLink', { folder: '', url: d.url, title: d.title }); await libData(true); S.ui.bc.cards.push({ lib: it.id, name: '', div: '', caption: '', loose: true }); render(); };
ACT.bcEnter = async el => {
  const A = S.data.adv, st = S.ui.bc, cat = el.dataset.cat, need = st.cards.filter(x => !x.name);
  if (need.length) { toast(`Say whose work ${need.length === 1 ? 'one piece is' : need.length + ' pieces are'}.`, 'bad'); return; }
  el.disabled = true;
  try {
    for (const cd of st.cards.filter(x => x.loose)) { const f = await ensureFolder(cd.name, selfOf(A, cd.name)); await Api.call('libItemSave', { id: cd.lib, patch: { folder: f.id } }); cd.loose = false; }
    const r = await Api.call('enterItems', { c: A.contest.id, items: st.cards.map(x => ({ lib: x.lib, cat, name: x.name, div: x.div || divOf(A, x.name), caption: x.caption, self: selfOf(A, x.name) })) });
    const bad = []; r.results.forEach((x, i) => { if (!x.ok) { st.cards[i].error = x.error; bad.push(st.cards[i]); } });
    st.cards = bad; toast(bad.length ? `${plural(r.entered, 'piece')} entered; ${bad.length} need a fix.` : `Entered ${plural(r.entered, 'piece')}.`, bad.length ? 'bad' : '', 6000);
    S.ui.reload = true; LIB.stale = true; render();
  } finally { el.disabled = false; }
};
FORM.bcTimed = async f => {
  const A = S.data.adv, who = $$('input[name=who]:checked', f).map(x => x.value); if (!who.length) { toast('Check at least one student.'); return; }
  const r = await Api.call('enterItems', { c: A.contest.id, items: who.map(name => ({ cat: f.dataset.cat, name, div: divOf(A, name) })) });
  const bad = r.results.filter(x => !x.ok); toast(bad.length ? bad.map(x => x.error).join(' ') : `Entered ${plural(r.entered, 'student')}.`, bad.length ? 'bad' : '', 7000); S.ui.reload = true; render();
};

/* ----- students in this contest ----- */
function studentsPanel(A) {
  const c = A.contest, studs = contestStudents(A), divs = c.divisions || [], open = L.regOpen(c, Api.now());
  return `<p class="muted">The students competing for your school. Their division is used for new entries; you can change any entry's division under Entries and numbers.</p>
    <ul class="biglist">${studs.map(s => { const n = A.reg.roster.filter(r => lcs(r.name) === lcs(s.name)).length; return `<li><div><b>${esc(s.name)}${s.self ? ' <span class="tag">You</span>' : ''}</b>${divs.length ? `<select data-chg="stuDiv" data-k="${esc(s.name)}" aria-label="Division for ${esc(s.name)}"${open ? '' : ' disabled'}>${divs.map(d => opt(d, d, s.div || divs[0])).join('')}</select>` : ''}<span class="muted">${n ? plural(n, 'entry', 'entries') : 'No entries'}</span>${!n && open ? `<button class="link bad small" data-act="stuDrop" data-k="${esc(s.name)}">Remove</button>` : ''}</div></li>`; }).join('') || '<li class="muted">No students yet.</li>'}</ul>
    ${open ? addStudentForm(A) : '<p class="muted">Registration is closed.</p>'}`;
}
CHG.stuDiv = el => CHG.bsDiv(el);
ACT.stuDrop = async el => { const A = S.data.adv; await Api.call('saveReg', { c: A.contest.id, reg: { students: contestStudents(A).filter(s => lcs(s.name) !== lcs(el.dataset.k)) } }); S.ui.reload = true; render(); };

/* ----- every entry, with numbers ----- */
function entriesPage(A) {
  const c = A.contest, base = `#/c/${esc(c.slug)}/school`, used = c.cats.filter(x => A.reg.roster.some(r => r.cat === x.id));
  return `<p class="muted">Every entry and its contestant number. Removing a piece takes it out of the entry; it stays in the student's portfolio.</p>
    ${used.map(cat => `<div class="ucat"><h3><a href="${base}/category/${cat.id}">${esc(cat.name)}</a></h3>${A.reg.roster.filter(r => r.cat === cat.id).map(r => entryLine(A, r, 'name') + (cat.kind === 'upload' ? addPieceHtml(A, cat, r) : '')).join('')}</div>`).join('') || '<p class="muted">No entries yet. Use Upload by Student or Upload by Category.</p>'}
    ${(A.reg.roster || []).length ? `<p><button class="btn" data-act="printNumbers">Print contestant numbers</button></p>` : ''}`;
}
/* A quick add right on an entry; the file still goes to the student's portfolio first. */
function addPieceHtml(A, cat, r) {
  const c = A.contest, w = A.work[r.id] || {}, have = (w.uploads || []).length + (w.links || []).length, cap = cat.pieces > 1 ? cat.pieces * (cat.maxPer || 1) : cat.maxPer;
  if (!L.catOpen(c, cat, Api.now()) || (cap && have >= cap)) return '';
  return `<details class="uadd"${have ? '' : ' open'}><summary class="link small">${have ? 'Add another piece' : 'Add a piece'}</summary>${cat.caption !== 'none' && cat.accept !== 'link' ? `<textarea rows="2" placeholder="${cat.caption === 'full' ? 'Caption: action, background and a direct quote' : 'Caption'}" data-cap="${r.id}" aria-label="Caption for ${esc(r.name)}"></textarea>` : ''}
    ${cat.accept !== 'file' ? `<div class="row tight"><input type="url" placeholder="https://… link to the entry" data-url="${r.id}" aria-label="Link for ${esc(r.name)}"><input placeholder="Title (optional)" data-title="${r.id}" aria-label="Title for ${esc(r.name)}"><button class="btn" data-act="addLink" data-row="${r.id}">Add link</button></div>` : ''}
    ${cat.accept !== 'link' ? `<label class="btn file">Upload ${isPhotoArea(cat) ? 'photo' : 'file'}<input type="file" accept="${isPhotoArea(cat) ? 'image/*' : 'application/pdf,image/*,.doc,.docx,.txt'}" data-chg="entryFile" data-row="${r.id}" hidden></label>` : ''}</details>`;
}
async function enterOne(r, libId, caption) {
  const A = S.data.adv, res = await Api.call('enterItems', { c: A.contest.id, items: [{ lib: libId, cat: r.cat, name: r.name, div: r.div, caption, self: selfOf(A, r.name) }] });
  if (!res.results[0].ok) throw new Error(res.results[0].error); S.ui.reload = true; render();
}
CHG.entryFile = async el => {
  const f0 = el.files[0]; if (!f0) return; const A = S.data.adv, r = A.reg.roster.find(x => x.id === el.dataset.row), cap = $(`[data-cap="${r.id}"]`);
  const folder = await ensureFolder(r.name, selfOf(A, r.name)), [it] = await toLibrary([f0], folder.id, () => ({ caption: cap ? cap.value : '' }));
  await enterOne(r, it.id, cap ? cap.value : ''); toast('Uploaded to the entry and ' + r.name + '\'s portfolio.');
};
ACT.addLink = async el => {
  const A = S.data.adv, r = A.reg.roster.find(x => x.id === el.dataset.row), url = $(`[data-url="${r.id}"]`).value.trim(), title = $(`[data-title="${r.id}"]`).value.trim(), cap = $(`[data-cap="${r.id}"]`);
  if (!/^https?:\/\/\S+\.\S+/.test(url)) { toast('Paste the full link, starting with https://', 'bad'); return; }
  const folder = await ensureFolder(r.name, selfOf(A, r.name)), it = await Api.call('libItemLink', { folder: folder.id, url, title });
  await enterOne(r, it.id, cap ? cap.value : ''); toast('Link added.');
};
ACT.printNumbers = () => {
  const A = S.data.adv, c = A.contest, w = window.open('', '_blank');
  w.document.write(`<title>Contestant numbers</title><style>body{font:14px system-ui;margin:36px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}</style><h1>${esc(c.name)}</h1><p>${esc(A.reg.school)}</p>
    <table><thead><tr><th>Number</th><th>Student</th><th>Contest</th><th>Division</th></tr></thead><tbody>${A.reg.roster.map(r => `<tr><td>${esc(r.num)}</td><td>${esc(r.name)}</td><td>${esc((c.cats.find(x => x.id === r.cat) || {}).name || '')}</td><td>${esc(r.div || '')}</td></tr>`).join('')}</tbody></table>`);
  w.document.close(); w.print();
};

/* ===================== the contest manager downloads entries (copies; portfolios keep the originals) ===================== */
const CRC32 = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
/* A plain zip (stored, not compressed: photos and PDFs are compressed already). */
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
  const u16 = n => [n & 255, (n >>> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = CRC32(data);
    const head = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)]);
    parts.push(head, name, data);
    dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), name);
    off += head.length + name.length + data.length;
  }
  const dirLen = dir.reduce((n, p) => n + p.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(dirLen), ...u32(off), ...u16(0)]);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}
const fsafe = s => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
async function downloadEntries(cid, cat, blind) {
  const r = await Api.call('entryFiles', { c: cid, cat: cat || '' }), files = [], links = [];
  if (!r.files.length) { toast('No entries to download yet.'); return; }
  let i = 0;
  for (const x of r.files) {
    if (x.link) { links.push(`${x.cat}\t${x.num}\t${blind ? '' : x.name + '\t' + x.school + '\t'}${x.title}\t${x.link}`); continue; }
    toast(`Downloading ${++i} of ${r.files.filter(y => !y.link).length}…`, 'wait');
    const res = await fetch(x.url); if (!res.ok) continue;
    const ext = (x.file.match(/\.[a-z0-9]{1,5}$/i) || [''])[0] || ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' }[x.type] || '');
    files.push({ name: `${fsafe(x.cat)}/${fsafe(x.num)}${blind ? '' : ' ' + fsafe(x.name) + ' - ' + fsafe(x.school)}${x.div && !blind ? ' (' + fsafe(x.div) + ')' : ''}${ext}`, data: new Uint8Array(await res.arrayBuffer()) });
  }
  if (links.length) files.push({ name: 'Links.txt', data: new TextEncoder().encode((blind ? 'Contest\tNumber\tTitle\tLink\n' : 'Contest\tNumber\tStudent\tSchool\tTitle\tLink\n') + links.join('\n')) });
  const a = document.createElement('a'); a.href = URL.createObjectURL(makeZip(files)); a.download = fsafe(r.contest) + (blind ? ' (numbers only)' : '') + '.zip'; document.body.appendChild(a); a.click(); a.remove();
  toast(`Downloaded ${plural(files.length, 'file')}. Schools' portfolios keep the originals.`);
}
