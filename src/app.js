/* ---------- App shell: routes, front page, contest page, sign-in ---------- */
const ACT = {}, CHG = {}, FORM = {};
function route() { const h = (location.hash || '#/').replace(/^#\/?/, ''); return h.split('/').filter(Boolean).map(decodeURIComponent); }
function go(path) { if (location.hash !== '#/' + path) location.hash = '#/' + path; else render(); }

function mast(sub) {
  const me = S.me;
  return `<header class="mast"><div class="mi"><a class="brand" href="#/">${esc(S.site)}</a>${sub ? `<span class="crumb">${sub}</span>` : ''}
    <nav>${me ? `<span class="who">${esc(me.email)}</span><button class="link" data-act="signOut">Sign out</button>` : `<a href="#/signin">Sign in</a>`}</nav></div></header>`;
}
const page = (sub, body) => mast(sub) + `<main class="wrap">${body}</main>`;
const loading = sub => page(sub, '<p class="muted">Loading…</p>');

async function render() {
  const fh = Auth.fromHash();
  if (fh) { S.meChecked = false; if (fh.error) setTimeout(() => toast(fh.error + ' Ask for a new link.', 'bad', 8000), 50); else if (fh.type === 'signup') setTimeout(() => toast('Your email is confirmed. You are signed in.'), 50); }
  const r = route(), app = $('#app');
  if (r[0] === 'go' || r[0] === 'write') { app.innerHTML = studentView(r); afterStudent(); return; }
  const conf = await Auth.conf().catch(() => ({ ready: true }));
  if (conf.ready === false) { app.innerHTML = setupView(); return; }
  if (!S.meChecked) { S.meChecked = true; try { S.me = await Api.call('whoami'); } catch (e) { S.me = null; } }
  let html;
  try {
    if (!r.length) html = await homeView();
    else if (r[0] === 'signin') html = signinView();
    else if (r[0] === 'newpw') html = S.me ? newPasswordView() : signinView();
    else if (r[0] === 'new') html = S.me ? newContestView() : signinView('new');
    else if (r[0] === 'c' && r[2] === 'school') html = S.me ? await adviserView(r[1]) : signinView('c/' + r[1] + '/school');
    else if (r[0] === 'c') html = await contestView(r[1]);
    else if (r[0] === 'host') html = S.me ? await hostView(r[1]) : signinView('host/' + r[1]);
    else html = page('', '<p>That page was not found. <a href="#/">Go to the front page.</a></p>');
  } catch (e) { html = page('', `<div class="card warn"><p>${esc(e.message)}</p><p><a href="#/">Front page</a></p></div>`); }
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
async function homeView() {
  const list = await Api.call('contests'), me = S.me;
  const card = c => `<a class="ccard" href="#/c/${esc(c.slug)}"><b>${esc(c.name)}</b><span>${esc(c.host || '')}</span><span class="muted">Contest window ${esc(L.niceDate(c.dates.windowStart))} to ${esc(L.niceDate(c.dates.windowEnd))}</span><span class="tag ${c.status}">${{ registration: 'Registration open', window: 'Contest window open', over: 'Finished', closed: 'Registration closed' }[c.status]}</span></a>`;
  const mine = me ? `<section class="card"><h2>Your contests</h2>
      ${me.hosting.length ? `<h3>Hosting</h3><ul class="plain">${me.hosting.map(c => `<li><a href="#/host/${esc(c.slug)}">${esc(c.name)}</a></li>`).join('')}</ul>` : ''}
      ${me.entered.length ? `<h3>Your school is entered in</h3><ul class="plain">${me.entered.map(c => `<li><a href="#/c/${esc(c.slug)}/school">${esc(c.name)}</a></li>`).join('')}</ul>` : ''}
      <p><a class="btn" href="#/new">Host a new contest</a></p></section>` : '';
  return page('', `<section class="hero"><h1>Journalism contests, start to finish</h1><p>Register, write, upload, judge and post results in one place. Students taking a timed contest: <a href="#/go">enter your join code</a>.</p></section>
    ${mine}
    <section><h2>Open contests</h2>${list.length ? `<div class="cgrid">${list.map(card).join('')}</div>` : '<p class="muted">No contests are listed yet.</p>'}</section>
    ${me ? '' : '<p class="muted">Hosting a contest? <a href="#/signin">Sign in</a> to start one. Meet Manager accounts work here too.</p>'}`);
}

async function contestView(slug) {
  const c = S.data.pub = await Api.call('contest', { c: slug });
  const d = c.dates, byArea = a => c.cats.filter(x => x.area === a);
  const list = cats => `<ul class="clist">${cats.map(x => `<li><b>${esc(x.name)}</b> <span class="muted">${x.kind === 'upload' ? (x.prompt ? 'prompt, upload' : 'upload') : x.minutes + ' minutes on the site'} · ${L.money(x.fee)} per entry</span></li>`).join('')}</ul>`;
  const btn = c.status === 'registration' ? `<a class="btn primary" href="#/c/${esc(slug)}/school">Register your school</a>` : `<a class="btn" href="#/c/${esc(slug)}/school">Your school's page</a>`;
  return page(esc(c.name), `<section class="hero"><h1>${esc(c.name)}</h1>${c.host ? `<p class="muted">Hosted by ${esc(c.host)}</p>` : ''}${c.intro ? mdLite(c.intro) : ''}<p>${btn}</p></section>
    <section class="card"><h2>Dates</h2><table class="kv">
      <tr><th>Registration deadline</th><td>${esc(L.niceDate(d.regDeadline))}</td></tr>
      <tr><th>Contest window</th><td>${esc(L.niceDate(d.windowStart))} to ${esc(L.niceDate(d.windowEnd))}</td></tr>
      ${d.photoStart ? `<tr><th>Photos must be taken</th><td>${esc(L.niceDate(d.photoStart))} to ${esc(L.niceDate(d.photoEnd))}</td></tr>` : ''}
      <tr><th>Payment or proof of payment</th><td>${esc(L.niceDate(d.payDeadline))}</td></tr></table>
      ${c.payGate ? `<p class="note">${esc(c.pay.note || 'Entries are judged once payment or proof of payment is in.')}</p>` : ''}</section>
    ${['writing', 'design', 'photo'].filter(a => byArea(a).length).map(a => `<section class="card"><h2>${L.AREAS[a]}</h2>${list(byArea(a))}</section>`).join('')}`);
}

function signinView(next) {
  const mode = S.ui.signMode || 'in';
  return page('Sign in', `<section class="card narrow"><h1>${mode === 'up' ? 'Create an account' : 'Sign in'}</h1>
    <p class="muted">Advisers, hosts and judges sign in. Students don't need accounts; they join timed contests with a code. Meet Manager accounts work here too.</p>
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

function newContestView() {
  return page('New contest', `<section class="card narrow"><h1>Host a contest</h1>
    <form data-form="newContest">
      ${field('Contest name', inp('name', 'Virtual Journalism Meet ' + (new Date().getFullYear() + 1), 'required'))}
      ${field('Hosted by', inp('hostName', '', 'placeholder="School or organization"'))}
      ${field('Start from', `<select name="template">${opt('virtual', 'Virtual journalism meet (UIL writing, design and photo contests)', 'virtual')}${opt('blank', 'Blank contest', '')}</select>`, 'Everything can be changed after.')}
      <button class="btn primary">Create contest</button></form></section>`);
}
FORM.newContest = async (f, d) => { const r = await Api.call('createContest', d); S.meChecked = false; toast('Contest created. Check the dates and fees first.'); go('host/' + r.slug); };

/* ----- event wiring ----- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return; e.preventDefault();
  try { await fn(el, e); } catch (err) { toast(err.message, 'bad', 7000); }
});
document.addEventListener('change', async e => {
  const el = e.target.closest('[data-chg]'); if (!el) return; const fn = CHG[el.dataset.chg]; if (!fn) return;
  try { await fn(el, e); } catch (err) { toast(err.message, 'bad', 7000); }
});
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el, e); });
const INP = {};
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  const fn = FORM[f.dataset.form]; if (!fn) return;
  const b = f.querySelector('button.primary, button:not([type])'); if (b) b.disabled = true;
  try { await fn(f, formData(f)); } catch (err) { toast(err.message, 'bad', 7000); }
  finally { if (b && document.contains(b)) b.disabled = false; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) ACT.askNo(); });
window.addEventListener('hashchange', () => { S.ui.page = null; render(); });
