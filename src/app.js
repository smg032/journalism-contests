/* ---------- App shell: routes, front page, contest page, sign-in ---------- */
const ACT = {}, CHG = {}, FORM = {};
function route() { const h = (location.hash || '#/').replace(/^#\/?/, ''); return h.split('/').filter(Boolean).map(decodeURIComponent); }
function go(path) { if (location.hash !== '#/' + path) location.hash = '#/' + path; else render(); }

const NAV = [['manage', 'Manage'], ['schools', 'School'], ['judging', 'Judging'], ['account', 'Account']];
function mast(sub) {
  const me = S.me, cur = route()[0], links = (me && me.admin ? [['site', 'Site']] : []).concat(NAV).map(([k, l]) => `<a href="#/${k}"${cur === k ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  return `<header class="mast"><div class="mi"><a class="brand" href="#/">${esc(S.site)}</a>
    <nav>${me ? `<span class="navwide">${links}<button class="link" data-act="signOut">Sign out</button></span>
      <details class="navmenu"><summary aria-label="Menu">Menu</summary><div class="mlinks">${links}<span class="who">${esc(me.email)}</span><button class="link" data-act="signOut">Sign out</button></div></details>` : `<a href="#/signin">Sign in</a>`}</nav>
    ${sub ? `<span class="crumb">${sub}</span>` : ''}</div></header>`;
}
const INP = {};
const page = (sub, body) => mast(sub) + `<main class="wrap">${body}</main>`;
const loading = sub => page(sub, '<p class="muted">Loading…</p>');

let renderTok = 0, loadT = 0;
/* A thin bar across the top whenever a page takes more than a moment, so a click never looks ignored. */
function loadingOn() { clearTimeout(loadT); loadT = setTimeout(() => document.body.classList.add('loading'), 120); }
function loadingOff() { clearTimeout(loadT); document.body.classList.remove('loading'); }
async function render() { loadingOn(); try { await render1(); } finally { loadingOff(); } }
async function render1() {
  const fh = Auth.fromHash();
  if (fh) { S.meChecked = false; if (fh.error) setTimeout(() => toast(fh.error + ' Ask for a new link.', 'bad', 8000), 50); else if (fh.type === 'signup') setTimeout(() => toast('Your email is confirmed. You are signed in.'), 50); }
  const r = route(), app = $('#app'), tok = ++renderTok;      // a newer render wins if two overlap
  if (r[0] === 'go' || r[0] === 'write') { app.innerHTML = studentView(r); afterStudent(); return; }
  const conf = await Auth.conf().catch(() => ({ ready: true }));
  if (tok !== renderTok) return;
  if (conf.ready === false) { app.innerHTML = setupView(); return; }
  if (conf.site) { S.site = conf.site; document.title = conf.site; }
  if (!S.meChecked) { S.meChecked = true; try { S.me = await Api.call('whoami'); } catch (e) { S.me = null; } }
  let html;
  try {
    if (!r.length) html = await homeView();
    else if (r[0] === 'signin') html = signinView(ROLES[r[1]] ? ROLES[r[1]].next : '', r[1]);
    else if (r[0] === 'site') html = S.me ? await siteView() : signinView('site', 'site');
    else if (r[0] === 'account') html = S.me ? await accountView() : signinView('account');
    else if (r[0] === 'manage') html = S.me ? manageView() : signinView('manage', 'manager');
    else if (r[0] === 'schools') html = S.me ? await schoolsView(r[1] || '', r[2] || '') : signinView('schools', 'school');
    else if (r[0] === 'judging') html = S.me ? await judgingView() : signinView('judging', 'judge');
    else if (r[0] === 'newpw') html = S.me ? newPasswordView() : signinView();
    else if (r[0] === 'new') html = S.me ? newContestView() : signinView('new');
    else if (r[0] === 'library') { go('schools/students'); return; }
    else if (r[0] === 'c' && r[2] === 'judge' && r[3]) html = S.me ? await judgeCatView(r[1], r[3]) : signinView('c/' + r[1] + '/judge/' + r[3], 'judge');
    else if (r[0] === 'c' && r[2] === 'judge') html = S.me ? await judgeHomeView(r[1]) : signinView('c/' + r[1] + '/judge', 'judge');
    else if (r[0] === 'c' && r[2] === 'results') html = await resultsView(r[1]);
    else if (r[0] === 'c' && r[2] === 'school') html = S.me ? await adviserView(r[1], r[3] || '', r[4] || '') : signinView('c/' + r.slice(1).join('/'), 'school');
    else if (r[0] === 'c') html = await contestView(r[1]);
    else if (r[0] === 'host') html = S.me ? await hostView(r[1]) : signinView('host/' + r[1], 'manager');
    else html = page('', '<p>That page was not found. <a href="#/">Go to the front page.</a></p>');
  } catch (e) { html = page('', `<div class="card warn"><p>${esc(e.message)}</p><p><a href="#/">Front page</a></p></div>`); }
  if (tok !== renderTok) return;
  app.innerHTML = html;
  afterRender();
}
function afterRender() { for (const f of afterRender.hooks) f(); afterRender.hooks = []; }
afterRender.hooks = [];
let renderQueued = 0; function rerender() { if (renderQueued) return; renderQueued = setTimeout(() => { renderQueued = 0; render(); }, 0); }

function setupView() {
  return page('', `<section class="card narrow"><h1>Almost ready</h1><p>The site is online, but it can't reach its database yet. One setting is missing: the Supabase secret key.</p>
    <ol><li>In Vercel, open the <b>journalism-contests</b> project, then <b>Settings › Environment Variables</b>.</li>
    <li>Add <code>SUPABASE_SERVICE_KEY</code> with the same value Meet Manager uses (from your password manager, or Supabase › Project Settings › API Keys). Mark it Sensitive, for Production and Preview.</li>
    <li>Redeploy: <b>Deployments</b>, the newest one, <b>⋯ › Redeploy</b>.</li></ol>
    <p class="muted">Then refresh this page.</p></section>`);
}
const ROLES = {
  manager: { next: 'manage', title: 'Contest manager sign-in', who: 'Contest managers', what: 'Set up contests, invite schools and judges, release entries to judges and post results.' },
  school: { next: 'schools', title: 'School sign-in', who: 'Schools', what: 'Keep students\' work in portfolios, enter contests, pay invoices and see results and judges\' comments.' },
  judge: { next: 'judging', title: 'Judge sign-in', who: 'Judges', what: 'Sign up to judge and judge the contests you\'re given, on any device.' },
  site: { next: 'site', title: 'Site manager sign-in', who: 'Site managers', what: 'Run the whole site: every contest, who can host, site managers and site settings.' }
};
const statusWord = s => ({ registration: 'Registration open', window: 'Contest window open', over: 'Finished', closed: 'Registration closed' }[s] || '');
const ccard = (c, href) => `<a class="ccard" href="${href || '#/c/' + esc(c.slug)}"><b>${esc(c.name)}</b><span>${esc(c.host || '')}</span><span class="muted">Contest window ${esc(L.niceDate(c.dates.windowStart))} to ${esc(L.niceDate(c.dates.windowEnd))}</span><span class="tag ${c.status}">${statusWord(c.status)}</span></a>`;
async function homeView() {
  const list = await Api.call('contests'), me = S.me, groups = Object.entries(T.ORGS).filter(([k]) => k !== 'meet').map(([, n]) => n);
  const n = k => me ? (me[k] || []).length : 0;
  const door = (role, href, btn, count) => `<a class="door" href="${href}"><b>${ROLES[role].who}</b><span>${ROLES[role].what}</span>${count ? `<span class="muted">${count}</span>` : ''}<span class="btn${role === 'manager' ? ' primary' : ''}">${btn}</span></a>`;
  const doors = me
    ? (me.admin ? door('site', '#/site', 'Site manager', 'Every contest on the site') : '') + door('manager', '#/manage', 'Manage contests', n('hosting') ? plural(n('hosting'), 'contest') + ' you manage' : '') + door('school', '#/schools', 'School', n('entered') ? 'Entered in ' + plural(n('entered'), 'contest') : 'Student Work, Your Work, Contest Entries') + door('judge', '#/judging', 'Judging', n('judging') ? 'Judging ' + plural(n('judging'), 'contest') : '')
    : door('manager', '#/signin/manager', 'Manager sign-in') + door('school', '#/signin/school', 'School sign-in') + door('judge', '#/signin/judge', 'Judge sign-in');
  const notice = (await Auth.conf().catch(() => ({}))).notice;
  return page('', `${notice ? `<div class="status registration notice">${esc(notice)}</div>` : ''}<section class="hero"><h1>Journalism contests, start to finish</h1><p>Register, enter, judge and post results in one place.${me ? ` Signed in as ${esc(me.email)}.` : ''}</p>
      <p><a class="btn primary big" href="${me ? '#/new' : '#/signin/manager'}">Host a Contest</a> <span class="muted small">Ready-made formats for ${esc(groups.slice(0, -1).join(', '))} and ${esc(groups[groups.length - 1])}, plus virtual meets.</span></p></section>
    <div class="doors">${doors}<a class="door" href="#/go"><b>Students</b><span>Taking a timed contest? Type the join code your adviser gives you.</span><span class="btn">Enter a join code</span></a></div>
    <section><h2>Open contests</h2>${list.length ? `<div class="cgrid">${list.map(c => ccard(c)).join('')}</div>` : '<p class="muted">No contests are listed yet.</p>'}</section>
    ${me && me.admin ? '' : `<footer class="sitefoot"><a href="#/signin/site">Site manager sign-in</a></footer>`}`);
}
/* Your account: the school details that fill in any contest's form. */
async function accountView() {
  const r = await Api.call('profileLoad', {}), p = r.profile || {};
  return page('Account', `<section class="card"><h1>Your account</h1><p>${esc(r.name || '')} <span class="muted">${esc(r.email)}</span></p>
    <p class="muted">One account can manage contests, enter a school and judge. <button class="link" data-act="signOut">Sign out</button></p></section>
    <form class="card" data-form="accountSave"><h2>Your school</h2><p class="muted">Saved here, it fills in any contest's school form with one click.</p>
    ${schoolFields(p.school ? p : { adviser: r.name, email: r.email }, null)}<button class="btn primary">Save to my account</button>${p.at ? ` <span class="muted small">Last saved ${esc(new Date(p.at).toLocaleDateString())}</span>` : ''}</form>`);
}
FORM.accountSave = async (f, d) => { const pr = await Api.call('profileSave', { profile: schoolData(d) }); if (LIB.data) LIB.data.profile = pr; toast('Saved to your account.'); render(); };
/* Contest managers: every contest you run, and a way to start one. */
function manageView() {
  const me = S.me, list = me.hosting || [];
  return page('Manage contests', `<section class="card"><h1>Contests you manage</h1>
    ${list.length ? `<ul class="biglist">${list.map(c => `<li><a href="#/host/${esc(c.slug)}"><b>${esc(c.name)}</b>${c.test ? ' <span class="tag">Test meet</span>' : c.draft ? ' <span class="tag draft">Draft</span>' : ' <span class="tag window">Live</span>'}<span class="go">Open</span></a></li>`).join('')}</ul>` : '<p class="muted">You aren\'t managing a contest yet.</p>'}
    ${me.canHost === false ? '<p class="note">Starting contests here is limited to approved contest managers. Ask a site manager to add your email. You can still manage any contest whose manager adds you as a co-host.</p>' : '<p><a class="btn primary" href="#/new">Host a Contest</a> <a class="btn" href="#/new">Try a test meet</a></p><p class="muted small">New contests start as drafts. Nobody else sees one until you or a site manager publishes it.</p>'}
    ${me.admin ? '<p class="muted small">You\'re a site manager, so every contest on the site is listed. <a href="#/site">Open the site manager page</a>.</p>' : '<p class="muted small">A co-host? Ask the contest\'s manager to add your email under Setup › Co-hosts.</p>'}</section>`);
}
async function contestView(slug) {
  const c = S.data.pub = await Api.call('contest', { c: slug });
  const d = c.dates, byArea = a => c.cats.filter(x => x.area === a);
  const list = cats => `<ul class="clist">${cats.map(x => `<li><b>${esc(x.name)}</b> <span class="muted">${catFacts(x, c).join(' · ')}</span></li>`).join('')}</ul>`;
  const btn = L.regOpen(c, Api.now()) ? `<a class="btn primary" href="#/c/${esc(slug)}/school">Register your school</a>` : `<a class="btn" href="#/c/${esc(slug)}/school">Your school's page</a>`;
  return page(esc(c.name), `${c.draft ? `<div class="status closed draftbar"><b>Draft preview.</b> Only this contest's managers and site managers can see this page. <a href="#/host/${esc(slug)}">Publish it from the manager page</a>.</div>` : ''}<section class="hero"><h1>${esc(c.name)}</h1>${c.host ? `<p class="muted">Hosted by ${esc(c.host)}</p>` : ''}${c.intro ? mdLite(c.intro) : ''}<p>${c.released ? `<a class="btn primary" href="#/c/${esc(slug)}/results">See the results</a> ` : ''}${btn} <a class="btn" href="#/c/${esc(slug)}/judge">Judge this contest</a></p></section>
    <section class="card"><h2>Dates</h2><table class="kv">
      <tr><th>Registration deadline</th><td>${esc(L.niceDate(d.regDeadline))}</td></tr>
      <tr><th>Contest window</th><td>${esc(L.niceDate(d.windowStart))} to ${esc(L.niceDate(d.windowEnd))}</td></tr>
      ${d.photoStart ? `<tr><th>Photos must be taken</th><td>${esc(L.niceDate(d.photoStart))} to ${esc(L.niceDate(d.photoEnd))}</td></tr>` : ''}
      <tr><th>Payment or proof of payment</th><td>${esc(L.niceDate(d.payDeadline))}</td></tr></table>
      ${c.payGate ? `<p class="note">${esc(c.pay.note || 'Entries are judged once payment or proof of payment is in.')}</p>` : ''}</section>
    ${c.schoolFee ? `<section class="card"><p>School entry fee: <b>${L.money(c.schoolFee)}</b></p></section>` : ''}
    ${c.awards && c.awards.levels && c.awards.levels.length ? `<section class="card"><h2>Awards</h2><p>${esc(c.awards.levels.join(', '))}${c.awards.points && c.awards.points.length ? ` (points: ${esc(c.awards.points.join(', '))})` : ''}${c.awards.sweeps ? `. Points count toward the ${esc(c.awards.sweeps)}.` : '.'}</p>${c.awards.rounds ? `<p class="muted">${esc(c.awards.rounds)}</p>` : ''}</section>` : ''}
    ${Object.keys(L.AREAS).filter(a => byArea(a).length).map(a => `<section class="card"><h2>${L.AREAS[a]} <span class="muted">${byArea(a).length}</span></h2>${list(byArea(a))}</section>`).join('')}`);
}
/* Short facts about one contest, for schools: how it's entered, limits, fee. */
function catFacts(x, c) {
  const f = [];
  if (x.kind === 'inperson') f.push('in person');
  else if (x.kind !== 'upload') f.push(x.minutes + ' minutes' + (x.onsite ? ', on site' : ' on the site'));
  else { f.push((x.onsite ? 'made on site, ' : '') + (x.pieces > 1 ? `set of ${x.pieces}` : 'one') + ' ' + (x.accept === 'link' ? (x.pieces > 1 ? 'links' : 'link') : x.area === 'photo' ? (x.pieces > 1 ? 'photos' : 'photo') : x.accept === 'both' ? (x.pieces > 1 ? 'files or links' : 'file or link') : (x.pieces > 1 ? 'files' : 'file'))); if (x.prompt) f.push('prompt'); }
  if (x.team === 0) f.push('any number of students'); else if (x.team > 1) f.push('teams of up to ' + x.team);
  if (x.perSchool) f.push(x.perSchool + ' per school'); if (x.maxPer && x.kind === 'upload' && !(x.pieces > 1)) f.push(x.maxPer + ' per student');
  if (x.opens || x.closes) { const r = L.catDates(c, x); f.push('entries ' + L.niceDate(r.from) + ' to ' + L.niceDate(r.to)); }
  f.push(x.fee ? L.money(x.fee) + (L.billsPerItem(x) ? ' each' : ' per entry') : 'no fee');
  return f;
}

function signinView(next, role) {
  const mode = S.ui.signMode || 'in', R0 = ROLES[role];
  const pick = R0 ? '' : `<div class="rolepick">${Object.entries(ROLES).map(([k, x]) => `<a class="btn" href="#/signin/${k}">${x.who}</a>`).join('')}</div>`;
  return page('Sign in', `<section class="card narrow"><h1>${mode === 'up' ? 'Create an account' + (R0 ? ': ' + R0.who.toLowerCase() : '') : R0 ? R0.title : 'Sign in'}</h1>
    <p class="muted">${R0 ? esc(R0.what) + ' ' : ''}One account can be a contest manager, a school and a judge, all at once. Meet Manager accounts work here too. Students don't need accounts.</p>${mode === 'in' && !R0 ? '<p class="small muted">Signing in as a contest manager, a school or a judge? Pick one to land in the right place:</p>' + pick : ''}
    <form data-form="${mode === 'up' ? 'signUp' : 'signIn'}" data-next="${esc(next || '')}">
      ${mode === 'up' ? field('Your name', inp('name', '', 'required autocomplete="name"')) : ''}
      ${field('Email', inp('email', '', 'type="email" required autocomplete="email"'))}
      ${field('Password', inp('pw', '', `type="password" required minlength="8" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}"`))}
      <div class="row"><button class="btn primary">${mode === 'up' ? 'Create account' : 'Sign in'}</button>
      <button type="button" class="link" data-act="signMode">${mode === 'up' ? 'I have an account' : 'Create an account'}</button>
      ${mode === 'in' ? '<button type="button" class="link" data-act="forgot">Forgot password</button>' : ''}</div></form></section>`);
}
FORM.signIn = async (f, d) => { await Auth.signIn(d.email.trim(), d.pw); S.meChecked = false; go(f.dataset.next || ''); };
FORM.signUp = async (f, d) => { const ok = await Auth.signUp(d.email.trim(), d.pw, { name: d.name }); if (!ok) { toast('Check your email to confirm your account, then sign in.', '', 8000); S.ui.signMode = 'in'; render(); return; } S.meChecked = false; go(f.dataset.next || ''); };
ACT.signMode = () => { S.ui.signMode = S.ui.signMode === 'up' ? 'in' : 'up'; render(); };
ACT.forgot = async () => { const e = $('input[name=email]'); if (!e.value) { toast('Type your email first.'); return; } try { await Auth.recover(e.value.trim()); toast('If that email has an account, a reset link is on its way. Check spam too.', '', 8000); } catch (x) { toast(x.message, 'bad', 6000); } };
function newPasswordView() {
  return page('Account', `<section class="card narrow"><h1>Choose a new password</h1>
    <p class="muted">This also changes your Meet Manager password, since the two sites share accounts.</p>
    <form data-form="newPw">${field('New password', inp('pw', '', 'type="password" required minlength="8" autocomplete="new-password"'))}
    <div class="row"><button class="btn primary">Save password</button></div></form></section>`);
}
FORM.newPw = async (f, d) => { await Auth.setPassword(d.pw); toast('Password saved.'); go(''); };
ACT.signOut = () => { Auth.signOut(); S.meChecked = true; go(''); };
ACT.askYes = () => { closeModal(); if (S._ask) S._ask(true); S._ask = null; };
ACT.askNo = () => { closeModal(); if (S._ask) S._ask(false); S._ask = null; };

const TPL = (() => { let x; return () => (x = x || T.templateList()); })();
function newContestView() {
  const list = TPL(), pick = list.find(t => t.key === S.ui.tpl) || list[0], org = S.ui.tplOrg || pick.org;
  const orgs = Object.keys(T.ORGS).filter(o => list.some(t => t.org === o));
  const year = new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0);
  const suggested = T.makeTemplate(pick.key, year).name;
  return page('New contest', `<section class="card"><h1>Host a contest</h1>
    <p class="muted">Pick the contest you run. Its categories, entry rules and award levels fill in from the group's current rules, and you can change anything after. It starts as a <b>draft</b>: nobody else sees it until you publish.</p>
    <div class="orgtabs" role="tablist">${orgs.map(o => `<button type="button" class="tab${o === org ? ' on' : ''}" data-act="tplOrg" data-k="${o}" role="tab" aria-selected="${o === org}">${esc(T.ORGS[o])}</button>`).join('')}</div>
    <div class="tpls">${list.filter(t => t.org === org).map(t => `<button type="button" class="tpl${t.key === pick.key ? ' on' : ''}" data-act="tplPick" data-k="${t.key}" aria-pressed="${t.key === pick.key}">
      <b>${esc(t.name)}</b><span>${esc(t.blurb)}</span><span class="muted">${t.count ? plural(t.count, 'contest') : 'Empty'}</span></button>`).join('')}</div>
    <form data-form="newContest" class="newc"><input type="hidden" name="template" value="${esc(pick.key)}">
      <div class="grid2">${field('Contest name', inp('name', S.ui.tplName && S.ui.tplNameFor === pick.key ? S.ui.tplName : suggested, 'required data-inp="tplName"'))}
      ${field('Hosted by', inp('hostName', '', 'placeholder="School or organization"'))}</div>
      <button class="btn primary">Create ${esc(pick.name)}</button></form>
    <div class="testmeet"><h2>Try it first</h2><p class="muted">A test meet is a private copy of ${esc(pick.name)} filled with made-up schools, students, writing, photos, PDFs, video links and judges who have already judged. Your own test school lets you enter work, and you're a judge too. Schools never see test meets.</p>
      <button class="btn" data-act="seedTest" data-k="${esc(pick.key)}">Create a test meet</button></div></section>`);
}
ACT.tplOrg = el => { S.ui.tplOrg = el.dataset.k; const first = TPL().find(t => t.org === el.dataset.k); if (first) S.ui.tpl = first.key; render(); };
ACT.tplPick = el => { S.ui.tpl = el.dataset.k; render(); };
INP.tplName = el => { S.ui.tplName = el.value; S.ui.tplNameFor = S.ui.tpl || TPL()[0].key; };
ACT.seedTest = async el => { el.disabled = true; toast('Building your test meet. This takes a few seconds…', 'wait', 15000); try { const r = await Api.call('seedTestMeet', { template: el.dataset.k }); S.meChecked = false; toast(`Test meet ready: ${r.schools} schools, ${r.entries} entries.`); go('host/' + r.slug); } finally { el.disabled = false; } };
FORM.newContest = async (f, d) => { const r = await Api.call('createContest', d); S.meChecked = false; S.ui.tplName = ''; toast('Draft created. Set the dates and fees, then Publish when it\'s ready.', '', 7000); go('host/' + r.slug); };

/* ----- event wiring ----- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return; e.preventDefault();
  const t = setTimeout(() => { if (document.contains(el)) el.classList.add('busy'); }, 120);      // a slow action shows on the button it came from
  try { await fn(el, e); } catch (err) { toast(err.message, 'bad', 7000); } finally { clearTimeout(t); el.classList.remove('busy'); }
});
document.addEventListener('change', async e => {
  const el = e.target.closest('[data-chg]'); if (!el) return; const fn = CHG[el.dataset.chg]; if (!fn) return;
  try { await fn(el, e); } catch (err) { toast(err.message, 'bad', 7000); }
});
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el, e); });

document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  const fn = FORM[f.dataset.form]; if (!fn) return;
  const b = f.querySelector('button.primary, button:not([type])'); if (b) { b.disabled = true; b.classList.add('busy'); }
  try { await fn(f, formData(f)); } catch (err) { toast(err.message, 'bad', 7000); }
  finally { if (b && document.contains(b)) { b.disabled = false; b.classList.remove('busy'); } }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) ACT.askNo(); });
window.addEventListener('hashchange', () => { S.ui.page = null; S.data.jc = null; S.ui.reload = true; if (['', 'manage', 'schools', 'judging', 'site'].includes(route()[0] || '') && !route()[1]) S.meChecked = false; render(); });

/* ----- public results with a gallery of winning photos and designs ----- */
async function resultsView(slug) {
  const R = await Api.call('results', { c: slug });
  if (!R.released) return page(`<a href="#/c/${esc(slug)}">${esc(R.name)}</a>`, '<section class="card"><h1>Results</h1><p>Results aren\'t posted yet. Check back after judging.</p></section>');
  const cat = c => `<section class="card"><h2>${esc(c.name)}</h2>
    ${c.winners.some(w => w.pic) ? `<div class="gallery">${c.winners.filter(w => w.pic).map(w => `<figure><img src="${esc(w.pic)}" alt="${esc(c.name + ', ' + w.award + ': ' + w.name)}" loading="lazy"><figcaption><b>${esc(w.award)}</b> ${esc(w.name)}<br><span class="muted">${esc(w.school)}</span></figcaption></figure>`).join('')}</div>` : ''}
    <table class="grid small"><tbody>${c.winners.map(w => `<tr><td><b>${esc(w.award)}</b></td><td>${esc(w.name)}${w.div ? ` <span class="muted">${esc(w.div)}</span>` : ''}</td><td>${esc(w.school)}</td></tr>`).join('') || '<tr><td class="muted">No awards.</td></tr>'}</tbody></table></section>`;
  return page(`<a href="#/c/${esc(slug)}">${esc(R.name)}</a> · Results`, `<section class="hero"><h1>${esc(R.name)}: results</h1></section>
    ${R.sweeps.length ? `<section class="card"><h2>${esc(R.sweepsName || 'Sweepstakes')}</h2><ol>${R.sweeps.slice(0, 10).map(s => `<li><b>${esc(s.school)}</b> <span class="muted">${s.pts} points</span></li>`).join('')}</ol></section>` : ''}
    ${R.cats.map(cat).join('') || '<p class="card">No contests have results yet.</p>'}`);
}
