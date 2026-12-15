/* ---------- Host dashboard: setup, contests, prompts, schools, entries ---------- */
const HTABS = [['setup', 'Setup'], ['cats', 'Contests'], ['prompts', 'Prompts'], ['schools', 'Schools & invoices'], ['entries', 'Entries'], ['judges', 'Judges'], ['results', 'Results'], ['messages', 'Messages']];
async function hostView(slug) {
  if (!S.data.host || S.data.hostSlug !== slug || S.ui.reload) { S.data.host = await Api.call('hostLoad', { c: slug }); S.data.hostSlug = slug; S.ui.reload = false; S.ui.draft = null; }
  const H = S.data.host, t = S.ui.htab || 'setup';
  const body = await { setup: hostSetup, cats: hostCats, prompts: hostPrompts, schools: hostSchools, entries: hostEntries, judges: hostJudges, results: hostResults, messages: hostMessages }[t](H);
  const testBar = H.rec.test ? `<div class="status closed testbar">This is a test meet; only you can see it. Try it as a school on <a href="#/c/${esc(H.rec.slug)}/school">your test school's page</a>, or as a judge on <a href="#/c/${esc(H.rec.slug)}/judge">the judging page</a>. Judges, you included, see no entries until you release them on the Judges tab. <button class="link bad" data-act="delTest">Delete this test meet</button></div>` : '';
  const pubBar = H.rec.test ? '' : H.rec.draft
    ? `<div class="status closed draftbar"><div class="grow"><b>Draft.</b> Only managers and site managers can see this contest. Schools can't register, judges can't sign up, and it isn't on the front page.</div><button class="btn primary" data-act="pubOn">Publish</button></div>`
    : `<div class="livebar"><span class="tag window">Live</span> <span class="muted small">Published${H.rec.publishedAt ? ' ' + esc(new Date(H.rec.publishedAt).toLocaleDateString()) : ''}. Schools and judges can find it.</span> <button class="link small" data-act="pubOff">Unpublish</button></div>`;
  return page(`<a href="#/c/${esc(H.rec.slug)}">${esc(H.config.name)}</a> · Manager`, `
    ${testBar}${pubBar}<nav class="tabs">${HTABS.map(([k, l]) => `<button class="tab${k === t ? ' on' : ''}" data-act="htab" data-k="${k}">${l}</button>`).join('')}</nav>
    <label class="tabsel"><span>Section</span><select data-chg="htabSel" aria-label="Section">${HTABS.map(([k, l]) => opt(k, l, t)).join('')}</select></label>${body}`);
}
ACT.pubOn = async () => {
  const H = S.data.host, d = H.config.dates, today = L.centralDay(Api.now()), warn = [];
  if (!d.regDeadline || !d.windowStart) warn.push('Some dates are still empty.');
  else if (d.regDeadline < today) warn.push('The registration deadline (' + L.niceDate(d.regDeadline) + ') has already passed.');
  if (!H.config.cats.length) warn.push('There are no contests in it yet.');
  if (!(await ask(`Publish ${H.config.name}? It shows on the front page, schools can register and judges can sign up.${warn.length ? ' Check first: ' + warn.join(' ') : ''}`, 'Publish'))) return;
  await Api.call('publishContest', { c: H.rec.id, on: true }); S.ui.reload = true; S.meChecked = false; toast('Published. It\'s live.'); render();
};
ACT.pubOff = async () => { const H = S.data.host; if (!(await ask(`Unpublish ${H.config.name}? It goes back to a draft: off the front page, and schools and judges can't open it until you publish again. Nothing is deleted.`, 'Unpublish'))) return; await Api.call('publishContest', { c: H.rec.id, on: false }); S.ui.reload = true; S.meChecked = false; toast('Back to a draft.'); render(); };
ACT.htab = el => { S.ui.htab = el.dataset.k; S.ui.draft = null; S.ui.jreload = true; render(); };
CHG.htabSel = el => ACT.htab({ dataset: { k: el.value } });
const draftCfg = () => (S.ui.draft = S.ui.draft || clone(S.data.host.config));

function hostSetup(H) {
  const c = draftCfg(), d = c.dates, dt = (k, label, hint) => field(label, `<div class="row tight">${inp('d_' + k, d[k], 'type="date" data-chg="dateDay"')}<span class="wd">${esc(L.weekday(d[k]))}</span></div>`, hint);
  return `<form class="card" data-form="saveSetup"><h2>Setup</h2>
    <div class="grid2">${field('Contest name', inp('name', c.name, 'required'))}${field('Hosted by', inp('hostName', H.rec.hostName || ''))}</div>
    ${field('Co-hosts', inp('hosts', (H.rec.hosts || []).join(', ')), 'Emails of people who can run this contest with you.')}
    ${field('Invitation', `<textarea name="intro" rows="4">${esc(c.intro)}</textarea>`, 'Shown at the top of the contest page.')}
    <h3>Dates</h3><p class="muted">Weekdays fill in from the calendar, so the invitation can't say the wrong day.</p>
    <div class="grid3">${dt('regDeadline', 'Registration deadline', 'Last day to add or drop entries.')}${dt('windowStart', 'Contest window opens', 'Prompts unlock for registered schools.')}${dt('windowEnd', 'Contest window closes')}
      ${dt('photoStart', 'Photos taken from')}${dt('photoEnd', 'Photos taken through')}${dt('payDeadline', 'Payment or proof due')}</div>
    <h3>Payment</h3>
    <label class="check"><input type="checkbox" name="payGate"${c.payGate ? ' checked' : ''}> Judge a school's entries only after payment or proof of payment is in</label>
    <div class="grid2">${field('Checks payable to', inp('payTo', c.pay.payTo))}${field('Memo line', inp('memo', c.pay.memo))}</div>
    ${field('Mail checks to', `<textarea name="address" rows="2">${esc(c.pay.address)}</textarea>`)}
    ${field('Payment note for schools', `<textarea name="note" rows="2">${esc(c.pay.note)}</textarea>`)}
    <div class="grid2">${field('Conferences schools pick from', inp('conferences', c.conferences.join(', ')))}${field('Divisions for each entry', inp('divisions', (c.divisions || []).join(', ')), 'Optional, like Advanced, Beginning, Faculty. Advisers pick one for each student.')}</div>
    ${field('School entry fee', inp('schoolFee', c.schoolFee || 0, 'type="number" min="0" step="0.5" class="num"'), 'Charged once to every school that enters, on top of any per-entry fees.')}
    <h3>Awards</h3><p class="muted">How winners are picked. Judging uses this when it opens.</p>
    <div class="grid2">${field('Method', `<select name="awMethod">${[['place', 'Place (1st, 2nd, 3rd…)'], ['rate', 'Rate (Superior, Excellent…)'], ['rank', 'Rank (strict order)'], ['screen', 'Screen, then place'], ['select', 'Select finalists, then winners'], ['score', 'Score with a rubric']].map(([k, l]) => opt(k, l, (c.awards || {}).method)).join('')}</select>`)}
      ${field('Award levels', inp('awLevels', ((c.awards || {}).levels || []).join(', ')), 'Highest first, separated by commas.')}
      ${field('Points for each level', inp('awPoints', ((c.awards || {}).points || []).join(', ')), 'Optional, for sweepstakes, like 5, 4, 3, 1.')}${field('Sweepstakes award', inp('awSweeps', (c.awards || {}).sweeps || ''), 'Optional, like Blue and Gold Award.')}
      ${field('Top score', inp('awMax', (c.awards || {}).max || 100, 'type="number" min="1" class="num"'), 'For scored contests.')}${field('Score cutoffs for each level', inp('awCutoffs', ((c.awards || {}).cutoffs || []).join(', ')), 'For scored contests, highest first, like 800, 600, 0.')}</div>
    ${field('How judging works', `<textarea name="awRounds" rows="2">${esc((c.awards || {}).rounds || '')}</textarea>`)}
    <button class="btn primary">Save setup</button></form>`;
}
CHG.dateDay = el => { const s = el.parentNode.querySelector('.wd'); if (s) s.textContent = L.weekday(el.value); };
FORM.saveSetup = async (f, d) => {
  const H = S.data.host, c = draftCfg();
  const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
  Object.assign(c, { name: d.name, intro: d.intro, payGate: d.payGate, conferences: list(d.conferences), divisions: list(d.divisions), schoolFee: +d.schoolFee || 0,
    awards: { method: d.awMethod, levels: list(d.awLevels), points: list(d.awPoints).map(Number), sweeps: d.awSweeps, rounds: d.awRounds, max: +d.awMax || 100, cutoffs: list(d.awCutoffs).map(Number) } });
  for (const k of Object.keys(c.dates)) c.dates[k] = d['d_' + k] || '';
  Object.assign(c.pay, { payTo: d.payTo, memo: d.memo, address: d.address, note: d.note });
  H.config = await Api.call('saveConfig', { c: H.rec.id, config: c, hostName: d.hostName, hosts: d.hosts });
  H.rec.hostName = d.hostName; H.rec.hosts = d.hosts.split(/[\s,;]+/).filter(Boolean); S.ui.draft = null; toast('Setup saved.'); render();
};

function hostCats(H) {
  const c = draftCfg();
  const row = (x, i) => `<tr data-i="${i}">
    <td>${inp('name', x.name, `data-chg="catSet" aria-label="Contest name"`)}</td>
    <td><select data-chg="catSet" name="kind" aria-label="Type">${Object.entries(L.KINDS).map(([k, l]) => opt(k, l, x.kind)).join('')}</select></td>
    <td><select data-chg="catSet" name="area" aria-label="Area">${Object.entries(L.AREAS).map(([k, l]) => opt(k, l, x.area)).join('')}</select></td>
    <td>${inp('fee', x.fee, 'type="number" min="0" step="0.5" class="num" data-chg="catSet" aria-label="Fee"')}</td>
    <td>${['upload', 'inperson'].includes(x.kind) ? '<span class="muted">—</span>' : inp('minutes', x.minutes, 'type="number" min="1" class="num" data-chg="catSet" aria-label="Minutes"')}</td>
    <td>${inp('prefix', x.prefix, 'class="num" data-chg="catSet" aria-label="Number prefix"')}${inp('start', x.start, 'type="number" min="1" class="num" data-chg="catSet" aria-label="First number"')}</td>
    <td class="rules">${catRules(x)}${x.kind === 'upload' ? `<label class="check"><input type="checkbox" name="prompt" data-chg="catSet"${x.prompt ? ' checked' : ''}> Prompt</label>
      ${x.area === 'photo' ? `<label class="check"><input type="checkbox" name="capture" data-chg="catSet"${x.capture ? ' checked' : ''}> Shooting window</label>
      <select data-chg="catSet" name="orient" aria-label="Orientation">${opt('any', 'Any shape', x.orient)}${opt('horizontal', 'Horizontal only', x.orient)}${opt('vertical', 'Vertical only', x.orient)}</select>
      <select data-chg="catSet" name="bw" aria-label="Black and white">${opt('yes', 'B&W allowed', x.bw)}${opt('no', 'No B&W', x.bw)}</select>
      <select data-chg="catSet" name="caption" aria-label="Caption">${opt('none', 'No caption rule', x.caption)}${opt('name', 'Caption: name', x.caption)}${opt('full', 'Caption: full + quote', x.caption)}</select>` : ''}` : ''}</td>
    <td><button class="link bad" data-act="catDel" aria-label="Remove ${esc(x.name)}">Remove</button></td></tr>`;
  return `<section class="card"><h2>Contests <span class="muted">${c.cats.length}</span></h2><p class="muted">Contestant numbers are the prefix plus a running number (N001, N002…). They never change once a student has one. Leave a limit at 0 for no limit.</p>
    <div class="scroll"><table class="grid cats"><thead><tr><th>Name</th><th>Type</th><th>Area</th><th>Fee</th><th>Minutes</th><th>Numbers</th><th>Rules</th><th></th></tr></thead>
    <tbody>${c.cats.map(row).join('')}</tbody></table></div>
    <div class="row"><select id="newKind">${Object.entries(L.KINDS).map(([k, l]) => opt(k, l, 'writing')).join('')}</select><button class="btn" data-act="catAdd">Add contest</button>
    <span class="grow"></span><button class="btn primary" data-act="catsSave">Save contests</button></div></section>`;
}
function catRules(x) {
  const n = (k, label, min) => `<label class="mini">${label}${inp(k, x[k], `type="number" min="${min || 0}" class="num" data-chg="catSet"`)}</label>`;
  const common = `${n('perSchool', 'Per school')}${n('team', 'Students per entry')}<label class="check"><input type="checkbox" name="onsite" data-chg="catSet"${x.onsite ? ' checked' : ''}> On site</label>`;
  if (x.kind !== 'upload') return `<div class="rgrid">${common}</div>`;
  return `<div class="rgrid"><label class="mini">Entry is<select name="accept" data-chg="catSet">${Object.entries(L.ACCEPTS).map(([k, l]) => opt(k, l, x.accept)).join('')}</select></label>
    ${n('pieces', 'Pieces in one entry', 1)}${n('maxPer', 'Per student')}${common}
    <label class="mini">Opens${inp('opens', x.opens, 'type="date" data-chg="catSet"')}</label><label class="mini">Closes${inp('closes', x.closes, 'type="date" data-chg="catSet"')}</label></div>`;
}
CHG.catSet = el => { const i = +el.closest('tr').dataset.i, x = draftCfg().cats[i], k = el.name; x[k] = el.type === 'checkbox' ? el.checked : ['fee', 'minutes', 'start', 'pieces', 'maxPer', 'perSchool', 'team'].includes(k) ? +el.value : el.value; if (k === 'kind' || k === 'area') { if (k === 'area' && x.kind === 'upload') x.accept = L.catDefaults({ kind: 'upload', area: x.area }).accept; render(); } };
ACT.catAdd = () => { const k = $('#newKind').value, c = draftCfg(); c.cats.push(L.catDefaults({ kind: k, name: 'New ' + L.KINDS[k].toLowerCase(), id: 'c' + rid().slice(0, 5) })); render(); };
ACT.catDel = async el => { const i = +el.closest('tr').dataset.i, c = draftCfg(); if (!(await ask('Remove ' + c.cats[i].name + '? Schools entered in it lose those entries.', 'Remove'))) return; c.cats.splice(i, 1); render(); };
ACT.catsSave = async () => { const H = S.data.host; H.config = await Api.call('saveConfig', { c: H.rec.id, config: draftCfg() }); S.ui.draft = null; toast('Contests saved.'); render(); };

/* ----- prompts ----- */
function hostPrompts(H) {
  const cats = H.config.cats.filter(c => c.kind !== 'upload' || c.prompt);
  if (!cats.length) return '<p class="card">No contests use prompts yet.</p>';
  const cur = cats.find(c => c.id === S.ui.pcat) || cats[0]; S.ui.pcat = cur.id;
  const pr = S.ui.pdraft && S.ui.pdraft._cat === cur.id ? S.ui.pdraft : (S.ui.pdraft = Object.assign({ _cat: cur.id }, clone(H.prompts[cur.id] || {})));
  const side = `<nav class="side">${cats.map(c => `<button class="${c.id === cur.id ? 'on' : ''}" data-act="pcat" data-k="${c.id}">${esc(c.name)}${H.prompts[c.id] ? ' <span class="ok">✓</span>' : ''}</button>`).join('')}</nav>`;
  let ed = '';
  if (cur.kind === 'headline') {
    const st = pr.stories = pr.stories || [];
    ed = `<p class="muted">Paste the assignment exactly as UIL writes it ("Write a 1-line main headline counting 14-20 and a 2-line secondary headline with each line counting 18-24"). The lines and their counts fill in.</p>
      ${st.map((s, i) => `<div class="story" data-i="${i}"><h3>Story ${i + 1} <button class="link bad" data-act="storyDel">Remove</button></h3>
        ${field('Assignment', `<input data-chg="storySpec" value="${esc(s.spec || '')}">`)}
        <div class="specs">${(s.lines || []).map((l, j) => `<span class="chip" data-j="${j}">${esc(l.label)}: <input class="num" data-chg="lineSet" name="min" value="${l.min}" aria-label="Minimum">–<input class="num" data-chg="lineSet" name="max" value="${l.max}" aria-label="Maximum"></span>`).join('') || '<span class="muted">No lines yet</span>'}</div>
        ${field('Story', `<textarea rows="6" data-chg="storyText">${esc(s.text || '')}</textarea>`)}</div>`).join('')}
      <button class="btn" data-act="storyAdd">Add story</button>`;
  } else if (cur.kind === 'copyedit') {
    const pt = pr.parts = pr.parts || {};
    ed = `${field('Part 1: choices', `<textarea rows="8" data-chg="partSet" name="p1">${esc(pt.p1 || '')}</textarea>`, 'One sentence per line. Put the choices in braces, split by |, and star the right one: <code>There are {less|fewer*} than 50 students.</code>')}
      <p class="muted">${L.parseChoices(pt.p1).length} questions, ${L.parseChoices(pt.p1).filter(x => x.key < 0).length} without a starred answer.</p>
      ${field('Part 2: passage students mark up', `<textarea rows="7" data-chg="partSet" name="p2">${esc(pt.p2 || '')}</textarea>`)}
      ${field('Part 2: answer key for judges', `<textarea rows="4" data-chg="partSet" name="key2">${esc(pt.key2 || '')}</textarea>`, 'Judges only. Never shown to schools.')}
      ${field('Part 3: story students mark up', `<textarea rows="9" data-chg="partSet" name="p3">${esc(pt.p3 || '')}</textarea>`)}
      ${field('Part 3: answer key for judges', `<textarea rows="4" data-chg="partSet" name="key3">${esc(pt.key3 || '')}</textarea>`)}`;
  } else {
    ed = `${field(cur.kind === 'writing' ? 'Fact sheet (instructions, background and quotes)' : 'Prompt or theme', `<textarea rows="16" data-chg="ptext">${esc(pr.text || '')}</textarea>`)}
      ${field('Notes for judges', `<textarea rows="3" data-chg="pnotes">${esc(pr.notes || '')}</textarea>`, 'Judges only.')}`;
  }
  const files = (H.prompts[cur.id] || {}).files || [];
  return `<section class="card split">${side}<div class="grow"><h2>${esc(cur.name)}</h2>${ed}
    <h3>Printable prompt</h3><p class="muted">Optional PDF schools can download and print. Students taking it on the site see the text above.</p>
    <ul class="plain">${files.map(f => `<li><button class="link" data-act="openPromptFile" data-path="${esc(f.path)}">${esc(f.name)}</button></li>`).join('') || '<li class="muted">None yet</li>'}</ul>
    <label class="btn file">Upload PDF<input type="file" accept="application/pdf,image/*" data-chg="promptFile" hidden></label>
    <div class="row end"><button class="btn primary" data-act="promptSave">Save prompt</button></div></div></section>`;
}
ACT.pcat = el => { S.ui.pcat = el.dataset.k; S.ui.pdraft = null; render(); };
CHG.ptext = el => { S.ui.pdraft.text = el.value; };
CHG.pnotes = el => { S.ui.pdraft.notes = el.value; };
CHG.partSet = el => { S.ui.pdraft.parts[el.name] = el.value; if (el.name === 'p1') render(); };
CHG.storySpec = el => { const s = S.ui.pdraft.stories[+el.closest('.story').dataset.i]; s.spec = el.value; s.lines = L.parseHeadSpec(el.value); render(); };
CHG.storyText = el => { S.ui.pdraft.stories[+el.closest('.story').dataset.i].text = el.value; };
CHG.lineSet = el => { const s = S.ui.pdraft.stories[+el.closest('.story').dataset.i], l = s.lines[+el.closest('.chip').dataset.j]; l[el.name] = +el.value; };
ACT.storyAdd = () => { S.ui.pdraft.stories.push({ spec: '', text: '', lines: [] }); render(); };
ACT.storyDel = el => { S.ui.pdraft.stories.splice(+el.closest('.story').dataset.i, 1); render(); };
ACT.promptSave = async () => { const H = S.data.host, d = S.ui.pdraft; H.prompts[d._cat] = Object.assign({ files: (H.prompts[d._cat] || {}).files || [] }, await Api.call('savePrompt', { c: H.rec.id, cat: d._cat, prompt: d })); S.ui.pdraft = null; toast('Prompt saved.'); render(); };
CHG.promptFile = async el => { const f = el.files[0]; if (!f) return; const H = S.data.host; toast('Uploading ' + f.name + '…'); await uploadFile(f, { c: H.rec.id, kind: 'prompt', target: S.ui.pcat }); S.ui.reload = true; toast('Uploaded.'); render(); };
ACT.openPromptFile = el => openFile(S.data.host.rec.id, el.dataset.path);

/* ----- schools and invoices ----- */
function hostSchools(H) {
  const regs = Object.values(H.regs).sort((a, b) => a.school.localeCompare(b.school));
  const total = regs.reduce((t, r) => t + r.invoice.total, 0), paid = regs.filter(r => (r.pay || {}).status === 'paid').length;
  const open = S.ui.openReg;
  return `<section class="card"><h2>Schools & invoices</h2>
    <p>${plural(regs.length, 'school')} · ${plural(regs.reduce((n, r) => n + r.roster.length, 0), 'entry', 'entries')} · ${L.money(total)} billed · ${paid} paid</p>
    <div class="row"><button class="btn" data-act="csvNumbers">Download contestant numbers (CSV)</button><button class="btn" data-act="csvInvoices">Download invoices (CSV)</button></div>
    <div class="scroll"><table class="grid"><thead><tr><th>School</th><th>Adviser</th><th>Conference</th><th>Entries</th><th>Invoice</th><th>Payment</th></tr></thead><tbody>
    ${regs.map(r => `<tr><td><button class="link" data-act="openReg" data-id="${r.id}">${esc(r.school)}</button></td><td>${esc(r.adviser || '')}<br><span class="muted">${esc(r.email || '')}</span></td><td>${esc(r.conf || '')}</td>
      <td>${r.roster.length}</td><td>${L.money(r.invoice.total)}</td>
      <td><select data-chg="payStatus" data-id="${r.id}" aria-label="Payment for ${esc(r.school)}">${opt('unpaid', 'Not paid', (r.pay || {}).status)}${opt('proof', 'Proof received', (r.pay || {}).status)}${opt('paid', 'Paid', (r.pay || {}).status)}</select>
      ${(r.pay || {}).proof ? `<button class="link" data-act="openProof" data-path="${esc(r.pay.proof.path)}">Proof</button>` : ''}</td></tr>
      ${open === r.id ? `<tr class="sub"><td colspan="6">${invoiceTable(r.invoice)}<p><b>Billing contact:</b> ${esc((r.bill || {}).name || '—')} ${esc((r.bill || {}).email || '')} ${esc((r.bill || {}).phone || '')}</p>
        <table class="grid small"><thead><tr><th>Number</th><th>Student</th><th>Contest</th></tr></thead><tbody>${r.roster.map(x => `<tr><td>${esc(x.num || '')}</td><td>${esc(x.name)}</td><td>${esc((H.config.cats.find(c => c.id === x.cat) || {}).name || x.cat)}</td></tr>`).join('')}</tbody></table></td></tr>` : ''}`).join('') || '<tr><td colspan="6" class="muted">No schools yet.</td></tr>'}
    </tbody></table></div></section>`;
}
function invoiceTable(inv) {
  return `<table class="grid small inv"><thead><tr><th>Contest</th><th>Entries</th><th>Fee</th><th>Amount</th></tr></thead><tbody>
    ${inv.lines.map(l => `<tr><td>${esc(l.name)}${l.perUpload ? ` <span class="muted">(each ${esc(l.unit || 'entry')} sent in)</span>` : ''}</td><td>${l.qty}</td><td>${L.money(l.fee)}</td><td>${L.money(l.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No entries yet.</td></tr>'}
    </tbody><tfoot><tr><th colspan="3">Total</th><th>${L.money(inv.total)}</th></tr></tfoot></table>`;
}
ACT.openReg = el => { S.ui.openReg = S.ui.openReg === el.dataset.id ? null : el.dataset.id; render(); };
CHG.payStatus = async el => { const H = S.data.host; H.regs[el.dataset.id].pay = await Api.call('setPay', { c: H.rec.id, reg: el.dataset.id, status: el.value }); toast('Payment updated.'); };
ACT.openProof = el => openFile(S.data.host.rec.id, el.dataset.path);
function csv(name, rowsList) { const s = rowsList.map(r => r.map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' })); a.download = name; a.click(); }
ACT.csvNumbers = () => { const H = S.data.host, out = [['Number', 'Student', 'School', 'Contest']]; for (const r of Object.values(H.regs)) for (const x of r.roster) out.push([x.num, x.name, r.school, (H.config.cats.find(c => c.id === x.cat) || {}).name || x.cat]); out.sort((a, b) => (a === out[0] ? -1 : b === out[0] ? 1 : String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true }))); csv('contestant-numbers.csv', out); };
ACT.csvInvoices = () => { const H = S.data.host, out = [['School', 'Adviser', 'Billing contact', 'Billing email', 'Total', 'Payment']]; for (const r of Object.values(H.regs)) out.push([r.school, r.adviser, (r.bill || {}).name, (r.bill || {}).email, r.invoice.total, (r.pay || {}).status]); csv('invoices.csv', out); };

/* ----- entries ----- */
function hostEntries(H) {
  const cats = H.config.cats, cur = cats.find(c => c.id === S.ui.ecat) || cats[0]; if (!cur) return '<p class="card">No contests yet.</p>';
  S.ui.ecat = cur.id;
  const list = [];
  for (const r of Object.values(H.regs)) for (const x of r.roster) if (x.cat === cur.id) list.push({ x, r, w: H.work[x.id] || {} });
  list.sort((a, b) => String(a.x.num).localeCompare(String(b.x.num), undefined, { numeric: true }));
  const status = w => w.paper ? `Paper scan (${(w.scans || []).length})` : cur.kind === 'inperson' ? 'In person' : cur.kind === 'upload' ? `${plural((w.uploads || []).length, 'file')}${(w.links || []).length ? ', ' + plural(w.links.length, 'link') : ''}${cur.pieces > 1 ? ` of ${cur.pieces}` : ''}${(w.uploads || []).some(u => (u.checks || []).length) ? ' · <span class="bad">check flags</span>' : ''}` : w.submittedAt ? 'Turned in' + (w.auto ? ' (time ran out)' : '') : w.started ? 'Writing' : 'Not started';
  return `<section class="card"><h2>Entries</h2><div class="row"><select data-chg="ecat">${cats.map(c => opt(c.id, c.name, cur.id)).join('')}</select><span class="muted">${plural(list.length, 'entry', 'entries')}</span></div>
    <table class="grid"><thead><tr><th>Number</th><th>Student</th><th>School</th><th>Status</th></tr></thead><tbody>
    ${list.map(({ x, r, w }) => `<tr><td>${esc(x.num)}</td><td>${esc(x.name)}${x.div ? ` <span class="muted">${esc(x.div)}</span>` : ''}</td><td>${esc(r.school)}</td><td>${status(w)}${cur.kind === 'upload' ? (w.uploads || []).map(u => (u.checks || []).map(c => `<div class="flag">${esc(u.name)}: ${esc(c)}</div>`).join('')).join('') + (w.links || []).map(l => `<div><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title || l.url)}</a></div>`).join('') : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No entries.</td></tr>'}
    </tbody></table></section>
    <section class="card"><h2>Download entries</h2><p class="muted">Saves a zip of the entry files to your computer, in a folder per contest, plus a list of video and other links. Schools keep the originals in their students' portfolios.</p>
      <div class="row"><select id="dlCat" aria-label="Which contest">${opt('', 'Every contest', '')}${cats.map(c => opt(c.id, c.name, '')).join('')}</select>
      <button class="btn primary" data-act="dlEntries">Download with names</button><button class="btn" data-act="dlEntries" data-blind="1">Download, numbers only (for judges)</button></div></section>`;
}
ACT.dlEntries = async el => { el.disabled = true; try { await downloadEntries(S.data.host.rec.id, $('#dlCat').value, !!el.dataset.blind); } finally { el.disabled = false; } };
CHG.ecat = el => { S.ui.ecat = el.value; render(); };

/* ----- judges: sign-ups, ties to schools, assignments ----- */
async function hostJudges(H) {
  const G = S.data.hj = S.data.hj && !S.ui.jreload ? S.data.hj : await Api.call('judgingLoad', { c: H.rec.id }); S.ui.jreload = false;
  const J = G.J, link = `${location.origin}/#/c/${H.rec.slug}/judge`, two = L.twoRounds(G.method), byId = Object.fromEntries(G.judges.map(j => [j.id, j]));
  const school = id => (G.schools.find(s => s.id === id) || {}).school || '';
  const approved = G.judges.filter(j => j.status === 'approved'), pending = G.judges.length - approved.length;
  const work = G.cats.filter(c => c.entries || c.judges.length), assigned = work.filter(c => c.judges.length), released = assigned.filter(c => c.toJudges), waiting = assigned.filter(c => !c.toJudges);
  const subs = assigned.flatMap(c => c.judges.map(id => c.sub[id] || {})), turned = subs.filter(x => x.submitted).length;
  const myCats = id => G.cats.filter(c => c.judges.includes(id) || c.tiebreak.includes(id));
  const step = (n, done, title, line) => `<li class="${done ? 'done' : ''}"><span class="n">${done ? '✓' : n}</span><div><b>${title}</b><br><span class="muted">${line}</span></div></li>`;
  const steps = `<section class="card"><h2>Judging</h2><ol class="steps">
    ${step(1, approved.length > 0, 'Judges sign up', `${plural(approved.length, 'judge')} approved${pending ? `, <b>${pending} waiting for you</b>` : ''}`)}
    ${step(2, work.length > 0 && assigned.length === work.length, 'Assign contests', `${assigned.length} of ${plural(work.length, 'contest')} with entries have judges`)}
    ${step(3, assigned.length > 0 && !waiting.length, 'Release entries to judges', assigned.length ? `${released.length} of ${assigned.length} assigned released. Judges see nothing until you release.` : 'Assign judges first.')}
    ${step(4, subs.length > 0 && turned === subs.length, 'Judges turn in', subs.length ? `${turned} of ${subs.length} turned in` : '—')}</ol></section>`;
  const jrow = j => { const mine = myCats(j.id), open = mine.filter(c => !c.final && !(c.sub[j.id] || {}).submitted);
    return `<tr><td><b>${esc(j.name)}</b><br><span class="muted">${esc(j.email)}${j.phone ? ' · ' + esc(j.phone) : ''}</span>${j.bio ? `<br><span class="small">${esc(j.bio)}</span>` : ''}</td>
    <td>${(j.affil || []).map(school).filter(Boolean).map(esc).join(', ') || '<span class="muted">None</span>'}${j.affilText ? `<br><span class="muted">${esc(j.affilText)}</span>` : ''}
      <details><summary class="link">Edit ties</summary><div class="checks">${G.schools.map(s => `<label class="check"><input type="checkbox" data-chg="jAffil" data-id="${j.id}" value="${s.id}"${(j.affil || []).includes(s.id) ? ' checked' : ''}> ${esc(s.school)}</label>`).join('')}</div></details></td>
    <td>${(j.areas || []).length ? j.areas.map(a => esc(L.AREAS[a])).join(', ') : 'Anything'}</td><td>${mine.length ? plural(mine.length, 'contest') + `<br><span class="muted">${j.load} entries</span>` : '<span class="muted">None</span>'}</td>
    <td>${j.signed ? `<button class="link" data-act="openProof" data-path="${esc(j.signed.path)}">Signed</button>` : J.agreement.length ? '<span class="muted">Not yet</span>' : '—'}</td>
    <td>${j.status === 'approved' ? '<span class="ok">Approved</span>' : `<button class="btn small primary" data-act="jApprove" data-id="${j.id}">Approve</button>`}
      ${open.length ? `<br><button class="link" data-act="jMove" data-id="${j.id}">Reassign their work</button>` : ''}<br><button class="link bad" data-act="jRemove" data-id="${j.id}">Remove</button></td></tr>`; };
  const acard = c => {
    const chip = (id, tb) => { const j = byId[id]; if (!j) return ''; const x = c.sub[id] || {};
      return `<span class="chip${tb ? ' tb' : ''}">${esc(j.name)}${tb ? ' (tiebreak)' : ''} <span class="muted">${x.of != null ? `${x.done}/${x.of}` : ''}</span>${x.submitted ? ' <b class="ok">✓</b>' : ''}${!c.final && !x.submitted ? `<button class="link small" data-act="jMove" data-id="${id}" data-cat="${c.id}">Reassign</button>` : ''}<button class="x" data-act="${tb ? 'jUntie' : 'jUnassign'}" data-cat="${c.id}" data-id="${id}" aria-label="Take ${esc(j.name)} off ${esc(c.name)}">×</button></span>`; };
    const free = approved.filter(j => !c.judges.includes(j.id) && !c.tiebreak.includes(j.id));
    const reopen = Object.entries(c.sub).filter(([, x]) => x.submitted).map(([id]) => `<button class="link" data-act="jReopen" data-cat="${c.id}" data-id="${id}">Reopen for ${esc((byId[id] || {}).name || 'judge')}</button>`).join(' ');
    const files = Object.entries(c.sub).flatMap(([id, x]) => (x.files || []).map(f => `<button class="link" data-act="openProof" data-path="${esc(f.path)}">${esc((byId[id] || {}).name || '')}: ${esc(f.name)}</button>`)).join(' ');
    const rel = !c.judges.length ? '<span class="tag">No judges yet</span>' : c.toJudges ? `<span class="tag window">Released to judges</span> <button class="link small" data-act="jRelease" data-cat="${c.id}" data-on="0">Pull back</button>` : `<span class="tag">Not released</span> <button class="btn small primary" data-act="jRelease" data-cat="${c.id}" data-on="1">Release to judges</button>`;
    return `<div class="acard"><div class="row"><div class="grow"><b>${esc(c.name)}</b><br><span class="muted">${plural(c.entries, 'entry', 'entries')}${c.held ? `, ${c.held} held for payment` : ''}${c.round > 1 ? ' · finals' : ''}${c.final ? ' · final' : ''} · ${c.entries ? (c.uncovered ? `<span class="bad">${c.uncovered} need${c.uncovered === 1 ? 's' : ''} a judge</span>` : '<span class="ok">every entry covered</span>') : 'no entries yet'}</span></div><div>${rel}</div></div>
      <div class="chips">${c.judges.map(id => chip(id)).join('')}${c.tiebreak.map(id => chip(id, true)).join('')}</div>
      <div class="row tight wrap">${free.length ? `<select data-chg="jAssign" data-cat="${c.id}" aria-label="Add a judge to ${esc(c.name)}">${opt('', 'Add a judge…', '')}${free.map(j => opt(j.id, j.name + ((j.areas || []).length && !j.areas.includes(c.area) ? ' (other area)' : ''), '')).join('')}</select>` : ''}
        ${two && free.length ? `<select data-chg="jTie" data-cat="${c.id}" aria-label="Add a tiebreaker">${opt('', 'Add a tiebreaker…', '')}${free.map(j => opt(j.id, j.name, '')).join('')}</select>` : ''}
        <label class="mini">Judges per entry ${inp('need', c.need, `type="number" min="1" max="9" class="num" data-chg="jNeed" data-cat="${c.id}" aria-label="Judges per entry for ${esc(c.name)}"`)}</label>
        <label class="mini">Due ${inp('cdl', c.deadline, `type="date" data-chg="jCatDl" data-cat="${c.id}" aria-label="Deadline for ${esc(c.name)}"`)}</label></div>
      ${reopen ? `<div class="small">${reopen}</div>` : ''}${files ? `<div class="small">Uploads: ${files}</div>` : ''}</div>`;
  };
  return steps + `<section class="card"><h2>${plural(G.judges.length, 'judge')}</h2>
    <p>Send judges this sign-up link: <code>${esc(link)}</code> <button class="btn small" data-act="copyLink" data-k="${esc(link)}">Copy</button></p>
    <div class="scroll"><table class="grid"><thead><tr><th>Judge</th><th>Ties to schools</th><th>Can judge</th><th>Assigned</th><th>Agreement</th><th></th></tr></thead><tbody>${G.judges.map(jrow).join('') || '<tr><td colspan="6" class="muted">No judges yet. Share the sign-up link or add one below.</td></tr>'}</tbody></table></div>
    <form class="row" data-form="jAdd">${inp('email', '', 'type="email" placeholder="Judge\'s email" required aria-label="Judge email"')}${inp('name', '', 'placeholder="Name" aria-label="Judge name"')}<button class="btn">Add judge</button></form></section>
    <section class="card"><div class="row"><h2 class="grow">Assign and release</h2><button class="btn" data-act="jAuto">Assign judges automatically</button>${waiting.length ? `<button class="btn primary" data-act="jReleaseAll">Release ${plural(waiting.length, 'contest')} to judges</button>` : ''}</div>
    <p class="muted">Assigning decides who judges what; judges can't see any entries until you release them. Judges never see entries from schools they're tied to. ${two ? 'A tiebreaker sees only the entries the first judges split on. ' : ''}If a judge doesn't follow through, use Reassign to hand their contests to someone else.</p>
    ${work.length ? work.map(acard).join('') : '<p class="muted">No entries yet.</p>'}</section>
    <details class="card" id="jset"${S.ui.jsetOpen || !(J.agreement.length || J.deadline) ? ' open' : ''}><summary><h2 class="inline">Judging settings and agreement</h2></summary>
    <form data-form="jSettings"><div class="grid3">${field('Judging due', inp('deadline', J.deadline, 'type="date"'))}${field('Signed agreement due', inp('agreementDue', J.agreementDue, 'type="date"'))}
      ${field('Judges\' comments go to schools', `<select name="feedback">${opt('with-results', 'With the results', J.feedback)}${opt('never', 'Never (managers only)', J.feedback)}</select>`)}</div>
      <label class="check"><input type="checkbox" name="autoApprove"${J.autoApprove ? ' checked' : ''}> Approve judges as soon as they sign up</label>
      ${field('Comment library', `<textarea name="library" rows="5" placeholder="One comment per line">${esc((J.library || []).join('\n'))}</textarea>`, 'Judges click or drag these onto an entry or a photo.')}
      <button class="btn primary">Save judging settings</button></form>
    <h3>Judge agreement</h3><p class="muted">Upload the agreement or contract judges must sign. They download it, sign it and upload it back.</p>
    <ul class="plain">${J.agreement.map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a> <button class="link bad" data-act="agrDel" data-path="${esc(f.path)}">Remove</button></li>`).join('') || '<li class="muted">None yet</li>'}</ul>
    <label class="btn file">Upload agreement<input type="file" accept="application/pdf,image/*,.doc,.docx" data-chg="agrFile" hidden></label></details>`;
}
ACT.jRelease = async el => { const on = el.dataset.on === '1', r = await Api.call('releaseToJudges', { c: S.data.host.rec.id, cats: [el.dataset.cat], on }); toast(on ? `Released. ${plural(r.judges, 'judge')} can start${r.mailed ? ' and were emailed' : ''}.` : 'Pulled back. Judges can\'t see these entries now.'); S.ui.jreload = true; render(); };
ACT.jReleaseAll = async () => {
  const G = S.data.hj, w = G.cats.filter(c => c.judges.length && !c.toJudges), short = w.filter(c => c.uncovered);
  if (!(await ask(`Release ${plural(w.length, 'contest')} to judges? Their judges can see and judge the entries right away.${short.length ? ` ${plural(short.length, 'contest')} still ${short.length === 1 ? 'has' : 'have'} entries with no judge: ${short.map(c => c.name).join(', ')}.` : ''}`, 'Release'))) return;
  const r = await Api.call('releaseToJudges', { c: S.data.host.rec.id, cats: 'all', on: true }); toast(`Released ${plural(r.changed, 'contest')} to ${plural(r.judges, 'judge')}${r.mailed ? '; they were emailed' : ''}.`); S.ui.jreload = true; render();
};
/* Reassign: pick who takes over each of a judge's unfinished contests. */
ACT.jMove = el => {
  const G = S.data.hj, from = G.judges.find(j => j.id === el.dataset.id), only = el.dataset.cat || '';
  const cats = G.cats.filter(c => (c.judges.includes(from.id) || c.tiebreak.includes(from.id)) && !c.final && (only ? c.id === only : !(c.sub[from.id] || {}).submitted));
  const load = {}; for (const j of G.judges) load[j.id] = j.load || 0;
  const others = c => c.judges.filter(id => id !== from.id).length;
  const pickFor = c => G.judges.filter(j => j.status === 'approved' && j.id !== from.id && !c.judges.includes(j.id) && !c.tiebreak.includes(j.id)).sort((a, b) => ((a.areas || []).length && !a.areas.includes(c.area)) - ((b.areas || []).length && !b.areas.includes(c.area)) || load[a.id] - load[b.id]);
  const rows = cats.map(c => { const x = c.sub[from.id] || {}, cand = pickFor(c);
    return `<div class="mvrow"><label class="check"><input type="checkbox" name="mv" value="${c.id}" checked> <b>${esc(c.name)}</b> <span class="muted">${x.of != null ? `${x.done} of ${x.of} decided` : ''}${x.submitted ? ', turned in' : ''}</span></label>
      ${cand.length || others(c) ? `<select name="to_${c.id}" aria-label="New judge for ${esc(c.name)}">${cand.map(j => opt(j.id, `${j.name} (${j.load} entries now)`, cand.length ? cand[0].id : 'none')).join('')}${others(c) ? opt('none', `No one new: just take ${from.name} off (${plural(others(c), 'other judge')} already on it)`, cand.length ? cand[0].id : 'none') : ''}</select>` : '<span class="bad small">No other approved judge is free for this contest. Add one first.</span>'}</div>`; }).join('');
  modal(`<form data-form="jMoveGo" data-from="${from.id}"><h2>Reassign ${esc(from.name)}'s work</h2>
    <p class="muted">Pick who takes over. ${esc(from.name)} comes off these contests and stops seeing their entries.</p>${rows || '<p>Nothing left to move.</p>'}
    <label class="check"><input type="checkbox" name="carry" checked> Give the new judge ${esc(from.name)}'s decisions as a head start, so they only finish what's left</label>
    ${field('New due date (optional)', inp('deadline', '', 'type="date"'))}
    <div class="row end"><button type="button" class="btn" data-act="askNo">Cancel</button><button class="btn primary"${rows ? '' : ' disabled'}>Reassign</button></div></form>`);
  S._ask = () => {};
};
FORM.jMoveGo = async f => {
  const from = () => (S.data.hj.judges.find(j => j.id === f.dataset.from) || {}).name || 'The judge';
  const moves = $$('input[name=mv]:checked', f).map(x => ({ cat: x.value, to: (f.querySelector(`[name="to_${x.value}"]`) || {}).value })).filter(m => m.to);
  if (!moves.length) { toast('Check at least one contest with a judge to take it.'); return; }
  const r = await Api.call('reassignJudge', { c: S.data.host.rec.id, from: f.dataset.from, moves, carry: f.querySelector('[name=carry]').checked, deadline: f.querySelector('[name=deadline]').value });
  closeModal();
  const msg = r.moved.map(m => m.off ? `${from(m)} taken off ${m.name}` : `${m.name} → ${m.to}${m.carried ? ` (${m.carried} decisions carried over)` : ''}${m.blocked ? `; ${m.blocked} entries are from schools ${m.to} is tied to and need another judge` : ''}${m.released ? '' : '; not released yet'}`).join('. ');
  toast('Reassigned: ' + msg + '.', r.moved.some(m => m.blocked) ? 'bad' : '', 10000); S.ui.jreload = true; render();
};
const jre = async p => { await p; S.ui.jreload = true; render(); };
ACT.copyLink = async el => { try { await navigator.clipboard.writeText(el.dataset.k); toast('Link copied.'); } catch (e) { toast(el.dataset.k); } };
FORM.jSettings = async (f, d) => { await Api.call('judgingSave', { c: S.data.host.rec.id, settings: { deadline: d.deadline, agreementDue: d.agreementDue, feedback: d.feedback, autoApprove: !!d.autoApprove, library: d.library } }); toast('Judging settings saved.'); S.ui.jreload = true; render(); };
FORM.jAdd = (f, d) => jre(Api.call('judgeAdd', { c: S.data.host.rec.id, email: d.email, name: d.name }));
ACT.jApprove = el => jre(Api.call('judgeSet', { c: S.data.host.rec.id, id: el.dataset.id, patch: { status: 'approved' } }));
ACT.jRemove = async el => { if (!(await ask('Remove this judge? Their assignments are cleared.', 'Remove'))) return; jre(Api.call('judgeSet', { c: S.data.host.rec.id, id: el.dataset.id, patch: { remove: true } })); };
CHG.jAffil = el => { const id = el.dataset.id, affil = $$(`input[data-chg=jAffil][data-id="${id}"]:checked`).map(x => x.value); jre(Api.call('judgeSet', { c: S.data.host.rec.id, id, patch: { affil } })); };
const catOf = id => S.data.hj.cats.find(c => c.id === id);
CHG.jAssign = el => { if (!el.value) return; const c = catOf(el.dataset.cat); jre(Api.call('assignSet', { c: S.data.host.rec.id, cat: c.id, judges: c.judges.concat(el.value) })); };
ACT.jUnassign = el => { const c = catOf(el.dataset.cat); jre(Api.call('assignSet', { c: S.data.host.rec.id, cat: c.id, judges: c.judges.filter(x => x !== el.dataset.id) })); };
CHG.jTie = el => { if (!el.value) return; const c = catOf(el.dataset.cat); jre(Api.call('assignSet', { c: S.data.host.rec.id, cat: c.id, tiebreak: c.tiebreak.concat(el.value) })); };
ACT.jUntie = el => { const c = catOf(el.dataset.cat); jre(Api.call('assignSet', { c: S.data.host.rec.id, cat: c.id, tiebreak: c.tiebreak.filter(x => x !== el.dataset.id) })); };
CHG.jNeed = el => jre(Api.call('assignSet', { c: S.data.host.rec.id, cat: el.dataset.cat, need: +el.value }));
CHG.jCatDl = el => jre(Api.call('assignSet', { c: S.data.host.rec.id, cat: el.dataset.cat, deadline: el.value }));
ACT.jReopen = el => jre(Api.call('reopenJudge', { c: S.data.host.rec.id, cat: el.dataset.cat, judge: el.dataset.id }));
ACT.jAuto = async () => { const r = await Api.call('autoAssign', { c: S.data.host.rec.id }); toast(`Added ${plural(r.added, 'assignment')}.${r.short.length ? ' Still short: ' + r.short.join('; ') : ''}`, r.short.length ? 'bad' : '', 9000); S.ui.jreload = true; render(); };
document.addEventListener('toggle', e => { if (e.target.id === 'jset') S.ui.jsetOpen = e.target.open; }, true);
CHG.agrFile = async el => { const f = el.files[0]; if (!f) return; S.ui.jsetOpen = true; toast('Uploading…'); await uploadFile(f, { c: S.data.host.rec.id, kind: 'agreement' }); S.ui.jreload = true; toast('Agreement uploaded.'); render(); };
ACT.agrDel = el => jre(Api.call('judgingSave', { c: S.data.host.rec.id, settings: { removeAgreement: el.dataset.path } }));

/* ----- results: combine the judges' marks, approve, release ----- */
async function hostResults(H) {
  const R = S.data.hr = await Api.call('resultsLoad', { c: H.rec.id, cat: S.ui.rcat || '' }); S.ui.rcat = R.cat.id;
  const lv = R.levels, two = L.twoRounds(R.method), markTxt = m => m.who + ': ' + (m.thumb ? (m.thumb > 0 ? 'up' : 'down') : m.level != null && m.level >= 0 ? lv[m.level] : m.rank ? '#' + m.rank : m.score != null ? m.score : m.level === -1 ? 'no award' : '—');
  const who = o => `${esc(o.num)}</td><td>${esc(o.name)}${o.div ? ` <span class="muted">${esc(o.div)}</span>` : ''}</td><td>${esc(o.school)}`;
  const comments = o => o.marks.filter(m => m.comment).map(m => `<div class="small"><b>${esc(m.who)}:</b> ${esc(m.comment)}</div>`).join('');
  let body = '';
  if (two && R.round === 1) {
    const sp = R.screen.filter(o => o.status === 'split').length, wait = R.screen.filter(o => o.status === 'waiting').length;
    body = `<h3>${R.method === 'select' ? 'Selecting finalists' : 'Screening'}</h3><p class="muted">${R.screen.filter(o => o.status === 'advance').length} advancing, ${sp} split, ${wait} waiting for judges. ${sp ? 'Add a tiebreaker on the Judges tab, or check the splits you want to keep.' : ''}</p>
      <table class="grid"><thead><tr><th>Advance</th><th>Number</th><th>Student</th><th>School</th><th>Votes</th><th>Status</th></tr></thead><tbody>
      ${R.screen.map(o => `<tr class="${o.status}"><td><input type="checkbox" class="adv" value="${o.row}"${o.status === 'advance' ? ' checked' : ''} aria-label="Advance ${esc(o.num)}"></td><td>${who(o)}</td><td>${o.marks.map(markTxt).join(', ') || '—'}${comments(o)}</td><td>${{ advance: '<span class="ok">Advances</span>', out: 'Out', split: '<b class="bad">Split</b>', waiting: '<span class="muted">Waiting</span>' }[o.status]}</td></tr>`).join('')}</tbody></table>
      <button class="btn primary" data-act="rFinals">Send checked entries to the finals</button>`;
  } else if (R.results) {
    const fin = R.final ? Object.fromEntries(R.final.list.map(x => [x.row, x.level])) : null;
    body = `${two ? `<p class="muted">Finals: ${plural(R.results.length, 'entry', 'entries')}. <button class="link" data-act="rBack">Back to ${R.method === 'select' ? 'selection' : 'screening'}</button></p>` : ''}
      <table class="grid"><thead><tr><th>Number</th><th>Student</th><th>School</th><th>Judges</th><th>${R.mode === 'rank' ? 'Rank total' : R.mode === 'score' ? 'Average' : R.mode === 'place' ? 'Points' : ''}</th><th>Award</th></tr></thead><tbody>
      ${R.results.map(o => `<tr><td>${who(o)}</td><td>${o.marks.map(markTxt).join(', ') || '<span class="muted">Not judged yet</span>'}${comments(o)}</td><td>${R.mode === 'rank' ? o.sum : R.mode === 'score' ? (o.avg == null ? '—' : o.avg) : R.mode === 'place' ? o.key : ''}</td>
        <td><select class="award" data-row="${o.row}"${fin ? ' disabled' : ''} aria-label="Award for ${esc(o.num)}">${opt('-1', 'No award', String(fin ? (fin[o.row] ?? -1) : o.proposed))}${lv.map((l, k) => opt(String(k), l, String(fin ? (fin[o.row] ?? -1) : o.proposed))).join('')}</select></td></tr>`).join('')}</tbody></table>
      ${R.final ? `<p class="ok">Approved ${esc(new Date(R.final.at).toLocaleString())}.</p><button class="btn" data-act="rUndo">Change these results</button>` : `<p class="muted">The awards are proposed from the judges' marks. Change any you need, then approve.</p><button class="btn primary" data-act="rApprove">Approve ${esc(R.cat.name)} results</button>`}`;
  }
  const pub = `${location.origin}/#/c/${H.rec.slug}/results`;
  return `<section class="card"><h2>Results</h2>
    <div class="row"><select data-chg="rcat" aria-label="Contest">${R.cats.map(c => opt(c.id, (c.final ? '✓ ' : '') + c.name + (c.round > 1 ? ' (finals)' : ''), R.cat.id)).join('')}</select>
      <span class="muted">${R.cats.filter(c => c.final).length} of ${R.cats.length} approved${R.held ? ` · ${R.held} held for payment` : ''}</span></div>
    ${body}</section>
    ${certPanel(R)}
    <section class="card"><h2>Release</h2><label class="check"><input type="checkbox" data-chg="rRelease"${R.released ? ' checked' : ''}> Results are public${R.feedback === 'with-results' ? ', and schools can read the judges\' comments' : ''}</label>
      <p>Results page: <a href="#/c/${esc(H.rec.slug)}/results">${esc(pub)}</a>. Only approved contests show, with a gallery of winning photos and designs.</p>
      <button class="btn" data-act="rCsv">Download approved results (CSV)</button>
      ${R.sweeps.length ? `<h3>Sweepstakes</h3><table class="grid small"><thead><tr><th>School</th><th>Points</th></tr></thead><tbody>${R.sweeps.map(s => `<tr><td>${esc(s.school)}</td><td>${s.pts}</td></tr>`).join('')}</tbody></table>` : ''}</section>`;
}
CHG.rcat = el => { S.ui.rcat = el.value; render(); };
ACT.rFinals = async () => { const rows = $$('input.adv:checked').map(x => x.value); if (!rows.length) { toast('Check at least one entry.'); return; } await Api.call('startFinals', { c: S.data.host.rec.id, cat: S.ui.rcat, rows }); toast(plural(rows.length, 'entry', 'entries') + ' sent to the finals. Judges now see them.'); render(); };
ACT.rBack = async () => { if (!(await ask('Go back to screening? Finals marks are kept but the finals list is cleared.', 'Go back'))) return; await Api.call('startFinals', { c: S.data.host.rec.id, cat: S.ui.rcat, rows: [] }); render(); };
ACT.rApprove = async () => { const list = $$('select.award').map(s => ({ row: s.dataset.row, level: +s.value })).filter(x => x.level >= 0); await Api.call('finalize', { c: S.data.host.rec.id, cat: S.ui.rcat, list }); toast('Results approved.'); render(); };
ACT.rUndo = async () => { await Api.call('finalize', { c: S.data.host.rec.id, cat: S.ui.rcat, undo: true }); render(); };
CHG.rRelease = async el => { await Api.call('judgingSave', { c: S.data.host.rec.id, settings: { released: el.checked } }); toast(el.checked ? 'Results released.' : 'Results hidden again.'); };
ACT.rCsv = async () => { const r = await Api.call('results', { c: S.data.host.rec.id, preview: true }); if (!r.released) { toast('Release the results first, or approve some contests.'); return; } const out = [['Contest', 'Award', 'Number', 'Student', 'School']]; for (const c of r.cats) for (const w of c.winners) out.push([c.name, w.award, w.num, w.name, w.school]); csv('results.csv', out); };

ACT.delTest = async () => { if (!(await ask('Delete this test meet? This can\'t be undone.', 'Delete'))) return; await Api.call('deleteTest', { c: S.data.host.rec.id }); S.meChecked = false; toast('Test meet deleted.'); go(''); };

/* ----- messages: email schools and judges ----- */
const MAILTPL = {
  invite: ['Invite judges', 'Will you judge {contest}?', 'Hi,\n\nWould you judge {contest}? Judging is online and blind, and it\'s due {deadline}. Sign up here, and tell us which schools you\'re tied to so you never judge them:\n{judgeLink}\n\nThank you!\n{host}'],
  remind: ['Judging reminder', 'Reminder: judging for {contest} is due {deadline}', 'Hi {name},\n\nThank you for judging {contest}. Your entries are waiting here, and they\'re due {deadline}:\n{judgeLink}\n\n{host}'],
  agreement: ['Judge agreement', 'Please sign the judge agreement for {contest}', 'Hi {name},\n\nPlease download the judge agreement, sign it and upload it here:\n{judgeLink}\n\n{host}'],
  register: ['Registration is open', 'Registration is open: {contest}', 'Hi {name},\n\nRegistration for {contest} is open. The invitation, dates and contests are here:\n{contestLink}\n\nRegister your school and students here:\n{schoolLink}\n\n{host}'],
  pay: ['Payment reminder', 'Payment reminder: {contest}', 'Hi {name},\n\nOur records don\'t show payment yet for {school}. Your invoice is here, and you can upload a PO or proof of payment on the same page:\n{schoolLink}\n\n{host}'],
  results: ['Results are posted', 'Results are posted: {contest}', 'Hi {name},\n\nResults for {contest} are posted. Your students\' awards and the judges\' comments are on your school page:\n{schoolLink}\n\nAll winners: {resultsLink}\n\n{host}'],
  blank: ['Blank message', '', '']
};
const TPLFOR = { custom: 'invite', judges: 'remind', judgesLeft: 'remind', unsigned: 'agreement', pendingJudges: 'remind', advisers: 'register', unpaid: 'pay' };
async function hostMessages(H) {
  const M = S.data.hm = await Api.call('mailLoad', { c: H.rec.id }), g = S.ui.mgroup || 'custom', t = S.ui.mtpl || TPLFOR[g] || 'blank', tp = MAILTPL[t];
  const subj = S.ui.msubj != null ? S.ui.msubj : tp[1], body = S.ui.mbody != null ? S.ui.mbody : tp[2];
  return `<section class="card"><h2>Messages</h2>
    ${M.configured ? `<p class="ok">Email is connected. Messages go out from ${esc(M.from)}, one to each person.</p>` : `<div class="status closed">Email isn't connected yet, so <b>Send</b> opens your own email with everyone in BCC. To send straight from the site, add <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> in Vercel.</div>`}
    <form data-form="mSend"><div class="grid2">${field('To', `<select name="group" data-chg="mGroup">${opt('custom', 'Addresses I type in', g)}${Object.entries(M.groups).map(([k, v]) => opt(k, `${v.label} (${v.count})`, g)).join('')}</select>`)}
      ${field('Start from', `<select data-chg="mTpl">${Object.entries(MAILTPL).map(([k, v]) => opt(k, v[0], t)).join('')}</select>`)}</div>
      ${g === 'custom' ? field('Email addresses', `<textarea name="to" rows="2" placeholder="Separate with commas or new lines">${esc(S.ui.mto || '')}</textarea>`) : `<p class="muted small">${esc((M.groups[g] || { emails: [] }).emails.slice(0, 12).join(', '))}${(M.groups[g] || { emails: [] }).emails.length > 12 ? '…' : ''}</p>`}
      ${field('Subject', inp('subject', subj, 'required data-inp="mSubj"'))}
      ${field('Message', `<textarea name="body" rows="9" required data-inp="mBody">${esc(body)}</textarea>`, 'These fill in for each person: {name} {school} {contest} {deadline} {judgeLink} {schoolLink} {contestLink} {resultsLink} {host}')}
      <button class="btn primary">Send</button></form>
    <label class="check"><input type="checkbox" data-chg="mAuto"${M.autoMail ? ' checked' : ''}${M.configured ? '' : ' disabled'}> Send automatic emails: when a judge is approved, and when results are released</label></section>
    ${M.log.length ? `<section class="card"><h2>Sent</h2><table class="grid small"><tbody>${M.log.map(x => `<tr><td>${esc(new Date(x.at).toLocaleString())}</td><td>${esc(x.group)}</td><td>${esc(x.subject)}</td><td>${x.count} sent${x.failed ? `, <span class="bad">${x.failed} failed</span>` : ''}</td></tr>`).join('')}</tbody></table></section>` : ''}`;
}
CHG.mGroup = el => { S.ui.mgroup = el.value; S.ui.mtpl = TPLFOR[el.value]; S.ui.msubj = S.ui.mbody = null; render(); };
CHG.mTpl = el => { S.ui.mtpl = el.value; S.ui.msubj = S.ui.mbody = null; render(); };
INP.mSubj = el => { S.ui.msubj = el.value; };
INP.mBody = el => { S.ui.mbody = el.value; };
CHG.mAuto = el => Api.call('judgingSave', { c: S.data.host.rec.id, settings: { autoMail: el.checked } }).then(() => toast('Saved.'));
FORM.mSend = async (f, d) => {
  if (d.group === 'custom') S.ui.mto = d.to;
  const r = await Api.call('mailSend', { c: S.data.host.rec.id, group: d.group, to: d.to, subject: d.subject, body: d.body });
  if (r.configured) { toast(`Sent ${plural(r.sent, 'email')}.${r.failed ? ' ' + r.failed + ' failed.' : ''}`, r.failed ? 'bad' : ''); S.ui.msubj = S.ui.mbody = null; render(); return; }
  const to = r.to.join(','), href = `mailto:?bcc=${encodeURIComponent(to)}&subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(r.text)}`;
  modal(`<h2>Send from your email</h2><p>Email isn't connected to the site yet, so this opens your own email with ${plural(r.to.length, 'person', 'people')} in BCC. {name} can't fill in this way, so it says "there".</p>
    ${href.length < 1900 ? `<p><a class="btn primary" href="${esc(href)}">Open in my email</a></p>` : '<p class="muted">The list is too long for a link. Copy the addresses and the message instead.</p>'}
    <div class="row"><button class="btn" data-act="mCopy" data-k="to">Copy addresses</button><button class="btn" data-act="mCopy" data-k="body">Copy message</button><span class="grow"></span><button class="btn" data-act="askNo">Close</button></div>`);
  S._mail = r; S._ask = () => {};
};
ACT.mCopy = async el => { const r = S._mail; try { await navigator.clipboard.writeText(el.dataset.k === 'to' ? r.to.join(', ') : r.subject + '\n\n' + r.text); toast('Copied.'); } catch (e) { toast('Copy failed. Select and copy by hand.', 'bad'); } };

/* ----- certificates ----- */
function certHtml(list, cert, contest, hostName) {
  const c = Object.assign({ title: 'Certificate of Achievement', signer: '', signerTitle: '', note: '', color: '#1d5fbf' }, cert || {}), when = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  return `<title>Certificates</title><style>@page{size:letter landscape;margin:0}body{margin:0;font-family:Georgia,'Times New Roman',serif;color:#1d232a}
    .cert{width:11in;height:8.5in;box-sizing:border-box;padding:.55in;page-break-after:always;display:flex}.frame{flex:1;border:10px double ${c.color};padding:.45in .6in;display:flex;flex-direction:column;align-items:center;text-align:center}
    .t{font-size:40px;letter-spacing:.04em;color:${c.color};margin:6px 0 2px}.c{font:600 15px system-ui;letter-spacing:.12em;text-transform:uppercase;color:#555}.p{margin-top:22px;font-size:17px}
    .n{font-size:46px;margin:6px 0;border-bottom:1px solid #999;padding:0 30px 4px}.s{font-size:19px;color:#444}.a{font-size:30px;margin-top:22px;color:${c.color}}.k{font-size:20px;margin-top:4px}
    .note{margin-top:14px;font-size:15px;color:#555}.sig{margin-top:auto;display:flex;justify-content:space-between;width:100%;font:14px system-ui;color:#333}.sig div{border-top:1px solid #555;padding-top:6px;min-width:3in}</style>
    ${list.map(x => `<div class="cert"><div class="frame"><div class="c">${esc(contest)}</div><div class="t">${esc(x.award ? c.title : 'Certificate of Participation')}</div><div class="p">presented to</div>
      <div class="n">${esc(x.name)}</div><div class="s">${esc(x.school || '')}</div>${x.award ? `<div class="a">${esc(x.award)}</div>` : ''}<div class="k">${esc(x.cat || '')}</div>${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
      <div class="sig"><div>${esc(c.signer || hostName || '')}${c.signerTitle ? '<br>' + esc(c.signerTitle) : ''}</div><div>${esc(when)}</div></div></div></div>`).join('')}`;
}
function printCerts(list, cert, contest, hostName) {
  if (!list.length) { toast('No certificates to print yet.'); return; }
  const w = window.open('', '_blank'); w.document.write(certHtml(list, cert, contest, hostName)); w.document.close(); setTimeout(() => w.print(), 400);
}
function certPanel(R) {
  const c = Object.assign({ title: 'Certificate of Achievement', signer: '', signerTitle: '', note: '', color: '#1d5fbf', participation: false }, R.cert || {});
  return `<section class="card"><h2>Certificates</h2><form data-form="certSave"><div class="grid3">${field('Title', inp('title', c.title))}${field('Signed by', inp('signer', c.signer))}${field('Their title', inp('signerTitle', c.signerTitle, 'placeholder="Contest director"'))}</div>
    <div class="grid2">${field('A line at the bottom', inp('note', c.note, 'placeholder="Optional"'))}${field('Color', inp('color', c.color, 'type="color"'))}</div>
    <label class="check"><input type="checkbox" name="participation"${c.participation ? ' checked' : ''}> Advisers can print participation certificates for every student, too</label>
    <div class="row"><button class="btn">Save</button><span class="grow"></span><button type="button" class="btn primary" data-act="certPrint" data-k="win">Print winners' certificates</button><button type="button" class="btn" data-act="certPrint" data-k="all">Print participation certificates</button></div></form></section>`;
}
FORM.certSave = async (f, d) => { await Api.call('judgingSave', { c: S.data.host.rec.id, settings: { cert: { title: d.title, signer: d.signer, signerTitle: d.signerTitle, note: d.note, color: d.color, participation: !!d.participation } } }); toast('Certificate settings saved.'); render(); };
ACT.certPrint = async el => {
  const H = S.data.host, r = await Api.call('results', { c: H.rec.id, preview: true, all: el.dataset.k === 'all' });
  const list = el.dataset.k === 'all' ? (r.everyone || []).map(x => ({ name: x.name, school: x.school, cat: x.cat })) : r.cats.flatMap(c => c.winners.map(w => ({ name: w.name, school: w.school, award: w.award, cat: c.name })));
  printCerts(list, r.cert, r.name, r.host);
};
