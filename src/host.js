/* ---------- Host dashboard: setup, contests, prompts, schools, entries ---------- */
const HTABS = [['setup', 'Setup'], ['cats', 'Contests'], ['prompts', 'Prompts'], ['schools', 'Schools & invoices'], ['entries', 'Entries']];
async function hostView(slug) {
  if (!S.data.host || S.data.hostSlug !== slug || S.ui.reload) { S.data.host = await Api.call('hostLoad', { c: slug }); S.data.hostSlug = slug; S.ui.reload = false; S.ui.draft = null; }
  const H = S.data.host, t = S.ui.htab || 'setup';
  const body = { setup: hostSetup, cats: hostCats, prompts: hostPrompts, schools: hostSchools, entries: hostEntries }[t](H);
  return page(`<a href="#/c/${esc(H.rec.slug)}">${esc(H.config.name)}</a> · Host`, `
    <nav class="tabs">${HTABS.map(([k, l]) => `<button class="tab${k === t ? ' on' : ''}" data-act="htab" data-k="${k}">${l}</button>`).join('')}</nav>${body}`);
}
ACT.htab = el => { S.ui.htab = el.dataset.k; S.ui.draft = null; render(); };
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
      ${field('Points for each level', inp('awPoints', ((c.awards || {}).points || []).join(', ')), 'Optional, for sweepstakes, like 5, 4, 3, 1.')}${field('Sweepstakes award', inp('awSweeps', (c.awards || {}).sweeps || ''), 'Optional, like Blue and Gold Award.')}</div>
    ${field('How judging works', `<textarea name="awRounds" rows="2">${esc((c.awards || {}).rounds || '')}</textarea>`)}
    <button class="btn primary">Save setup</button></form>`;
}
CHG.dateDay = el => { const s = el.parentNode.querySelector('.wd'); if (s) s.textContent = L.weekday(el.value); };
FORM.saveSetup = async (f, d) => {
  const H = S.data.host, c = draftCfg();
  const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
  Object.assign(c, { name: d.name, intro: d.intro, payGate: d.payGate, conferences: list(d.conferences), divisions: list(d.divisions), schoolFee: +d.schoolFee || 0,
    awards: { method: d.awMethod, levels: list(d.awLevels), points: list(d.awPoints).map(Number), sweeps: d.awSweeps, rounds: d.awRounds } });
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
    </tbody></table><p class="muted">Judging and results come next.</p></section>`;
}
CHG.ecat = el => { S.ui.ecat = el.value; render(); };
