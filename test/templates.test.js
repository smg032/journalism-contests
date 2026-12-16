// Contests built from each group's template: picker, divisions, per-student and per-school limits, sets, links, school fees.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:5180';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } }), pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => errors.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await pg.route('**/fonts.*/**', r => r.abort()); await pg.addInitScript(() => { window.__TEST__ = 1; }); return pg; };
  let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
  await fetch(BASE + '/__clock?shift=' + (Date.parse('2026-12-15T15:00:00Z') - Date.now()));
  const W = (pg, ms) => pg.waitForTimeout(ms);
  const signUp = async (pg, name, email) => {
    await pg.goto(BASE + '/#/signin'); await W(pg, 500); await pg.click('[data-act=signMode]');
    await pg.fill('input[name=name]', name); await pg.fill('input[name=email]', email); await pg.fill('input[name=pw]', 'secret-pass-1'); await pg.click('form button.primary'); await W(pg, 900);
  };
  const api = (pg, action, p) => pg.evaluate(([a, q]) => window.__c.Api.call(a, q).then(d => ({ d }), e => ({ e: e.message })), [action, p]);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAJ/wH/Ut5U7wAAAABJRU5ErkJggg==', 'base64');

  // ---- the picker ----
  const h = await mk(); await signUp(h, 'Tess Host', 'tess@atpi.example');
  await h.goto(BASE + '/'); await W(h, 700);
  const fp = await h.innerText('main');
  ok(/virtual UIL journalism meet and ATPI/.test(fp) && !/ILPC|TAJE|JEA|CSPA|NSPA/.test(fp), 'the front page names the two formats and no others');
  await h.goto(BASE + '/#/new'); await W(h, 600);
  const orgs = await h.$$eval('.orgtabs .tab', els => els.map(e => e.textContent));
  ok(orgs.join() === 'Virtual UIL meet,ATPI', 'the picker has two tabs: ' + orgs.join(', '));
  await h.click('.orgtabs [data-k=atpi]'); await W(h, 300);
  const atpi = await h.$$eval('.tpl b', els => els.map(e => e.textContent));
  ok(['Fall Contest', 'Top Program (spring portfolios)', 'Rising Star Program (spring portfolios)', 'Top Video Program', 'Winter Conference contests', 'Social Media Contests'].every(n => atpi.includes(n)), 'ATPI lists every contest: ' + atpi.join('; '));
  ok(/ATPI Fall Contest 2027/.test(await h.inputValue('input[name=name]')), 'name fills in from the template');
  await h.fill('input[name=hostName]', 'ATPI'); await h.click('form[data-form=newContest] button.primary'); await W(h, 1200);
  const fall = h.url().split('/host/')[1];
  await h.click('[data-act=htab][data-k=cats]'); await W(h, 400);
  ok((await h.$$('table.cats tbody tr')).length === 33, 'Fall Contest brings 33 categories');
  // dates: registration through Jan., entries open now
  const cfg = (await api(h, 'hostLoad', { c: fall })).d.config;
  Object.assign(cfg.dates, { regDeadline: '2027-01-10', windowStart: '2026-12-01', windowEnd: '2027-01-15' });
  ok(cfg.divisions.join() === 'Advanced,Beginning,K-8,Faculty' && cfg.awards.method === 'screen', 'divisions and the thumbs-then-place judging come with it');
  await api(h, 'saveConfig', { c: cfg.id || (await api(h, 'contest', { c: fall })).d.id, config: cfg }); await api(h, 'publishContest', { c: fall, on: true });

  // ---- a school enters ----
  const a = await mk(); await signUp(a, 'Ann Adviser', 'ann@school.example');
  await a.goto(BASE + '/#/c/' + fall + '/school'); await W(a, 900);
  const C = (await api(a, 'contest', { c: fall })).d, cat = n => C.cats.find(x => x.name === n).id;
  let r = await api(a, 'saveReg', { c: C.id, reg: { school: 'Lamar MS', adviser: 'Ann Adviser', email: 'ann@school.example', conf: 'Texas school', roster: [
    { id: 'rowsa0001', cat: cat('Sports Action'), name: 'Jo Diaz', div: 'Beginning' }, { id: 'rowps0001', cat: cat('Photo Story'), name: 'Jo Diaz', div: 'Beginning' }, { id: 'rowvn0001', cat: cat('News'), name: 'Lee Park & Sam Ito', div: 'Advanced' }] } });
  ok(!r.e && r.d.roster.find(x => x.id === 'rowsa0001').div === 'Beginning', 'each entry keeps its division');
  ok(r.d.invoice.total === 1, 'invoice: the 5-photo story is one $1 entry; single photos bill as they upload ($' + r.d.invoice.total + ')');
  await a.goto(BASE + '/#/c/' + fall + '/school/category'); await W(a, 900);
  ok((await a.$$('details.area')).length === 2, 'Upload by Category groups a long contest list by area (photo, video)');
  await a.goto(BASE + '/#/c/' + fall + '/school/entries'); await W(a, 900);
  for (let i = 1; i <= 3; i++) { await a.evaluate(() => document.querySelectorAll('details.uadd').forEach(d => { d.open = true; })); await a.setInputFiles('input[data-chg=entryFile][data-row=rowsa0001]', { name: 'action' + i + '.png', mimeType: 'image/png', buffer: png }); await W(a, 1300); }
  ok(!(await a.$('input[data-chg=entryFile][data-row=rowsa0001]')), 'after three photos the upload button goes away (three per student)');
  const fourth = await api(a, 'uploadUrl', { c: C.id, kind: 'photo', target: 'rowsa0001', name: 'x.png', type: 'image/png', size: 100 });
  ok(/allows 3 entries per student/.test(fourth.e || ''), 'a fourth photo is refused: ' + fourth.e);
  for (let i = 1; i <= 2; i++) { await a.evaluate(() => document.querySelectorAll('details.uadd').forEach(d => { d.open = true; })); await a.setInputFiles('input[data-chg=entryFile][data-row=rowps0001]', { name: 'story' + i + '.png', mimeType: 'image/png', buffer: png }); await W(a, 1300); }
  ok(/2 of 5 pieces/.test(await a.innerText('main')), 'the photo story shows 2 of 5 pieces');
  ok(!(await a.$('input[data-chg=entryFile][data-row=rowvn0001]')) && !!(await a.$('input[data-url=rowvn0001]')), 'video contests take a link, not a file');
  const bad = await api(a, 'addLink', { c: C.id, row: 'rowvn0001', url: 'youtube video' });
  ok(/https/.test(bad.e || ''), 'a link without https is refused');
  await a.evaluate(() => document.querySelectorAll('details.uadd').forEach(d => { d.open = true; })); await a.fill('input[data-url=rowvn0001]', 'https://youtu.be/abc123'); await a.fill('input[data-title=rowvn0001]', 'Flood coverage'); await a.click('[data-act=addLink][data-row=rowvn0001]'); await W(a, 900);
  ok(/Flood coverage/.test(await a.innerText('main')), 'the link shows under the entry');
  r = await api(a, 'myContest', { c: fall });
  ok(r.d.reg.invoice.total === 5, 'invoice: 3 photos + 1 photo story + 1 video = $5 ($' + r.d.reg.invoice.total + ')');

  // ---- per-school limits and a school fee (Top Program) ----
  await h.goto(BASE + '/#/new'); await W(h, 500); await h.click('.orgtabs [data-k=atpi]'); await W(h, 300); await h.click('[data-act=tplPick][data-k=atpi-top]'); await W(h, 300);
  await h.click('form[data-form=newContest] button.primary'); await W(h, 1200);
  const top = h.url().split('/host/')[1]; await api(h, 'publishContest', { c: top, on: true }); const T2 = (await api(a, 'contest', { c: top })).d;
  const arch = T2.cats.find(x => x.name === 'Architecture');
  ok(arch.pieces === 10 && arch.perSchool === 1 && T2.schoolFee === 20, 'Top Program: 10-image portfolios, one per category, $20 per school');
  const two = await api(a, 'saveReg', { c: T2.id, reg: { school: 'Lamar MS', adviser: 'Ann', email: 'ann@school.example', roster: [{ cat: arch.id, name: 'Portfolio A' }, { cat: arch.id, name: 'Portfolio B' }] } });
  ok(/allows 1 entry per school/.test(two.e || ''), 'a second Architecture portfolio is refused: ' + two.e);
  const one = await api(a, 'saveReg', { c: T2.id, reg: { school: 'Lamar MS', adviser: 'Ann', email: 'ann@school.example', roster: [{ cat: arch.id, name: 'Portfolio A' }] } });
  ok(one.d && one.d.invoice.total === 20 && one.d.invoice.lines[0].name === 'School entry fee', 'the school is billed $20 once');

  // ---- a few other formats build cleanly through the server ----
  for (const [key, n] of [['atpi-video', 7], ['atpi-social', 10]]) {
    const made = await api(h, 'createContest', { template: key, name: key + ' test', test: 1 });
    const got = made.d && (await api(h, 'hostLoad', { c: made.d.slug })).d.config.cats.length;
    ok(got === n, `${key}: ${got} of ${n} contests saved`);
  }
  for (const old of ['uil-meet', 'taje-ff']) {
    const gone = (await api(h, 'createContest', { template: old, name: 'Old ' + old, test: 1 })).d, G = (await api(h, 'hostLoad', { c: gone.slug })).d.config;
    ok(G.template === 'virtual', `a retired format name (${old}) falls back to the virtual meet instead of failing`);
  }
  const wc = (await api(h, 'contest', { c: (await api(h, 'createContest', { template: 'atpi-winter', name: 'Winter check', test: 1 })).d.slug })).d;
  ok(wc.cats.length === 14 && wc.cats.some(x => x.onsite) && wc.cats.some(x => !x.onsite), 'ATPI Winter Conference: 14 contests, on-site shoots alongside pre-conference uploads');
  const vm = (await api(h, 'contest', { c: (await api(h, 'createContest', { template: 'virtual', name: 'Virtual check', test: 1 })).d.slug })).d;
  ok(vm.cats.length === 18 && ['writing', 'headline', 'copyedit', 'upload'].every(k => vm.cats.some(x => x.kind === k)), 'the virtual UIL meet: 18 contests with timed writing, headlines, copy editing and uploads');

  await h.goto(BASE + '/#/c/' + fall); await W(h, 700);
  const pub = await h.innerText('main');
  ok(/Photography 24/.test(pub) && /Video and broadcast 9/.test(pub) && /up to 3 per student|3 per student/.test(pub) && /Two judges/.test(pub), 'contest page lists contests by area with entry rules and how judging works');

  console.log('errors:', errors.length ? errors.join(' | ') : 'none'); console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
