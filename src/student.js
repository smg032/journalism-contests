/* ---------- Students: join with a code, then write, headline or copy edit on the site ---------- */
const STU = { data: null, dirty: false, saving: false, timer: 0, saveT: 0, tool: 'pen', sym: null, part: 1, story: 0 };
const stuKey = () => lsGet('stu', null);

function studentView(r) {
  if (r[0] === 'go') return joinView(r[1]);
  const k = stuKey(); if (!k) { location.hash = '#/go'; return ''; }
  if (!STU.data) { loadStudent(); return `<main class="wrap"><p class="muted">Loading your contest…</p></main>`; }
  const d = STU.data;
  if (d.submitted) return `<main class="wrap"><section class="card narrow done"><h1>Turned in</h1><p>${esc(d.cat.name)}, contestant ${esc(d.num)}.</p><p>Your entry was saved ${d.savedAt ? esc(fmtStamp(d.savedAt)) : ''}. You can close this page.</p><button class="link" data-act="stuLeave">Join a different contest</button></section></main>`;
  const body = { writing: writeScreen, headline: headScreen, copyedit: copyScreen }[d.cat.kind](d);
  return `<header class="sbar"><b>${esc(d.cat.name)}</b><span class="muted">Contestant ${esc(d.num)}</span><span class="grow"></span><span id="savestate" class="muted">${d.savedAt ? 'Saved' : 'Not saved yet'}</span><span id="timer" class="timer">${fmtTime(d.endsAt - Api.now())}</span></header>
    <main class="swrap">${body}</main>`;
}
function joinView(code) {
  const j = S.ui.join;
  if (j && j.students) return `<main class="wrap"><section class="card narrow"><h1>${esc(j.cat)}</h1><p class="muted">${esc(j.contest)} · ${esc(j.school)}</p><h2>Pick your name</h2>
    <div class="names">${j.students.map(s => `<button class="btn" data-act="pickName" data-row="${s.row}">${esc(s.name)}</button>`).join('')}</div>
    <p class="muted">Don't see your name? Tell your adviser.</p></section></main>`;
  return `<main class="wrap"><section class="card narrow"><h1>${esc(S.site)}</h1><h2>Join a timed contest</h2>
    <form data-form="joinCode">${field('Join code from your adviser', `<input name="code" value="${esc(code || '')}" autocomplete="off" autocapitalize="characters" required class="codein" maxlength="8">`)}<button class="btn primary">Join</button></form>
    <p class="muted">No account needed. Never type your name or school into your entry; your contestant number identifies you.</p></section></main>`;
}
FORM.joinCode = async (f, d) => { S.ui.join = Object.assign(await Api.call('join', { code: d.code }), { code: d.code.toUpperCase() }); render(); };
ACT.pickName = async el => { const j = S.ui.join, r = await Api.call('joinAs', { code: j.code, row: el.dataset.row }); lsSet('stu', { code: j.code, token: r.token }); S.ui.join = null; STU.data = null; location.hash = '#/write'; };
ACT.stuLeave = () => { lsSet('stu', null); STU.data = null; location.hash = '#/go'; };

async function loadStudent() {
  try { STU.data = await Api.call('studentLoad', stuKey()); STU.data.data = STU.data.data || {}; render(); }
  catch (e) { toast(e.message, 'bad', 8000); lsSet('stu', null); location.hash = '#/go'; }
}
function afterStudent() {
  clearInterval(STU.timer);
  if (!STU.data || STU.data.submitted || route()[0] !== 'write') return;
  STU.timer = setInterval(tick, 500); tick();
  if (STU.data.cat.kind === 'copyedit') wirePaper();
}
function tick() {
  const d = STU.data, t = $('#timer'); if (!d || !t) return;
  const left = d.endsAt - Api.now(); t.textContent = fmtTime(left); t.classList.toggle('low', left < 5 * 60000);
  if (left <= 0 && !d.submitted && !STU.saving) { save(true, true); }
  else if (STU.dirty && Date.now() - STU.saveT > 2500) save(false);
  else if (!STU.saving && Date.now() - (STU.pingT || 0) > 15000) ping();
}
async function ping() {
  STU.pingT = Date.now();
  try { const r = await Api.call('studentPing', stuKey()), d = STU.data; if (!d) return; if (r.endsAt) d.endsAt = r.endsAt; if (r.submitted && !d.submitted) { d.submitted = true; clearInterval(STU.timer); render(); } } catch (e) { /* try again soon */ }
}
function markDirty() { STU.dirty = true; const s = $('#savestate'); if (s) s.textContent = 'Unsaved changes'; }
async function save(submit, timeUp) {
  const d = STU.data; if (!d || STU.saving) return; STU.saving = true; STU.saveT = Date.now();
  const s = $('#savestate'); if (s) s.textContent = 'Saving…';
  try {
    const r = await Api.call('studentSave', Object.assign({ data: d.data, submit: !!submit }, stuKey()));
    STU.dirty = false; d.savedAt = r.savedAt; d.endsAt = r.endsAt;
    if (r.submitted) { d.submitted = true; clearInterval(STU.timer); if (timeUp) toast('Time is up. Your entry was turned in.', '', 8000); render(); return; }
    const s2 = $('#savestate'); if (s2) s2.textContent = 'Saved ' + new Date(r.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  } catch (e) {
    const s2 = $('#savestate'); if (s2) s2.textContent = 'Not saved: ' + e.message;
    if (/Time is up|already turned in/.test(e.message)) { d.submitted = true; clearInterval(STU.timer); render(); }
  } finally { STU.saving = false; }
}
ACT.turnIn = async () => { if (!(await ask('Turn in your entry now? You can\'t change it after.', 'Turn it in'))) return; await save(true); };
ACT.stuFile = async el => { const r = await Api.call('fileUrl', Object.assign({ c: '', path: el.dataset.path }, stuKey(), { c: el.dataset.path.split('/')[0] })); window.open(r.url, '_blank', 'noopener'); };
const fileBtns = d => ((d.prompt || {}).files || []).map(f => `<button class="btn small" data-act="stuFile" data-path="${esc(f.path)}">Download prompt (PDF)</button>`).join(' ');

/* ----- news, feature and editorial ----- */
function writeScreen(d) {
  const text = d.data.text || '', words = (text.match(/\S+/g) || []).length;
  return `<div class="twocol"><section class="sheet"><h2>Fact sheet</h2>${fileBtns(d)}${mdLite((d.prompt || {}).text || 'The prompt is not posted yet.')}</section>
    <section class="editor"><textarea id="story" data-inp="storyText" spellcheck="true" aria-label="Your story" placeholder="Write your story here. Don't include your name or school.">${esc(text)}</textarea>
    <div class="row"><span class="muted" id="wc">${plural(words, 'word')}</span><span class="grow"></span><button class="btn primary" data-act="turnIn">Turn in</button></div></section></div>`;
}
INP.storyText = el => { STU.data.data.text = el.value; markDirty(); const w = $('#wc'); if (w) w.textContent = plural((el.value.match(/\S+/g) || []).length, 'word'); };

/* ----- headlines ----- */
function headScreen(d) {
  const st = (d.prompt || {}).stories || [], i = Math.min(STU.story, Math.max(0, st.length - 1)), s = st[i];
  const heads = d.data.heads = d.data.heads || st.map(x => x.lines.map(() => ''));
  if (!s) return '<p class="card">The stories are not posted yet.</p>';
  const done = k => st[k].lines.every((l, j) => L.lineStatus((heads[k] || [])[j] || '', l.min, l.max).state === 'ok');
  return `<div class="twocol"><section class="sheet"><h2>Story ${i + 1} of ${st.length}</h2>${fileBtns(d)}${mdLite(s.text)}</section>
    <section class="heads"><p class="assign">${esc(/^\s*write\b/i.test(s.spec || '') ? s.spec : 'Write: ' + (s.spec || s.lines.map(l => `${l.label} ${l.min}–${l.max}`).join(', ')))}</p>
      ${s.lines.map((l, j) => { const v = (heads[i] || [])[j] || '', ls = L.lineStatus(v, l.min, l.max); return `<label class="hl"><span>${esc(l.label)}</span><span class="hrow"><input data-inp="headLine" data-j="${j}" value="${esc(v)}" autocomplete="off" spellcheck="true" class="${ls.state}"><b class="cnt ${ls.state}" id="cnt${j}">${esc(ls.label)}</b></span></label>`; }).join('')}
      <p class="muted">Every letter, number, space and punctuation mark counts as 1.</p><p class="warnline" id="capwarn">${capWarn(heads[i])}</p>
      <div class="stabs">${st.map((x, k) => `<button class="stab${k === i ? ' on' : ''}${done(k) ? ' done' : ''}" data-act="story" data-k="${k}" aria-label="Story ${k + 1}">${k + 1}</button>`).join('')}<span class="muted">${st.filter((x, k) => done(k)).length} of ${st.length} done</span></div>
      <div class="row">${i < st.length - 1 ? '<button class="btn" data-act="nextStory">Next story</button>' : ''}<span class="grow"></span><button class="btn primary" data-act="turnIn">Turn in all ${st.length}</button></div></section></div>`;
}
function capWarn(lines) { const first = (lines || []).find(x => x && x.trim()); return first && /^[a-z]/.test(first.trim()) ? 'Capitalize the first word of each headline.' : ''; }
INP.headLine = el => {
  const d = STU.data, i = Math.min(STU.story, d.prompt.stories.length - 1), j = +el.dataset.j, l = d.prompt.stories[i].lines[j];
  d.data.heads[i] = d.data.heads[i] || []; d.data.heads[i][j] = el.value; markDirty();
  const ls = L.lineStatus(el.value, l.min, l.max), c = $('#cnt' + j); c.textContent = ls.label; c.className = 'cnt ' + ls.state; el.className = ls.state;
  const w = $('#capwarn'); if (w) w.textContent = capWarn(d.data.heads[i]);
};
ACT.story = el => { STU.story = +el.dataset.k; render(); };
ACT.nextStory = () => { STU.story++; render(); };

/* ----- copy editing: Part 1 choices, Parts 2 and 3 marked up in red like the paper test ----- */
const SYMS = ['caret', 'dele', 'caps', 'lower', 'space', 'close', 'transpose', 'para', 'circle', 'period', 'apos'];
function glyph(s, x, y, k, extra) {
  const g = (inner, t) => `<g transform="translate(${x} ${y}) scale(${k})" ${extra || ''}>${inner}${t || ''}</g>`;
  const P = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${1.6 / k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const T = (t, dy) => `<text x="0" y="${dy || 5}" text-anchor="middle" font-size="15" fill="currentColor" stroke="none">${t}</text>`;
  switch (s) {
    case 'caret': return g(P('M-6 6L0 -7L6 6'));
    case 'dele': return g(P('M-8 2H4c5 0 6-7 1-7c-4 0-4 7 3 7'));
    case 'caps': return g(P('M-7 -5H7M-7 0H7M-7 5H7'));
    case 'lower': return g(P('M5 -8L-5 8'));
    case 'space': return g('', T('#'));
    case 'close': return g(P('M-7 -2Q0 -10 7 -2M-7 3Q0 11 7 3'));
    case 'transpose': return g(P('M-8 4C-8 -6 0 -6 0 0C0 6 8 6 8 -4'));
    case 'para': return g('', T('¶'));
    case 'circle': return g('<circle r="7" fill="none" stroke="currentColor" stroke-width="' + 1.6 / k + '"/>');
    case 'period': return g('<circle r="6" fill="none" stroke="currentColor" stroke-width="' + 1.6 / k + '"/><circle r="1.5" fill="currentColor"/>');
    case 'apos': return g(P('M-5 -3L0 6L5 -3'), T('’', -4));
  }
  return '';
}
function copyScreen(d) {
  const p = (d.prompt || {}).parts || { p1: [], p2: '', p3: '' }, part = STU.part;
  const tabs = `<div class="ptabs">${[1, 2, 3].map(n => `<button class="tab${n === part ? ' on' : ''}" data-act="cpart" data-k="${n}">Part ${n}</button>`).join('')}<span class="grow"></span>${fileBtns(d)}<button class="btn primary" data-act="turnIn">Turn in test</button></div>`;
  if (part === 1) {
    const ans = d.data.p1 = d.data.p1 || [];
    return tabs + `<section class="card p1"><ol>${p.p1.map((it, i) => `<li><span>${esc(it.before)}</span> ${it.choices.map((ch, k) => `<label class="choice"><input type="radio" name="q${i}" data-chg="p1" data-i="${i}" value="${k}"${ans[i] === k ? ' checked' : ''}> ${esc(ch)}</label>`).join(' ')} <span>${esc(it.after)}</span></li>`).join('')}</ol></section>`;
  }
  const key = 'p' + part, marks = d.data[key] = d.data[key] || { strokes: [], texts: [], stamps: [], seq: 0 };
  const tool = (t, label) => `<button class="tool${STU.tool === t && !STU.sym ? ' on' : ''}" data-act="tool" data-k="${t}">${label}</button>`;
  return tabs + `<div class="ptools">${tool('pen', '<i class="dot"></i>Pen')}${tool('text', 'Text')}${tool('erase', 'Eraser')}<button class="tool" data-act="undo">Undo</button><span class="sep"></span>
      ${SYMS.map(s => `<button class="sym${STU.sym === s ? ' on' : ''}" data-act="sym" data-k="${s}" aria-label="Proofreading mark"><svg viewBox="-12 -12 24 24" width="26" height="26">${glyph(s, 0, 0, 1)}</svg></button>`).join('')}</div>
    <div class="paperwrap"><div class="paper" id="paper" data-tool="${STU.sym ? 'sym' : STU.tool}"><div class="ptext">${mdLite(p[key] || '')}</div>
      <svg class="marks" id="marks" xmlns="http://www.w3.org/2000/svg">${marksSvg(marks)}</svg></div></div>
    <p class="muted">Mark the page as you would on paper. Everything you add is red.</p>`;
}
function marksSvg(m) {
  const pts = a => a.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join('');
  return m.strokes.map((s, i) => `<g data-mk="strokes" data-i="${i}"><path d="${pts(s.pts)}" class="ink"/><path d="${pts(s.pts)}" class="hit"/></g>`).join('')
    + m.stamps.map((s, i) => `<g data-mk="stamps" data-i="${i}" class="stamp">${glyph(s.s, s.x, s.y, 1.25)}<circle cx="${s.x}" cy="${s.y}" r="12" class="hitc"/></g>`).join('')
    + m.texts.map((t, i) => `<g data-mk="texts" data-i="${i}"><text x="${t.x}" y="${t.y}" class="itext">${esc(t.t)}</text></g>`).join('');
}
ACT.cpart = el => { STU.part = +el.dataset.k; render(); };
CHG.p1 = el => { STU.data.data.p1[+el.dataset.i] = +el.value; markDirty(); };
ACT.tool = el => { STU.tool = el.dataset.k; STU.sym = null; render(); };
ACT.sym = el => { STU.sym = STU.sym === el.dataset.k ? null : el.dataset.k; render(); };
ACT.undo = () => {
  const m = STU.data.data['p' + STU.part]; if (!m) return; let best = null;
  for (const k of ['strokes', 'stamps', 'texts']) m[k].forEach((x, i) => { if (!best || (x.n || 0) > best.n) best = { k, i, n: x.n || 0 }; });
  if (best) { m[best.k].splice(best.i, 1); markDirty(); redrawMarks(); }
};
function redrawMarks() { const m = STU.data.data['p' + STU.part], s = $('#marks'); if (m && s) s.innerHTML = marksSvg(m); }
function wirePaper() {
  const paper = $('#paper'), svg = $('#marks'); if (!paper || !svg) return;
  const m = STU.data.data['p' + STU.part]; let cur = null;
  const at = e => { const r = paper.getBoundingClientRect(); return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)]; };
  const stamp = x => { x.n = ++m.seq; return x; };
  paper.addEventListener('pointerdown', e => {
    if (e.target.closest('.itextin')) return;
    const p = at(e);
    if (STU.sym) { m.stamps.push(stamp({ s: STU.sym, x: p[0], y: p[1] })); markDirty(); redrawMarks(); return; }
    if (STU.tool === 'erase') { const g = e.target.closest('[data-mk]'); if (g) { m[g.dataset.mk].splice(+g.dataset.i, 1); markDirty(); redrawMarks(); } return; }
    if (STU.tool === 'text') { textBox(paper, m, p, stamp); e.preventDefault(); return; }
    cur = stamp({ pts: [p] }); m.strokes.push(cur); paper.setPointerCapture(e.pointerId); e.preventDefault();
  });
  paper.addEventListener('pointermove', e => { if (!cur) return; const p = at(e), l = cur.pts[cur.pts.length - 1]; if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 2) return; cur.pts.push(p); redrawMarks(); });
  const end = () => { if (cur) { if (cur.pts.length === 1) cur.pts.push([cur.pts[0][0] + 1, cur.pts[0][1] + 1]); cur = null; markDirty(); redrawMarks(); } };
  paper.addEventListener('pointerup', end); paper.addEventListener('pointercancel', end);
}
function textBox(paper, m, p, stamp) {
  const box = document.createElement('input'); box.className = 'itextin'; box.style.left = p[0] + 'px'; box.style.top = (p[1] - 14) + 'px'; box.setAttribute('aria-label', 'Your correction');
  paper.appendChild(box); setTimeout(() => box.focus(), 0);
  const commit = () => { const t = box.value.trim(); box.remove(); if (t) { m.texts.push(stamp({ x: p[0], y: p[1], t: t.slice(0, 120) })); markDirty(); redrawMarks(); } };
  box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } if (e.key === 'Escape') { box.value = ''; box.blur(); } });
  box.addEventListener('blur', commit);
}
window.addEventListener('beforeunload', e => { if (STU.dirty && STU.data && !STU.data.submitted) { save(false); e.preventDefault(); e.returnValue = ''; } });
