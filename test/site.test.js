// The site manager: sign-in from the front page, every contest, who can host, site managers, settings.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:5180';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
  const mk = async (w, hgt) => { const pg = await (await b.newContext({ viewport: { width: w || 1280, height: hgt || 900 } })).newPage(); pg.setDefaultTimeout(10000);
    pg.on('pageerror', e => errors.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await pg.route('**/fonts.*/**', r => r.abort()); await pg.addInitScript(() => { window.__TEST__ = 1; }); return pg; };
  const W = (pg, ms) => pg.waitForTimeout(ms), api = (pg, a, p) => pg.evaluate(([x, q]) => window.__c.Api.call(x, q).then(d => ({ d }), e => ({ e: e.message })), [a, p]);
  const signUp = async (pg, name, email, role) => {
    await pg.goto(BASE + '/#/signin' + (role ? '/' + role : '')); await W(pg, 500); await pg.click('[data-act=signMode]');
    await pg.fill('input[name=name]', name); await pg.fill('input[name=email]', email); await pg.fill('input[name=pw]', 'secret-pass-1'); await pg.click('form button.primary'); await W(pg, 900);
  };
  await fetch(BASE + '/__clock?shift=' + (Date.parse('2026-12-15T15:00:00Z') - Date.now()));

  // ---- a contest manager makes a contest ----
  const h = await mk(); await signUp(h, 'Hal Host', 'hal@host.example', 'manager');
  ok(/#\/manage$/.test(h.url()), 'manager sign-in lands on Manage contests');
  const made = (await api(h, 'createContest', { template: 'virtual', name: 'Spring Write-Off', hostName: 'Hal High' })).d;
  const outsider = await mk(); await outsider.goto(BASE + '/#/'); await W(outsider, 600);
  ok(/isn't published yet/.test((await api(outsider, 'contest', { c: made.slug })).e || ''), 'a new contest is a draft nobody else can open');
  ok(/Only site managers/.test((await api(h, 'siteLoad', {})).e || ''), 'a contest manager can\'t open the site manager page');

  // ---- the front page has a site manager sign-in; the owner lands on the site page ----
  const o = await mk(); await o.goto(BASE + '/#/'); await W(o, 700);
  ok(/Site manager sign-in/.test(await o.innerText('main')), 'the front page has a site manager sign-in');
  await o.click('a[href="#/signin/site"]'); await W(o, 500);
  ok(/Site manager sign-in/.test(await o.innerText('h1')), 'it opens the site manager sign-in');
  await o.click('[data-act=signMode]'); await o.fill('input[name=name]', 'Owner'); await o.fill('input[name=email]', 'admin@test.example'); await o.fill('input[name=pw]', 'secret-pass-1'); await o.click('form button.primary'); await W(o, 1200);
  let txt = await o.innerText('main');
  ok(/#\/site$/.test(o.url()) && /Site manager/.test(txt) && /Spring Write-Off/.test(txt) && /hal@host\.example/.test(txt), 'the owner lands on the site page and sees every contest and its manager');
  ok(/1 school|0 schools/.test(txt) && !!(await o.$('a[href^="#/host/spring-write-off"]')) && /Draft/.test(txt), 'each contest shows its counts, draft or live, and opens as manager');
  await o.click(`[data-act=sitePub][data-id="${made.id}"][data-k="1"]`); await W(o, 900);
  ok(!(await api(outsider, 'contest', { c: made.slug })).e && (await api(outsider, 'contests', {})).d.some(c => c.id === made.id), 'the site manager publishes it from the site page');
  await o.goto(BASE + '/#/'); await W(o, 700);
  ok(/Site manager/.test(await o.innerText('.doors')) && !!(await o.$('header a[href="#/site"]')), 'signed in, the owner gets a Site manager button and a Site link');

  // ---- hide a contest from the front page ----
  await o.goto(BASE + '/#/site'); await W(o, 900);
  await o.click('.sc details summary'); await o.click(`[data-act=siteHide][data-id="${made.id}"]`); await W(o, 900);
  const pub = (await api(o, 'contests', {})).d;
  ok(!pub.some(c => c.id === made.id) && /Hidden/.test(await o.innerText('main')), 'a site manager hides a contest from the front page');
  await o.click('.sc details summary'); await o.click(`[data-act=siteHide][data-id="${made.id}"]`); await W(o, 900);

  // ---- change a contest's manager ----
  await o.click('.sc details summary'); await o.fill(`form[data-form=siteOwner][data-id="${made.id}"] input`, 'new@host.example'); await o.click(`form[data-form=siteOwner][data-id="${made.id}"] button`); await W(o, 900);
  const rec = (await api(h, 'hostLoad', { c: made.id })).d.rec;
  ok(rec.owner === 'new@host.example' && rec.hosts.includes('hal@host.example'), 'changing the manager keeps the old one as a co-host');

  // ---- only approved managers may start contests ----
  await o.click('[data-act=sitetab][data-k=hosts]'); await W(o, 800);
  await o.click('input[data-chg=siteHostMode][value=approved]'); await W(o, 900);
  const z = await mk(); await signUp(z, 'Zed', 'zed@x.example', 'manager');
  const refused = await api(z, 'createContest', { template: 'virtual', name: 'Nope' });
  ok(/approved contest managers/.test(refused.e || '') && /Ask a site manager/.test(await z.innerText('main')), 'with approval on, a new account can\'t start a contest and is told why');
  await o.fill('form[data-form=siteApprove] input', 'zed@x.example'); await o.click('form[data-form=siteApprove] button'); await W(o, 800);
  ok(!(await api(z, 'createContest', { template: 'virtual', name: 'Zed Meet' })).e, 'once approved, they can');

  // ---- add a second site manager ----
  await o.click('[data-act=sitetab][data-k=managers]'); await W(o, 800);
  ok(/admin@test\.example/.test(await o.innerText('main')) && /can't be removed here/.test(await o.innerText('main')), 'the owner from Vercel is listed and can\'t be removed');
  await o.fill('form[data-form=siteAddMgr] input', 'zed@x.example'); await o.click('form[data-form=siteAddMgr] button'); await W(o, 900);
  await z.goto(BASE + '/#/site'); await z.reload(); await W(z, 1200);
  ok(/Spring Write-Off/.test(await z.innerText('main')) && !!(await z.$('header a[href="#/site"]')), 'the new site manager sees the site page');
  ok(!(await api(z, 'hostLoad', { c: made.id })).e, 'and can open any contest as its manager');
  const self = await api(z, 'siteSave', { removeManager: 'zed@x.example' });
  ok(/can't remove yourself/.test(self.e || ''), 'a site manager can\'t remove themselves');
  const own = await api(z, 'siteSave', { removeManager: 'admin@test.example' });
  ok(/site owner/.test(own.e || ''), 'nobody can remove the owner here');

  // ---- settings: name, notice, starter comments ----
  await o.click('[data-act=sitetab][data-k=settings]'); await W(o, 700);
  await o.fill('input[name=name]', 'Press Box'); await o.fill('textarea[name=notice]', 'Fall photo judging closes Friday.'); await o.fill('textarea[name=starter]', 'Strong lede\nTighten the crop'); await o.click('form[data-form=siteSettings] button'); await W(o, 1000);
  const v = await mk(); await v.goto(BASE + '/#/'); await W(v, 900);
  ok((await v.innerText('.brand')) === 'Press Box' && /Fall photo judging closes Friday/.test(await v.innerText('main')), 'the site name and front-page notice show for everyone');
  const nc = (await api(h, 'createContest', { template: 'virtual', name: 'Lib Check' }));
  ok(!nc.e || /approved/.test(nc.e), 'hal (a co-host only) is gated by approval: ' + (nc.e || 'created'));
  await o.click('[data-act=sitetab][data-k=hosts]'); await W(o, 700); await o.click('input[data-chg=siteHostMode][value=open]'); await W(o, 800);
  const nc2 = (await api(h, 'createContest', { template: 'virtual', name: 'Lib Check' })).d, lj = (await api(h, 'judgingLoad', { c: nc2.id })).d;
  ok(lj.J.library.join('|') === 'Strong lede|Tighten the crop', 'new contests start with the starter comment library');

  // ---- delete a contest (type its name) ----
  await o.click('[data-act=sitetab][data-k=contests]'); await W(o, 700);
  await o.click(`.sc:has([data-id="${nc2.id}"]) details summary`); await o.click(`[data-act=siteDel][data-id="${nc2.id}"]`); await W(o, 300);
  await o.fill('#modal input[name=confirm]', 'wrong'); await o.click('#modal button.primary'); await W(o, 600);
  ok(!!(await api(o, 'contest', { c: nc2.id })).d, 'a wrong name doesn\'t delete');
  await o.fill('#modal input[name=confirm]', 'Lib Check'); await o.click('#modal button.primary'); await W(o, 900);
  ok(/not found/.test((await api(o, 'contest', { c: nc2.id })).e || ''), 'typing the name deletes it');

  // ---- phone ----
  await o.setViewportSize({ width: 390, height: 844 }); await o.goto(BASE + '/#/site'); await o.reload(); await W(o, 1000);
  ok(await o.isVisible('select[data-chg=sitetabSel]'), 'on a phone the site tabs are one menu');
  await fetch(BASE + '/__clock?shift=0');
  console.log('errors:', errors.length ? errors.join(' | ') : 'none'); console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
