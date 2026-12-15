/* ---------- Advisers: register, roster, invoice, payment, run timed contests, upload entries ---------- */
/* The school page is a hub of big buttons; each opens its own page, so a phone never has to scroll past everything. */
const SSECS = { enter: "Enter students' work", timed: 'Timed contests', entries: 'Entries sent in', students: 'Students and numbers', pay: 'Invoice and payment', results: 'Results', contact: 'School contact' };
async function adviserView(slug, sec) {
  if (!S.data.adv || S.data.advSlug !== slug || S.ui.reload) { S.data.adv = await Api.call('myContest', { c: slug }); S.data.advSlug = slug; S.ui.reload = false; S.ui.roster = null; if (S.data.adv.reg && S.data.adv.contest.status === 'window') await libData(true).catch(() => {}); }
  const A = S.data.adv, c = A.contest, reg = A.reg, base = `#/c/${esc(c.slug)}/school`;
  const hostLink = A.host ? ` · <a href="#/host/${esc(c.slug)}">Manager view</a>` : '';
  if (!reg) {
    if (!L.regOpen(c, Api.now())) return page(esc(c.name), `<section class="card"><h1>${esc(c.name)}</h1><p>Registration closed on ${esc(L.niceDate(c.dates.regDeadline))}.</p></section>`);
    return page(`<a href="#/c/${esc(c.slug)}">${esc(c.name)}</a>${hostLink}`, `<form class="card" data-form="register"><h1>Register your school</h1>${schoolFields({ email: A.me.email, adviser: A.me.name }, c)}
      <h2>Students</h2><p class="muted">Add each student to every contest they'll enter. Contestant numbers are assigned when you register. You can change entries until ${esc(L.niceDate(c.dates.regDeadline))}. Sending in photos or other work? You can also add students as you enter their work, once the contest window opens.</p>
      ${rosterEditor(c, [], true)}<button class="btn primary">Register</button></form>`);
  }
  const locked = !L.regOpen(c, Api.now()), now = Api.now();
  const up = c.cats.filter(x => x.kind === 'upload'), timed = c.cats.filter(x => !['upload', 'inperson'].includes(x.kind)), mine = cat => reg.roster.filter(r => r.cat === cat.id);
  const upOpen = up.filter(x => L.catOpen(c, x, now)), sent = up.reduce((n, cat) => n + mine(cat).reduce((k, r) => { const w = A.work[r.id] || {}; return k + (w.uploads || []).length + (w.links || []).length; }, 0), 0);
  const status = `<div class="status ${c.status}">${{ registration: `Registration is open until ${esc(L.niceDate(c.dates.regDeadline))}.`, closed: `Registration is closed. The contest window opens ${esc(L.niceDate(c.dates.windowStart))}.`, window: `The contest window is open until ${esc(L.niceDate(c.dates.windowEnd))}.${locked ? '' : ` You can still add or drop entries until ${esc(L.niceDate(c.dates.regDeadline))}.`}`, over: 'The contest window has closed.' }[c.status]}</div>`;
  const crumb = `<a href="#/c/${esc(c.slug)}">${esc(c.name)}</a> · <a href="${base}">${esc(reg.school)}</a>${hostLink}`;
  if (sec && SSECS[sec]) {
    const body = sec === 'enter' ? enterView(A) : sec === 'timed' ? timedPanel(A) : sec === 'entries' ? entriesPanel(A)
      : sec === 'students' ? `<form data-form="saveRoster">${rosterEditor(c, reg.roster, !locked)}${locked ? '<p class="muted">Entries are locked. Email the contest manager to make changes.</p>' : '<button class="btn primary">Save students</button>'}</form><p class="muted">These entries add up to <b>${L.money((reg.invoice || {}).total || 0)}</b> on <a href="${base}/pay">your invoice</a>.</p>`
      : sec === 'pay' ? payPanel(A) : sec === 'results' ? (A.results ? resultsPanel(A) : '<p class="muted">Results aren\'t posted yet.</p>') : `<form data-form="saveSchool">${schoolFields(reg, c)}<button class="btn">Save</button></form>`;
    return page(crumb, `<p class="back"><a href="${base}">‹ ${esc(reg.school)}</a></p><section class="card" id="${sec}"><h1>${SSECS[sec]}</h1>${body}</section>`);
  }
  const inv = reg.invoice || {}, pay = (reg.pay || {}).status || 'unpaid';
  const tile = (k, sub, hot) => `<a class="tile${hot ? ' hot' : ''}" href="${base}/${k}"><b>${SSECS[k]}</b><span class="muted">${sub}</span></a>`;
  const tiles = [
    up.length ? tile('enter', upOpen.length ? 'Photos, designs, PDFs, links and publication pages. Pick the student, add their work, choose contests.' : `Opens ${esc(L.niceDate(c.dates.windowStart))}.`, upOpen.length > 0) : '',
    up.length ? tile('entries', sent ? `${plural(sent, 'piece')} sent in. Check rule warnings and remove pieces.` : 'Nothing sent in yet.') : '',
    timed.some(cat => mine(cat).length) ? tile('timed', c.status === 'window' ? 'Start a session and give students a join code.' : 'Sessions start when the contest window opens.', c.status === 'window') : '',
    tile('students', `${plural(reg.roster.length, 'entry', 'entries')} and contestant numbers${locked ? ' (locked)' : ''}.`),
    tile('pay', `${L.money(inv.total || 0)} · ${{ unpaid: 'not paid yet', proof: 'proof received', paid: 'paid' }[pay]}`),
    A.results ? tile('results', 'Awards, certificates and the judges\' comments.', true) : '',
    tile('contact', 'Adviser and billing contact.')].join('');
  return page(crumb, `${status}<section class="hero"><h1>${esc(reg.school)}</h1><p class="muted">${esc(c.name)}</p></section>
    <div class="tiles">${tiles}<a class="tile" href="#/library"><b>Your library</b><span class="muted">Students' work, kept all year.</span></a></div>`);
}
function schoolFields(r, c) {
  const b = r.bill || {};
  return `<div class="grid2">${field('School', inp('school', r.school, 'required'))}${field('Conference', `<select name="conf">${opt('', 'Pick one', r.conf)}${c.conferences.map(x => opt(x, x, r.conf)).join('')}</select>`)}
    ${field('Adviser', inp('adviser', r.adviser, 'required'))}${field('Adviser email', inp('email', r.email, 'type="email" required'))}
    ${field('Adviser cell phone', inp('phone', r.phone, 'type="tel"'))}${field('School address', inp('address', r.address))}</div>
    <h3>Billing contact</h3><div class="grid3">${field('Name', inp('billName', b.name))}${field('Email', inp('billEmail', b.email, 'type="email"'))}${field('Phone', inp('billPhone', b.phone, 'type="tel"'))}</div>`;
}
const schoolData = d => ({ school: d.school, conf: d.conf, adviser: d.adviser, email: d.email, phone: d.phone, address: d.address, bill: { name: d.billName, email: d.billEmail, phone: d.billPhone } });
const nameHint = cat => cat.team === 0 ? 'Students on this entry' : cat.team > 1 ? `Student names (up to ${cat.team})` : 'Student name';
function divSelect(c, v, editable) { return c.divisions && c.divisions.length ? `<select class="div" aria-label="Division" ${editable ? '' : 'disabled'}>${c.divisions.map(d => opt(d, d, v)).join('')}</select>` : ''; }
function rosterEditor(c, roster, editable) {
  const one = cat => {
    const rows = roster.filter(r => r.cat === cat.id), full = cat.perSchool && rows.length >= cat.perSchool;
    return `<fieldset data-cat="${cat.id}" data-max="${cat.perSchool || 0}"><legend>${esc(cat.name)} <span class="muted">${esc(catFacts(cat, c).join(' · '))}</span></legend>
      ${cat.rules ? `<p class="muted small">${esc(cat.rules)}</p>` : ''}
      ${rows.map(r => `<div class="rrow" data-id="${r.id}">${r.num ? `<span class="num">${esc(r.num)}</span>` : ''}<input value="${esc(r.name)}" aria-label="${nameHint(cat)}" ${editable ? '' : 'disabled'}>${divSelect(c, r.div, editable)}${editable ? '<button type="button" class="link bad" data-act="rowDel">Remove</button>' : ''}</div>`).join('')}
      ${editable ? `<div class="rrow add"${full ? ' hidden' : ''}><input placeholder="${cat.team === 1 ? 'Add a student' : 'Add an entry: ' + nameHint(cat).toLowerCase()}" aria-label="Add to ${esc(cat.name)}" data-add>${divSelect(c, '', true)}<button type="button" class="link" data-act="rowAdd">Add</button></div>` : rows.length ? '' : '<p class="muted">None</p>'}</fieldset>`;
  };
  const areas = Object.keys(L.AREAS).filter(a => c.cats.some(x => x.area === a)), many = c.cats.length > 20;
  if (!many) return `<div class="roster">${c.cats.map(one).join('')}</div>`;
  return `<div class="roster">${areas.map(a => { const cats = c.cats.filter(x => x.area === a), n = roster.filter(r => cats.some(x => x.id === r.cat)).length;
    return `<details class="area"${n ? ' open' : ''}><summary>${esc(L.AREAS[a])} <span class="muted">${plural(cats.length, 'contest')}${n ? ' · ' + plural(n, 'entry', 'entries') : ''}</span></summary>${cats.map(one).join('')}</details>`; }).join('')}</div>`;
}
function rosterFrom(form) {
  const out = [];
  for (const fs of $$('fieldset[data-cat]', form)) {
    for (const r of $$('.rrow[data-id]', fs)) { const v = r.querySelector('input').value.trim(), dv = r.querySelector('select.div'); if (v) out.push({ id: r.dataset.id, cat: fs.dataset.cat, name: v, div: dv ? dv.value : '' }); }
    const add = fs.querySelector('[data-add]'), dv = add && add.parentNode.querySelector('select.div');
    if (add && add.value.trim()) for (const n of add.value.split(/\n|;/)) if (n.trim()) out.push({ id: rid(), cat: fs.dataset.cat, name: n.trim(), div: dv ? dv.value : '' });
  }
  return out;
}
ACT.rowDel = el => { const fs = el.closest('fieldset'); el.closest('.rrow').remove(); const add = fs && fs.querySelector('.rrow.add'); if (add) add.hidden = false; };
ACT.rowAdd = el => {
  const row = el.closest('.rrow'), fs = row.closest('fieldset'), v = row.querySelector('input').value.trim(); if (!v) return;
  const max = +fs.dataset.max, dv = row.querySelector('select.div');
  const d = document.createElement('div'); d.className = 'rrow'; d.dataset.id = rid();
  d.innerHTML = `<input value="${esc(v)}" aria-label="${esc(row.querySelector('input').getAttribute('aria-label'))}">${dv ? dv.outerHTML.replace(/ selected/g, '') : ''}<button type="button" class="link bad" data-act="rowDel">Remove</button>`;
  if (dv) d.querySelector('select').value = dv.value;
  row.before(d); row.querySelector('input').value = '';
  if (max && $$('.rrow[data-id]', fs).length >= max) row.hidden = true; else row.querySelector('input').focus();
};
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-add]')) { e.preventDefault(); ACT.rowAdd(e.target.closest('.rrow').querySelector('[data-act]')); } });
FORM.register = async (f, d) => { const A = S.data.adv; await Api.call('saveReg', { c: A.contest.id, reg: Object.assign(schoolData(d), { roster: rosterFrom(f) }) }); S.ui.reload = true; S.meChecked = false; toast('Registered. Here are your contestant numbers.'); go('c/' + A.contest.slug + '/school/students'); };
FORM.saveRoster = async f => { const A = S.data.adv; await Api.call('saveReg', { c: A.contest.id, reg: { roster: rosterFrom(f) } }); S.ui.reload = true; toast('Students saved.'); render(); };
FORM.saveSchool = async (f, d) => { const A = S.data.adv; await Api.call('saveReg', { c: A.contest.id, reg: schoolData(d) }); S.ui.reload = true; toast('Saved.'); render(); };

function payPanel(A) {
  const c = A.contest, reg = A.reg, pay = reg.pay || {};
  const st = { unpaid: 'Not paid yet', proof: 'Proof of payment received', paid: 'Paid' }[pay.status || 'unpaid'];
  return `${invoiceTable(reg.invoice)}
    <p><b>Status:</b> ${st}. ${c.payGate ? `Due ${esc(L.niceDate(c.dates.payDeadline))}. ${esc(c.pay.note || '')}` : ''}</p>
    ${c.pay.payTo ? `<p>Checks payable to <b>${esc(c.pay.payTo)}</b>${c.pay.memo ? `, memo "${esc(c.pay.memo)}"` : ''}.${c.pay.address ? `<br>Mail to: ${esc(c.pay.address).replace(/\n/g, '<br>')}` : ''}</p>` : ''}
    <div class="row"><button class="btn" data-act="printInvoice">Print invoice</button>
    <label class="btn file">${pay.proof ? 'Replace' : 'Upload'} proof of payment<input type="file" accept="application/pdf,image/*" data-chg="proofFile" hidden></label>
    ${pay.proof ? `<button class="link" data-act="openMine" data-path="${esc(pay.proof.path)}">${esc(pay.proof.name)}</button>` : ''}</div>
    <p class="muted">A PO, a check request or an email from your finance office all count as proof.</p>`;
}
CHG.proofFile = async el => { const f = el.files[0]; if (!f) return; const A = S.data.adv; toast('Uploading…'); await uploadFile(f, { c: A.contest.id, kind: 'proof' }); S.ui.reload = true; toast('Proof of payment received.'); render(); };
ACT.openMine = el => openFile(S.data.adv.contest.id, el.dataset.path);
ACT.printInvoice = () => {
  const A = S.data.adv, c = A.contest, r = A.reg, w = window.open('', '_blank');
  w.document.write(`<title>Invoice</title><style>body{font:14px system-ui;margin:40px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}</style>
    <h1>${esc(c.name)}: invoice</h1><p>${esc(r.school)}<br>${esc(r.address || '')}<br>Billing contact: ${esc((r.bill || {}).name || r.adviser)} ${esc((r.bill || {}).email || r.email)}</p>
    ${invoiceTable(r.invoice)}<p>${c.pay.payTo ? 'Checks payable to ' + esc(c.pay.payTo) + (c.pay.memo ? ', memo "' + esc(c.pay.memo) + '"' : '') + '. ' : ''}${esc(c.pay.address || '')}</p><p>Due ${esc(L.niceDate(c.dates.payDeadline))}.</p>`);
  w.document.close(); w.print();
};

/* ----- the contest window ----- */
function timedPanel(A) {
  const c = A.contest, reg = A.reg, timed = c.cats.filter(x => !['upload', 'inperson'].includes(x.kind)), mine = cat => reg.roster.filter(r => r.cat === cat.id);
  const st = r => { const w = A.work[r.id] || {}; return w.paper ? 'Paper scan uploaded' : w.submittedAt ? 'Turned in' : w.started ? 'Writing' : 'Not started'; };
  const open = A.sessions.filter(s => !s.closed);
  const timedHtml = timed.filter(cat => mine(cat).length).map(cat => {
    const ses = open.find(s => s.cat === cat.id);
    return `<div class="tcat" data-cat="${cat.id}"><h3>${esc(cat.name)} <span class="muted">${cat.minutes} minutes</span></h3>
      ${ses ? sessionPanel(ses, reg) : `<table class="grid small"><tbody>${mine(cat).map(r => `<tr><td><label class="check"><input type="checkbox" data-row="${r.id}" ${A.work[r.id] && (A.work[r.id].started || A.work[r.id].submittedAt) ? '' : 'checked'}> ${esc(r.num)} · ${esc(r.name)}</label></td><td>${st(r)}</td>
        <td><label class="link file">Upload paper entry<input type="file" accept="application/pdf,image/*" data-chg="scanFile" data-row="${r.id}" hidden></label></td></tr>`).join('')}</tbody></table>
        ${c.status === 'window' ? `<button class="btn primary" data-act="startSession" data-cat="${cat.id}">Start ${esc(cat.name)} for checked students</button>` : ''}`}</div>`;
  }).join('');
  return `${c.status === 'window' || c.status === 'over' ? `<div class="row"><button class="btn" data-act="printPrompts">Print all prompts</button>${promptFiles(A)}</div>` : `<p class="note">Prompts unlock and sessions can start when the contest window opens ${esc(L.niceDate(c.dates.windowStart))}.</p>`}
    ${timedHtml ? `<h3 class="sec">Timed contests on the site</h3><p class="muted">Check the students taking a contest now and press Start. Give them the join code. Their work saves every few seconds and turns itself in when time runs out. Writing on paper instead? Upload a scan of each entry.</p>${timedHtml}` : '<p class="muted">None of your students are in a timed contest. Add them under Students and numbers.</p>'}`;
}
function entriesPanel(A) {
  const c = A.contest, reg = A.reg, up = c.cats.filter(x => x.kind === 'upload'), live = c.cats.filter(x => x.kind === 'inperson'), mine = cat => reg.roster.filter(r => r.cat === cat.id), now = Api.now();
  const upHtml = up.filter(cat => mine(cat).length).map(cat => { const isOpen = L.catOpen(c, cat, now), dts = L.catDates(c, cat);
    return `<div class="ucat"><h3>${esc(cat.name)}</h3>${uploadRules(c, cat)}${isOpen ? '' : `<p class="note">Entries for this contest are taken ${esc(L.niceDate(dts.from))} to ${esc(L.niceDate(dts.to))}.</p>`}
    ${mine(cat).map(r => { const w = A.work[r.id] || {}, have = (w.uploads || []).length + (w.links || []).length, cap = cat.pieces > 1 ? cat.pieces * (cat.maxPer || 1) : cat.maxPer, room = !cap || have < cap;
      return `<div class="urow"><b>${esc(r.num)} · ${esc(r.name)}</b>${r.div ? ` <span class="muted">${esc(r.div)}</span>` : ''}${cat.pieces > 1 ? ` <span class="${have >= cat.pieces ? 'ok' : 'muted'}">${have} of ${cat.pieces} pieces</span>` : ''}
      ${(w.uploads || []).map(u => `<div class="upl"><button class="link" data-act="openMine" data-path="${esc(u.path)}">${cat.pieces > 1 ? 'Piece' : 'Entry'} ${u.k}: ${esc(u.name)}</button>${u.taken ? ` <span class="muted">taken ${esc(u.taken)}</span>` : ''}
        ${(u.checks || []).map(x => `<div class="flag">${esc(x)}</div>`).join('')}${isOpen ? `<button class="link bad" data-act="removeUpload" data-row="${r.id}" data-path="${esc(u.path)}">Remove</button>` : ''}</div>`).join('')}
      ${(w.links || []).map(l => `<div class="upl"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.title || l.url)}</a>${isOpen ? `<button class="link bad" data-act="removeLink" data-row="${r.id}" data-id="${esc(l.id)}">Remove</button>` : ''}</div>`).join('')}
      ${isOpen && room ? `<details class="uadd"${have ? '' : ' open'}><summary class="link">${have ? 'Add another piece' : 'Add a piece'}</summary>${cat.caption !== 'none' ? `<textarea rows="2" placeholder="${cat.caption === 'full' ? 'Caption: action, background and a direct quote' : 'Caption: the subject\'s name and context'}" data-cap="${r.id}" aria-label="Caption for ${esc(r.name)}"></textarea>` : ''}
        ${cat.accept !== 'file' ? `<div class="row tight"><input type="url" placeholder="https://… link to the ${cat.area === 'video' ? 'video' : cat.area === 'audio' ? 'episode' : cat.area === 'online' ? 'post or page' : 'entry'}" data-url="${r.id}" aria-label="Link for ${esc(r.name)}"><input placeholder="Title (optional)" data-title="${r.id}" aria-label="Title for ${esc(r.name)}"><button class="btn" data-act="addLink" data-row="${r.id}">Add link</button></div>` : ''}
        ${cat.accept !== 'link' ? `<label class="btn file">Upload ${cat.area === 'photo' ? 'photo' : 'file'}<input type="file" accept="${cat.area === 'photo' ? 'image/*' : 'application/pdf,image/*,.doc,.docx,.txt'}" data-chg="entryFile" data-row="${r.id}" data-cat="${cat.id}" hidden></label>` : ''}</details>` : ''}</div>`; }).join('')}</div>`; }).join('');
  const liveHtml = live.filter(cat => mine(cat).length).map(cat => `<li><b>${esc(cat.name)}</b>: ${mine(cat).map(r => esc(r.num + ' ' + r.name)).join(', ')}</li>`).join('');
  return `${up.length && c.status === 'window' ? `<p><a class="btn primary" href="#/c/${esc(c.slug)}/school/enter">Enter a student's work</a></p>` : ''}
    ${upHtml ? `<p class="muted">Everything sent in so far, by contest. Photos are checked against the contest rules as they come in.</p>${upHtml}` : '<p class="muted">Nothing sent in yet.</p>'}
    ${liveHtml ? `<h3 class="sec">In person</h3><p class="muted">These happen at the event. Nothing to send in; the contest manager enters results.</p><ul class="plain">${liveHtml}</ul>` : ''}`;
}
function uploadRules(c, cat) {
  const r = [];
  if (cat.capture && c.dates.photoStart) r.push(`taken ${L.niceDate(c.dates.photoStart)} to ${L.niceDate(c.dates.photoEnd)}`);
  if (cat.orient !== 'any') r.push(cat.orient + ' only'); if (cat.bw === 'no') r.push('no black and white');
  if (cat.caption === 'full') r.push('full caption with a quote'); if (cat.caption === 'name') r.push('caption with the subject\'s name');
  if (cat.accept !== 'link') r.push('files up to ' + cat.maxMB + ' MB'); if (cat.accept === 'link') r.push('send a link'); if (cat.pieces > 1) r.push(cat.pieces + ' pieces make one entry');
  if (cat.maxPer && !(cat.pieces > 1)) r.push(cat.maxPer + ' per student'); if (cat.rules) r.push(cat.rules);
  return `<p class="muted">Rules: ${esc(r.join(' · '))}</p>`;
}
function promptFiles(A) {
  const out = []; for (const [id, pr] of Object.entries(A.prompts || {})) for (const f of pr.files || []) out.push(`<button class="link" data-act="openMine" data-path="${esc(f.path)}">${esc((A.contest.cats.find(c => c.id === id) || {}).name || id)}: ${esc(f.name)}</button>`);
  return out.join(' ');
}
function sessionPanel(ses, reg) {
  const name = id => (reg.roster.find(r => r.id === id) || {}).name || '';
  return `<div class="session" data-ses="${ses.id}"><div class="code">Join code <b>${esc(ses.code)}</b><span class="muted">Students go to ${esc(location.host)}/go</span></div>
    <table class="grid small"><thead><tr><th>Student</th><th>Status</th><th>Time left</th><th>Extra minutes</th></tr></thead><tbody>
    ${ses.students.map(s => `<tr><td>${esc(name(s.row))}</td><td>${s.submitted ? 'Turned in' : s.savedAt ? 'Saved ' + esc(ago(s.savedAt, ses.now)) : s.joined ? 'Joined' : 'Not joined yet'}</td>
      <td data-ends="${s.endsAt}">${s.submitted ? '—' : fmtTime(s.endsAt - Api.now())}</td>
      <td><input type="number" min="0" max="240" class="num" value="${s.extra}" data-chg="extraTime" data-ses="${ses.id}" data-row="${s.row}" aria-label="Extra minutes for ${esc(name(s.row))}"></td></tr>`).join('')}</tbody></table>
    <button class="btn" data-act="endSession" data-ses="${ses.id}">End session and turn everything in</button></div>`;
}
ACT.startSession = async el => {
  const A = S.data.adv, box = el.closest('.tcat'), rows = $$('input[data-row]:checked', box).map(x => x.dataset.row);
  if (!rows.length) { toast('Check at least one student.'); return; }
  await Api.call('startSession', { c: A.contest.id, cat: el.dataset.cat, rows }); S.ui.reload = true; render();
};
CHG.extraTime = async el => { const A = S.data.adv; await Api.call('extraTime', { c: A.contest.id, id: el.dataset.ses, row: el.dataset.row, minutes: +el.value }); toast('Extra time saved.'); };
ACT.endSession = async el => { if (!(await ask('End this session? Everyone\'s work is turned in as it stands.', 'End session'))) return; const A = S.data.adv; await Api.call('endSession', { c: A.contest.id, id: el.dataset.ses }); S.ui.reload = true; render(); };
CHG.scanFile = async el => { const f = el.files[0]; if (!f) return; const A = S.data.adv; toast('Uploading ' + f.name + '…'); await uploadFile(f, { c: A.contest.id, kind: 'scan', target: el.dataset.row }); S.ui.reload = true; toast('Paper entry uploaded.'); render(); };
CHG.entryFile = async el => {
  const f = el.files[0]; if (!f) return; const A = S.data.adv, cap = $(`[data-cap="${el.dataset.row}"]`);
  const meta = Object.assign(await readPhoto(f), { caption: cap ? cap.value : '' });
  toast('Uploading ' + f.name + '…');
  const r = await uploadFile(f, { c: A.contest.id, kind: 'photo', target: el.dataset.row, meta });
  S.ui.reload = true; render();
  toast(r && r.name ? 'Uploaded.' : 'Uploaded.');
};
ACT.addLink = async el => {
  const A = S.data.adv, row = el.dataset.row, url = $(`[data-url="${row}"]`).value.trim(), title = $(`[data-title="${row}"]`).value.trim(), cap = $(`[data-cap="${row}"]`);
  if (!url) { toast('Paste the link first.'); return; }
  await Api.call('addLink', { c: A.contest.id, row, url, title, caption: cap ? cap.value : '' }); S.ui.reload = true; render(); toast('Link added.');
};
ACT.removeLink = async el => { if (!(await ask('Remove this link?', 'Remove'))) return; const A = S.data.adv; await Api.call('removeLink', { c: A.contest.id, row: el.dataset.row, id: el.dataset.id }); S.ui.reload = true; render(); };
ACT.removeUpload = async el => { if (!(await ask('Remove this entry?', 'Remove'))) return; const A = S.data.adv; await Api.call('removeUpload', { c: A.contest.id, row: el.dataset.row, path: el.dataset.path }); S.ui.reload = true; render(); };
ACT.printPrompts = async () => {
  const A = S.data.adv, pk = await Api.call('promptPacket', { c: A.contest.id }), w = window.open('', '_blank');
  w.document.write(`<title>Prompts</title><style>body{font:15px/1.5 Georgia,serif;margin:40px;max-width:760px}h1{page-break-before:always;font-family:system-ui}h1:first-of-type{page-break-before:auto}.line{border-bottom:1px solid #999;height:28px;margin:6px 0}</style>${promptPrintHtml(A.contest, pk)}`);
  w.document.close(); w.print();
};
function promptPrintHtml(c, pk) {
  return c.cats.filter(cat => pk[cat.id]).map(cat => {
    const p = pk[cat.id];
    if (cat.kind === 'headline') return `<h1>${esc(cat.name)}</h1>${(p.stories || []).map((s, i) => `<h2>Story ${i + 1}: ${esc(s.spec)}</h2>${mdLite(s.text)}${s.lines.map(l => `<p>${esc(l.label)} (${l.min}–${l.max})</p><div class="line"></div>`).join('')}`).join('')}`;
    if (cat.kind === 'copyedit') return `<h1>${esc(cat.name)}</h1><h2>Part 1</h2>${p.parts.p1.map((it, i) => `<p>${i + 1}. ${esc(it.before)} ${it.choices.map(ch => '□ ' + esc(ch)).join(' / ')} ${esc(it.after)}</p>`).join('')}<h2>Part 2</h2>${mdLite(p.parts.p2)}<h2>Part 3</h2>${mdLite(p.parts.p3)}`;
    return `<h1>${esc(cat.name)}</h1>${mdLite(p.text)}`;
  }).join('');
}
/* Keep the live session table fresh while it is on screen. */
setInterval(async () => {
  const box = $('.session'); if (!box || !S.data.adv || document.hidden) return;
  for (const td of $$('[data-ends]')) if (td.textContent !== '—') td.textContent = fmtTime(+td.dataset.ends - Api.now());
  if (Date.now() - (S.ui.sesPoll || 0) < 5000 || $('.session input:focus')) return; S.ui.sesPoll = Date.now();
  try {
    const A = S.data.adv = await Api.call('myContest', { c: S.data.advSlug }); if (route()[2] !== 'school' || $('.session input:focus')) return;
    const live = A.sessions.filter(s => !s.closed), boxes = $$('.session[data-ses]');
    if (live.length !== boxes.length || boxes.some(b => !live.find(s => s.id === b.dataset.ses))) { render(); return; }
    for (const b of boxes) b.outerHTML = sessionPanel(live.find(s => s.id === b.dataset.ses), A.reg);      // only the live tables change; typing elsewhere is kept
  } catch (e) { /* keep the old view */ }
}, 1000);

/* ----- results and the judges' comments, once the host releases them ----- */
function resultsPanel(A) {
  const rs = A.results || [];
  return `<p><a href="#/c/${esc(A.contest.slug)}/results">See every winner</a> · <button class="link" data-act="myCerts">Print your students' certificates</button></p><table class="grid"><thead><tr><th>Number</th><th>Student</th><th>Contest</th><th>Award</th></tr></thead><tbody>
    ${rs.map(r => `<tr><td>${esc(r.num)}</td><td>${esc(r.name)}</td><td>${esc(r.catName)}</td><td>${r.award ? `<b>${esc(r.award)}</b>` : r.final ? '—' : '<span class="muted">Not final yet</span>'}</td></tr>
      ${r.feedback.length ? `<tr class="sub"><td colspan="4">${r.feedback.map(f => `<div class="fb"><b>${esc(f.who)}${f.round > 1 ? ' (finals)' : ''}:</b> ${esc(f.comment || '')}${f.pins.length ? `<ol class="pins">${f.pins.map(p => `<li>${esc(p.t || '(pin)')}</li>`).join('')}</ol>` : ''}</div>`).join('')}</td></tr>` : ''}`).join('')}</tbody></table>`;
}

ACT.myCerts = () => {
  const A = S.data.adv, rs = A.results || [], part = A.cert && A.cert.participation;
  const list = rs.filter(r => r.award || part).map(r => ({ name: r.name, school: A.reg.school, award: r.award, cat: r.catName }));
  printCerts(list, A.cert, A.contest.name, A.hostName);
};
