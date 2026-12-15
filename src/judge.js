/* ---------- Judges: sign up, agreement, assignments, and the blind judging screen ---------- */
/* Every contest you judge, plus contests looking for judges. */
async function judgingView() {
  const me = S.me, list = await Api.call('contests'), mine = me.judging || [], ids = new Set(mine.map(c => c.id));
  const want = list.filter(c => !ids.has(c.id) && c.status !== 'over');
  return page('Judging', `<section class="card"><h1>Judging</h1>
    ${mine.length ? `<ul class="biglist">${mine.map(c => `<li><a href="#/c/${esc(c.slug)}/judge"><b>${esc(c.name)}</b>${c.test ? ' <span class="tag">Test meet</span>' : ''}<span class="muted">${c.status === 'approved' ? 'Approved' : 'Waiting for the manager to approve you'}</span><span class="go">Open</span></a></li>`).join('')}</ul>` : '<p class="muted">You aren\'t judging a contest yet. Sign up for one below, or use the link the contest manager sent you.</p>'}
    <p class="muted small">You'll see entries once the contest manager assigns you and releases them to judges. Judging is blind: contestant numbers only, never names or schools.</p></section>
    ${want.length ? `<section><h2>Contests looking for judges</h2><div class="cgrid">${want.map(c => ccard(c, '#/c/' + esc(c.slug) + '/judge')).join('')}</div></section>` : ''}`);
}
async function judgeHomeView(slug) {
  const H = S.data.jh = await Api.call('judgeHome', { c: slug }), c = H.contest, j = H.judge;
  const crumb = `<a href="#/c/${esc(c.slug)}">${esc(c.name)}</a> · Judges`;
  if (!j || S.ui.jEdit) return page(crumb, `<form class="card narrow" data-form="judgeSignup"><h1>${j ? 'Your judge profile' : 'Judge ' + esc(c.name)}</h1>
    <p class="muted">Judging is blind: you'll see contestant numbers, never names or schools. Tell the host which schools you're tied to so you never judge them.</p>
    <div class="grid2">${field('Your name', inp('name', (j && j.name) || H.me.name || '', 'required'))}${field('Cell phone', inp('phone', (j && j.phone) || '', 'type="tel"'))}</div>
    ${field('Schools you have ties to', H.schools.length ? `<div class="checks">${H.schools.map(s => `<label class="check"><input type="checkbox" name="affil" value="${esc(s.id)}"${j && (j.affil || []).includes(s.id) ? ' checked' : ''}> ${esc(s.school)}</label>`).join('')}</div>` : '<p class="muted">No schools have registered yet.</p>', 'Where you teach or taught, where your children go, schools you advise or coach.')}
    ${field('Other ties', inp('affilText', (j && j.affilText) || '', 'placeholder="Schools not listed yet"'))}
    ${field('What you can judge', `<div class="checks">${H.areas.map(a => `<label class="check"><input type="checkbox" name="areas" value="${a}"${j && (j.areas || []).includes(a) ? ' checked' : ''}> ${esc(L.AREAS[a])}</label>`).join('')}</div>`, 'Leave all unchecked if you can judge anything.')}
    ${field('Your background', `<textarea name="bio" rows="2">${esc((j && j.bio) || '')}</textarea>`, 'For the host: where you work and what you\'ve judged before.')}
    ${field('Notes for the host', `<textarea name="notes" rows="2">${esc((j && j.notes) || '')}</textarea>`)}
    <label class="check"><input type="checkbox" name="agree" required${j && j.agree ? ' checked' : ''}> I'll keep entries confidential, judge only the work in front of me, and tell the host if I recognize a student.</label>
    <div class="row"><button class="btn primary">${j ? 'Save' : 'Sign up to judge'}</button>${j ? '<button type="button" class="link" data-act="jEditOff">Cancel</button>' : ''}</div></form>`);
  const ag = H.agreement.length ? `<section class="card"><h2>Judge agreement</h2><p>${H.agreementDue ? `Due ${esc(L.niceDate(H.agreementDue))}. ` : ''}Download it, sign it and upload the signed copy.</p>
    <div class="row">${H.agreement.map(f => `<a class="btn" href="${esc(f.url)}" target="_blank" rel="noopener">Download ${esc(f.name)}</a>`).join('')}
    <label class="btn file">${j.signed ? 'Replace signed copy' : 'Upload signed copy'}<input type="file" accept="application/pdf,image/*" data-chg="jSigned" hidden></label></div>
    ${j.signed ? `<p class="ok">Signed copy received: ${esc(j.signed.name)}</p>` : '<p class="muted">Not uploaded yet.</p>'}</section>` : '';
  const list = (H.cats || []).map(x => `<li class="jcat${x.released ? '' : ' wait'}">${x.released ? `<a href="#/c/${esc(c.slug)}/judge/${esc(x.id)}">` : '<div>'}<b>${esc(x.name)}</b>${x.tiebreak ? ' <span class="tag">tiebreaker</span>' : ''}${x.round > 1 ? ' <span class="tag">finals</span>' : ''}
    <span class="muted">${!x.released ? 'Assigned to you. Entries open when the contest manager releases them.' : x.final ? 'Final' : x.submitted ? '<span class="ok">Turned in</span>' : `${x.done} of ${x.count} decided`}${x.deadline ? ' · due ' + esc(L.niceDate(x.deadline)) : ''}</span>${x.released ? '<span class="go">Judge</span></a>' : '</div>'}</li>`).join('');
  return page(crumb, `<section class="card"><h1>Judging: ${esc(c.name)}</h1>
    ${j.status !== 'approved' ? '<div class="status closed">Thanks for signing up. The contest manager will approve you and assign contests.</div>' : H.deadline ? `<p>Judging is due <b>${esc(L.niceDate(H.deadline))}</b>.</p>` : ''}
    <p class="muted">Signed in as ${esc(j.email)}. <button class="link" data-act="jEditOn">Edit your profile and school ties</button></p></section>${ag}
    ${j.status === 'approved' ? `<section class="card"><h2>Your contests</h2>${list ? `<ul class="biglist jlistc">${list}</ul>` : '<p class="muted">The contest manager hasn\'t assigned you a contest yet.</p>'}</section>` : ''}`);
}
ACT.jEditOn = () => { S.ui.jEdit = true; render(); };
ACT.jEditOff = () => { S.ui.jEdit = false; render(); };
FORM.judgeSignup = async f => {
  const v = n => $$(`input[name=${n}]:checked`, f).map(x => x.value), d = Object.fromEntries(new FormData(f));
  await Api.call('judgeSignup', { c: S.data.jh.contest.id, judge: { name: d.name, phone: d.phone, affil: v('affil'), affilText: d.affilText, areas: v('areas'), bio: d.bio, notes: d.notes, agree: !!d.agree } });
  S.ui.jEdit = false; toast('Saved.'); render();
};
CHG.jSigned = async el => { const f = el.files[0]; if (!f) return; toast('Uploading…'); await uploadFile(f, { c: S.data.jh.contest.id, kind: 'signed' }); toast('Signed copy received.'); render(); };

/* ----- the judging screen ----- */
const MODEWORDS = { thumb: 'Give each entry a thumbs up or down.', rate: 'Give each entry a rating, or no award.', place: 'Place the best entries. Places above honorable mention go to one entry each.', rank: 'Rank the best entries in order, with no ties.', score: 'Score each entry.' };
async function judgeCatView(slug, catId) {
  if (!S.data.jc || S.data.jcKey !== slug + '/' + catId || S.ui.reload) { S.data.jc = await Api.call('judgeCat', { c: slug, cat: catId }); S.data.jcKey = slug + '/' + catId; S.ui.reload = false; S.ui.ji = 0; S.ui.jsel = {}; }
  const J = S.data.jc, es = J.entries, i = Math.min(S.ui.ji || 0, Math.max(0, es.length - 1)), e = es[i];
  if (J.waiting) return page(`<a href="#/c/${esc(slug)}/judge">Judging</a>`, `<section class="card"><h1>${esc(J.cat.name)}</h1><div class="status closed">You're assigned to this contest, but the contest manager hasn't released its entries to judges yet. You'll see them here as soon as they do.</div><p><a class="btn" href="#/c/${esc(slug)}/judge">Back to your contests</a></p></section>`);
  const done = es.filter(x => mDone(J, J.marks[x.row])).length, word = J.method === 'select' && J.mode === 'thumb' ? 'Finalist or not.' : MODEWORDS[J.mode];
  const head = `<section class="card jhead"><div class="row"><div class="grow"><h1>${esc(J.cat.name)}${J.round > 1 ? ' · finals' : ''}${J.tiebreak ? ' · tiebreaker' : ''}</h1>
      <p class="muted">${esc(word)} ${J.deadline ? `Due ${esc(L.niceDate(J.deadline))}.` : ''} ${done} of ${es.length} decided.${J.submitted ? ' <b class="ok">Turned in.</b>' : !J.open ? ' <b class="bad">Closed.</b>' : ''}</p></div>
      <div class="row tight"><button class="btn" data-act="jPrint" data-k="all">Print packet</button><button class="btn" data-act="jPrint" data-k="sel">Print checked (${Object.values(S.ui.jsel).filter(Boolean).length})</button>
      ${J.open ? `<label class="btn file">Upload judged work<input type="file" accept="application/pdf,image/*,.doc,.docx,.txt" data-chg="jResult" hidden></label><button class="btn primary" data-act="jSubmit">Turn in</button>` : ''}</div></div>
      ${J.files.length ? `<p class="muted">Your uploads: ${J.files.map(f => `<button class="link" data-act="jOpenMine" data-path="${esc(f.path)}">${esc(f.name)}</button>`).join(', ')}</p>` : ''}
      ${J.prompt ? `<details><summary>Prompt${J.prompt.notes ? ' and judge notes' : ''}</summary>${mdLite(J.prompt.text || '')}${J.prompt.notes ? `<h3>Notes for judges</h3>${mdLite(J.prompt.notes)}` : ''}</details>` : ''}</section>`;
  if (!e) return page(`<a href="#/c/${esc(slug)}/judge">Judging</a>`, head + '<p class="card">No entries for you here yet.</p>');
  const side = `<nav class="jlist">${es.map((x, k) => `<div class="jitem${k === i ? ' on' : ''}"><input type="checkbox" data-chg="jSel" data-row="${x.row}"${S.ui.jsel[x.row] ? ' checked' : ''} aria-label="Include ${esc(x.num)} in packet"><button data-act="jGo" data-k="${k}"><span class="dot ${mDone(J, J.marks[x.row]) ? 'on' : ''}"></span>${esc(x.num)}${markBadge(J, J.marks[x.row])}</button></div>`).join('')}</nav>`;
  const m = J.marks[e.row] || {};
  return page(`<a href="#/c/${esc(slug)}/judge">Judging</a> · ${esc(J.contest || '')}`, head + `<div class="jwrap">${side}<section class="card jentry">
    <div class="row"><h2 class="grow">${esc(e.num)}${e.div ? ` <span class="muted">${esc(e.div)}</span>` : ''}</h2><button class="btn small" data-act="jStep" data-k="-1"${i ? '' : ' disabled'}>Previous</button><button class="btn small" data-act="jStep" data-k="1"${i < es.length - 1 ? '' : ' disabled'}>Next</button></div>
    ${entryBody(J, e, m)}
    <div class="decide">${decideHtml(J, e, m)}</div>
    <h3>Comments ${J.open ? '<span class="muted">(saved as you type)</span>' : ''}</h3>
    ${J.library.length && J.open ? `<div class="lib">${J.library.map((t, k) => `<button class="chip" draggable="true" data-act="libAdd" data-k="${k}" title="Click to add, or drag onto the comments or a photo">${esc(t)}</button>`).join('')}</div>` : ''}
    <textarea id="jcomment" rows="5" data-inp="jComment" ${J.open ? '' : 'disabled'} placeholder="What works, and what would make it stronger">${esc(m.comment || '')}</textarea>
    ${J.cat.kind === 'writing' && J.open ? '<p class="muted"><button class="link" data-act="jQuote">Comment on the words I highlighted</button></p>' : ''}
    <p class="muted" id="jsaved"></p></section></div>`);
}
const mDone = (J, m) => !!m && (J.mode === 'thumb' ? m.thumb === 1 || m.thumb === -1 : J.mode === 'rate' || J.mode === 'place' ? m.level != null : J.mode === 'rank' ? m.rank != null : m.score != null && m.score !== '');
function markBadge(J, m) {
  if (!m) return '';
  if (J.mode === 'thumb') return m.thumb === 1 ? ' <b class="ok">up</b>' : m.thumb === -1 ? ' <b class="bad">down</b>' : '';
  if ((J.mode === 'place' || J.mode === 'rate') && m.level >= 0) return ` <b>${esc(J.levels[m.level])}</b>`;
  if (J.mode === 'rank' && m.rank > 0) return ` <b>#${m.rank}</b>`;
  if (J.mode === 'score' && m.score != null) return ` <b>${m.score}</b>`;
  return '';
}
function entryBody(J, e, m) {
  const k = J.cat.kind, d = e.data || {};
  if (k === 'inperson') return '<p class="muted">Judged in person. Record your decision here.</p>';
  if (e.paper || (k === 'upload')) return filesHtml(J, e, m) || '<p class="muted">Nothing was sent in for this entry.</p>';
  if (!e.turnedIn && !Object.keys(d).length) return '<p class="muted">This student hasn\'t turned anything in.</p>';
  if (k === 'writing') return `<article class="jtext" id="jtext">${esc(d.text || '').split(/\n{2,}|\n/).map(pp => pp.trim() ? `<p>${pp}</p>` : '').join('')}</article><p class="muted">${plural((String(d.text || '').match(/\S+/g) || []).length, 'word')}</p>`;
  if (k === 'headline') { const st = (J.prompt || {}).stories || []; return st.map((s, si) => `<h3>Story ${si + 1}: ${esc(s.spec)}</h3>${(s.lines || []).map((l, li) => { const v = ((d.heads || [])[si] || [])[li] || '', ls = L.lineStatus(v, l.min, l.max); return `<div class="hjudge"><span class="muted">${esc(l.label)}</span> <b>${esc(v) || '<span class="muted">(blank)</span>'}</b> <span class="cnt ${ls.state}">${esc(ls.label)}</span></div>`; }).join('')}`).join('') || '<p class="muted">No stories in the prompt.</p>'; }
  if (k === 'copyedit') {
    const pt = (J.prompt || {}).parts || {}, t = J.ui = J.ui || {}, part = t.part || 2, mk = d['p' + part] || { strokes: [], texts: [], stamps: [] };
    return `<p>Part 1: <b>${e.part1 ? e.part1.right + ' of ' + e.part1.of : '—'}</b> correct (graded automatically).</p>
      <div class="ptabs">${[2, 3].map(n => `<button class="tab${n === part ? ' on' : ''}" data-act="jPart" data-k="${n}">Part ${n}</button>`).join('')}</div>
      <div class="twocol"><div class="paperwrap"><div class="paper readonly"><div class="ptext">${mdLite(pt['p' + part] || '')}</div><svg class="marks" xmlns="http://www.w3.org/2000/svg">${marksSvg(Object.assign({ strokes: [], texts: [], stamps: [] }, mk))}</svg></div></div>
      <section class="sheet"><h3>Answer key</h3>${mdLite(pt['key' + part] || '_No key entered._')}</section></div>`;
  }
  return '';
}
function filesHtml(J, e, m) {
  const pins = m.pins || [];
  const one = f => /^image\//.test(f.type) ? `<figure class="jfig"><div class="pinwrap" data-file="${esc(f.path)}" data-act="${J.open ? 'jPin' : ''}">${f.url ? `<img src="${esc(f.url)}" alt="${esc(f.label)}">` : ''}${pins.filter(p => p.f === f.path).map(p => `<span class="pin" style="left:${p.x}%;top:${p.y}%">${pins.indexOf(p) + 1}</span>`).join('')}</div>
      <figcaption>${esc(f.label)}${f.caption ? ': ' + esc(f.caption) : ''}${f.taken ? ` <span class="muted">taken ${esc(f.taken)}</span>` : ''}${J.open ? ' <span class="muted">Click the photo to pin a comment.</span>' : ''}</figcaption></figure>`
    : /pdf/.test(f.type) ? `<figure class="jfig"><iframe src="${esc(f.url)}" title="${esc(f.label)}" class="jpdf"></iframe><figcaption>${esc(f.label)} <a href="${esc(f.url)}" target="_blank" rel="noopener">Open in a new tab</a></figcaption></figure>`
    : `<p><a class="btn" href="${esc(f.url)}" target="_blank" rel="noopener">Open ${esc(f.label)}</a></p>`;
  const link = l => `<figure class="jfig">${l.embed ? `<iframe src="${esc(l.embed)}" class="jvid" title="${esc(l.title || 'Video')}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>` : ''}
    <figcaption>${esc(l.title || 'Link')} <a href="${esc(l.url)}" target="_blank" rel="noopener">${l.embed ? 'Open on its site' : 'Open the entry'}</a>${l.caption ? '<br>' + esc(l.caption) : ''}</figcaption></figure>`;
  const pinList = pins.length ? `<ol class="pins">${pins.map((p, k) => `<li><input value="${esc(p.t)}" data-inp="pinText" data-k="${k}" placeholder="Comment for pin ${k + 1}" ${J.open ? '' : 'disabled'} aria-label="Comment for pin ${k + 1}">${J.open ? `<button class="link bad" data-act="pinDel" data-k="${k}">Remove</button>` : ''}</li>`).join('')}</ol>` : '';
  return e.files.map(one).join('') + e.links.map(link).join('') + pinList;
}
function decideHtml(J, e, m) {
  const dis = J.open ? '' : ' disabled';
  if (J.mode === 'thumb') { const sel = J.method === 'select'; return `<div class="row"><button class="btn big${m.thumb === 1 ? ' good' : ''}" data-act="jThumb" data-k="1"${dis}>${sel ? 'Finalist' : 'Thumbs up'}</button><button class="btn big${m.thumb === -1 ? ' badb' : ''}" data-act="jThumb" data-k="-1"${dis}>${sel ? 'Not a finalist' : 'Thumbs down'}</button><span class="muted">Keys: U and D, arrows to move</span></div>`; }
  if (J.mode === 'rate') return `<div class="row wrap">${J.levels.map((l, k) => `<label class="check"><input type="radio" name="lvl" data-chg="jLevel" value="${k}"${m.level === k ? ' checked' : ''}${dis}> ${esc(l)}</label>`).join('')}<label class="check"><input type="radio" name="lvl" data-chg="jLevel" value="-1"${m.level === -1 ? ' checked' : ''}${dis}> No award</label></div>`;
  if (J.mode === 'place') {
    const used = {}; for (const [row, x] of Object.entries(J.marks)) if (x.level >= 0 && row !== e.row) used[x.level] = (used[x.level] || 0) + 1;
    const rep = L.repeatLast(J.levels);
    return `<label class="mini">Award<select data-chg="jLevel"${dis}>${opt('', 'Not placed', m.level == null || m.level < 0 ? '' : 'x')}${J.levels.map((l, k) => opt(String(k), l + (used[k] && !(rep && k === J.levels.length - 1) ? ' (already given)' : ''), m.level === k ? String(k) : '')).join('')}</select></label>`;
  }
  if (J.mode === 'rank') { const n = J.levels.length, used = new Set(Object.entries(J.marks).filter(([row, x]) => row !== e.row && x.rank > 0).map(([, x]) => x.rank)); return `<label class="mini">Rank<select data-chg="jRank"${dis}>${opt('0', 'Not ranked', String(m.rank || 0))}${Array.from({ length: n }, (_, k) => opt(String(k + 1), (k + 1) + (used.has(k + 1) ? ' (taken)' : ''), String(m.rank || 0))).join('')}</select></label>`; }
  if (J.mode === 'score') return `<label class="mini">Score (0 to ${J.max})<input type="number" min="0" max="${J.max}" class="num" data-inp="jScore" value="${m.score == null ? '' : m.score}"${dis}></label>`;
  return '';
}
const curE = () => S.data.jc.entries[Math.min(S.ui.ji || 0, S.data.jc.entries.length - 1)];
const curM = () => { const J = S.data.jc, e = curE(); return (J.marks[e.row] = J.marks[e.row] || { comment: '', pins: [] }); };
let jTimer = 0;
function jSave(now) {
  const J = S.data.jc, e = curE(), m = curM(), s = $('#jsaved'); if (s) s.textContent = 'Saving…';
  clearTimeout(jTimer); jTimer = setTimeout(async () => {
    try { await Api.call('judgeMark', { c: S.data.jcKey.split('/')[0], cat: J.cat.id, row: e.row, mark: m }); const t = $('#jsaved'); if (t) t.textContent = 'Saved.'; }
    catch (err) { toast(err.message, 'bad', 7000); }
  }, now ? 0 : 700);
}
ACT.jGo = el => { S.ui.ji = +el.dataset.k; render(); };
ACT.jStep = el => { S.ui.ji = Math.max(0, Math.min(S.data.jc.entries.length - 1, (S.ui.ji || 0) + +el.dataset.k)); render(); };
ACT.jThumb = el => { curM().thumb = +el.dataset.k; jSave(true); if ((S.ui.ji || 0) < S.data.jc.entries.length - 1) S.ui.ji++; render(); };
CHG.jLevel = el => { curM().level = el.value === '' ? null : +el.value; jSave(true); render(); };
CHG.jRank = el => { curM().rank = +el.value || null; jSave(true); render(); };
INP.jScore = el => { curM().score = el.value === '' ? null : +el.value; jSave(); };
INP.jComment = el => { curM().comment = el.value; jSave(); };
INP.pinText = el => { curM().pins[+el.dataset.k].t = el.value; jSave(); };
ACT.pinDel = el => { curM().pins.splice(+el.dataset.k, 1); jSave(true); render(); };
ACT.jPart = el => { S.data.jc.ui = { part: +el.dataset.k }; render(); };
CHG.jSel = el => { S.ui.jsel[el.dataset.row] = el.checked; const b = $('[data-act=jPrint][data-k=sel]'); if (b) b.textContent = `Print checked (${Object.values(S.ui.jsel).filter(Boolean).length})`; };
function addPin(wrap, x, y, t) {
  const r = wrap.getBoundingClientRect(), m = curM();
  m.pins = (m.pins || []).concat({ f: wrap.dataset.file, x: Math.round((x - r.left) / r.width * 1000) / 10, y: Math.round((y - r.top) / r.height * 1000) / 10, t: t || '' });
  jSave(true); render(); if (!t) setTimeout(() => { const ins = $$('[data-inp=pinText]'); if (ins.length) ins[ins.length - 1].focus(); }, 30);
}
ACT.jPin = (el, ev) => { if (!S.data.jc.open) return; addPin(el, ev.clientX, ev.clientY, ''); };
ACT.libAdd = el => { const t = S.data.jc.library[+el.dataset.k], ta = $('#jcomment'); if (!ta) return; const at = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, at) + (at && !/\s$/.test(ta.value.slice(0, at)) ? ' ' : '') + t + ' ' + ta.value.slice(at); curM().comment = ta.value; jSave(); ta.focus(); };
document.addEventListener('dragstart', e => { const c = e.target.closest && e.target.closest('.lib .chip'); if (c) e.dataTransfer.setData('text/plain', c.textContent); });
document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('.pinwrap')) e.preventDefault(); });
document.addEventListener('drop', e => { const w = e.target.closest && e.target.closest('.pinwrap'); if (!w || !S.data.jc || !S.data.jc.open) return; e.preventDefault(); addPin(w, e.clientX, e.clientY, e.dataTransfer.getData('text/plain')); });
document.addEventListener('drop', e => { if (e.target.id === 'jcomment') setTimeout(() => { curM().comment = e.target.value; jSave(); }, 0); });
ACT.jQuote = () => { const q = String(window.getSelection() || '').trim(), ta = $('#jcomment'); if (!q) { toast('Highlight some words in the story first.'); return; } ta.value += (ta.value ? '\n' : '') + `“${q}”: `; curM().comment = ta.value; jSave(); ta.focus(); };
document.addEventListener('keydown', e => {
  if (!S.data.jc || !/\/judge\//.test(location.hash) || e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { ACT.jStep({ dataset: { k: e.key === 'ArrowRight' ? 1 : -1 } }); }
  else if (S.data.jc.mode === 'thumb' && S.data.jc.open && /^[ud]$/i.test(e.key)) ACT.jThumb({ dataset: { k: /u/i.test(e.key) ? 1 : -1 } });
});
ACT.jSubmit = async () => {
  const J = S.data.jc, c = S.data.jcKey.split('/')[0];
  try { await Api.call('judgeSubmit', { c, cat: J.cat.id }); }
  catch (err) { if (!/still need/.test(err.message) || !(await ask(err.message + ' Turn in anyway?', 'Turn in anyway'))) { toast(err.message, 'bad', 7000); return; } await Api.call('judgeSubmit', { c, cat: J.cat.id, anyway: true }); }
  S.ui.reload = true; toast('Turned in. Thank you!'); render();
};
CHG.jResult = async el => { const f = el.files[0]; if (!f) return; toast('Uploading ' + f.name + '…'); await uploadFile(f, { c: S.data.jcKey.split('/')[0], kind: 'jresult', target: S.data.jc.cat.id }); S.ui.reload = true; toast('Uploaded.'); render(); };
ACT.jOpenMine = el => openFile(S.data.jcKey.split('/')[0], el.dataset.path);
ACT.jPrint = el => {
  const J = S.data.jc, pick = el.dataset.k === 'sel' ? J.entries.filter(e => S.ui.jsel[e.row]) : J.entries;
  if (!pick.length) { toast('Check the entries you want first.'); return; }
  const body = e => { const d = e.data || {}; let h = '';
    if (J.cat.kind === 'writing') h = esc(d.text || '').split(/\n+/).map(p => `<p>${p}</p>`).join('');
    else if (J.cat.kind === 'headline') h = ((J.prompt || {}).stories || []).map((s, si) => `<p><b>Story ${si + 1}</b></p>` + (s.lines || []).map((l, li) => `<p>${esc(l.label)}: ${esc(((d.heads || [])[si] || [])[li] || '')}</p>`).join('')).join('');
    else if (J.cat.kind === 'copyedit') h = `<p>Part 1: ${e.part1 ? e.part1.right + ' of ' + e.part1.of : '—'}. Parts 2 and 3 are marked on screen.</p>`;
    h += e.files.map(f => /^image\//.test(f.type) ? `<img src="${esc(f.url)}">${f.caption ? `<p>${esc(f.caption)}</p>` : ''}` : `<p>${esc(f.label)}: ${esc(f.url)}</p>`).join('') + e.links.map(l => `<p>${esc(l.title || 'Link')}: ${esc(l.url)}</p>`).join('');
    return h; };
  const w = window.open('', '_blank');
  w.document.write(`<title>${esc(J.cat.name)} packet</title><style>body{font:15px/1.5 Georgia,serif;margin:36px;max-width:780px}section{page-break-after:always}h1{font-family:system-ui}img{max-width:100%;max-height:640px}.box{border:1px solid #999;height:120px;margin-top:10px}</style>
    ${pick.map(e => `<section><h1>${esc(J.cat.name)}: ${esc(e.num)}</h1>${body(e)}<p><b>Decision:</b></p><div class="box"></div><p><b>Comments:</b></p><div class="box"></div></section>`).join('')}`);
  w.document.close(); setTimeout(() => w.print(), 400);
};
