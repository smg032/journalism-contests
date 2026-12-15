// Schools: Student Work, Your Work and Contest Entries; entering by student and by category; portfolios hold the work and entries link to it.
// One account is a school, a contest manager and a judge at once.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:5180', fs = require('fs'), { execSync } = require('child_process');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
  const mk = async (w, hgt) => { const ctx = await b.newContext({ viewport: { width: w || 1280, height: hgt || 900 }, acceptDownloads: true }), pg = await ctx.newPage(); pg.setDefaultTimeout(10000);
    pg.on('pageerror', e => errors.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await pg.route('**/fonts.*/**', r => r.abort()); await pg.addInitScript(() => { window.__TEST__ = 1; }); return pg; };
  const W = (pg, ms) => pg.waitForTimeout(ms), api = (pg, a, p) => pg.evaluate(([x, q]) => window.__c.Api.call(x, q).then(d => ({ d }), e => ({ e: e.message })), [a, p]);
  const png = () => Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAJ/wH/Ut5U7wAAAABJRU5ErkJggg==', 'base64');
  const files = (n, p) => Array.from({ length: n }, (_, i) => ({ name: `${p || 'photo'}${i + 1}.png`, mimeType: 'image/png', buffer: png() }));
  const signUp = async (pg, name, email, role) => { await pg.goto(BASE + '/#/signin/' + role); await W(pg, 500); await pg.click('[data-act=signMode]'); await pg.fill('input[name=name]', name); await pg.fill('input[name=email]', email); await pg.fill('input[name=pw]', 'secret-pass-1'); await pg.click('form button.primary'); await W(pg, 900); };
  const nav = async (pg, hash) => { await pg.goto(BASE + '/#/' + hash); await W(pg, 900); };
  await fetch(BASE + '/__clock?shift=' + (Date.parse('2026-12-15T15:00:00Z') - Date.now()));

  // ---- the site manager link sits at the bottom of the front page ----
  const v = await mk(); await nav(v, '');
  const order = await v.evaluate(() => { const m = document.querySelector('main'), f = document.querySelector('.sitefoot'), d = document.querySelector('.doors'); return f && d && m.lastElementChild === f && !!(d.compareDocumentPosition(f) & 4); });
  ok(order, 'Site manager sign-in is the last thing on the front page, below the sign-in buttons');

  // ---- one account: school first ----
  const a = await mk(); await signUp(a, 'Ana Adviser', 'ana@school.example', 'school');
  let txt = await a.innerText('main');
  ok(/#\/schools$/.test(a.url()) && /Student Work/.test(txt) && /Your Work/.test(txt) && /Contest Entries/.test(txt), 'School sign-in lands on Student Work, Your Work and Contest Entries');

  // ...and a contest manager too
  const C1 = (await api(a, 'createContest', { template: 'atpi-fall', name: 'Fall Photo 2027' })).d;
  let cfg = (await api(a, 'hostLoad', { c: C1.slug })).d.config; Object.assign(cfg.dates, { regDeadline: '2027-01-10', windowStart: '2026-12-01', windowEnd: '2027-01-15', photoStart: '', photoEnd: '' }); await api(a, 'saveConfig', { c: C1.id, config: cfg });
  await api(a, 'publishContest', { c: C1.id, on: true });
  const C2 = (await api(a, 'createContest', { template: 'uil-meet', name: 'District Journalism' })).d;
  let cfg2 = (await api(a, 'hostLoad', { c: C2.slug })).d.config; Object.assign(cfg2.dates, { regDeadline: '2027-01-10', windowStart: '2027-01-20', windowEnd: '2027-01-30' }); await api(a, 'saveConfig', { c: C2.id, config: cfg2 }); await api(a, 'publishContest', { c: C2.id, on: true });
  await nav(a, 'manage'); await a.reload(); await W(a, 900); ok(/Fall Photo 2027/.test(await a.innerText('main')), 'the same account manages contests');
  const CC = (await api(a, 'contest', { c: C1.slug })).d, catId = n => CC.cats.find(x => x.name === n).id, photoCats = CC.cats.filter(x => x.area === 'photo' && !(x.pieces > 1));
  const SA = catId('Sports Action'), OTHER = photoCats.find(x => x.name !== 'Sports Action').name, NEWS = CC.cats.find(x => x.accept === 'link').name;

  // ---- Student Work: portfolios kept all year ----
  await nav(a, 'schools/students');
  for (const n of ['Jo Diaz', 'Kim Lee']) { await a.fill('form[data-form=swAdd] input[name=name]', n); await a.click('form[data-form=swAdd] button'); await W(a, 900); await nav(a, 'schools/students'); }
  ok((await a.$$('.pfgrid .scardlink')).length === 2, 'two student portfolios');
  await a.click('.scardlink:has-text("Jo Diaz")'); await W(a, 700);
  await a.setInputFiles('.drop[data-drop=pfDrop] input[type=file]', files(3, 'jo')); await W(a, 2500);
  await a.fill('form[data-form=pfLink] input[name=url]', 'https://youtu.be/aqz-KE-bpKQ'); await a.fill('form[data-form=pfLink] input[name=title]', 'Jo video'); await a.click('form[data-form=pfLink] button'); await W(a, 900);
  ok((await a.$$('.lgrid .litem')).length === 4, 'Jo\'s portfolio holds three photos and a link, dropped in all at once');
  await nav(a, 'schools/mine'); await a.setInputFiles('.drop[data-drop=pfDrop] input[type=file]', files(1, 'mine')); await W(a, 1500);
  ok(/Your Work/.test(await a.innerText('h1')) && (await a.$$('.lgrid .litem')).length === 1, 'Your Work holds the adviser\'s own piece');

  // ---- Contest Entries: pick a contest, your school, then the students ----
  await nav(a, 'schools/contests');
  ok(/Fall Photo 2027/.test(await a.innerText('main')) && /Enter a contest/.test(await a.innerText('main')), 'Contest Entries lists contests you can enter');
  await a.click('a:has-text("Fall Photo 2027")'); await W(a, 900);
  ok(/Your school/.test(await a.innerText('main')), 'step 1: your school');
  await a.fill('input[name=school]', 'Austin High'); await a.fill('input[name=phone]', '512-555-0100'); await a.click('form[data-form=regSchool] button.primary'); await W(a, 600);
  ok(/Who's competing\?/.test(await a.innerText('main')) && (await a.$$('.regpick input[name=stu]')).length === 2, 'step 2 lists the students from Student Work');
  const prof = (await api(a, 'profileLoad', {})).d.profile;
  ok(prof && prof.school === 'Austin High', 'Save to my account (checked the first time) saved the school to the account');
  await a.check('input[name=stu][value="Jo Diaz"]'); await a.check('input[name=stu][value="Kim Lee"]'); await a.selectOption('select[name="div_Kim Lee"]', 'Beginning');
  await a.fill('input[name=newNames]', 'Lee Park'); await a.check('input[name=self]');
  await a.click('form[data-form=register] button.primary'); await W(a, 2000);
  txt = await a.innerText('main');
  ok(/Upload by Student/.test(txt) && /Upload by Category/.test(txt) && /4 students competing/.test(txt), 'registered: the contest offers Upload by Student and Upload by Category, with 4 students');
  let lib = (await api(a, 'libLoad', {})).d;
  ok(lib.folders.some(f => f.name === 'Lee Park' && f.kind === 'student'), 'a new student gets a portfolio in Student Work');

  // ---- Upload by Student: choose from the portfolio, or drop new work ----
  await a.click('a.tile[href$="/student"]'); await W(a, 800);
  await a.click('a.person:has-text("Jo Diaz")'); await W(a, 800);
  ok((await a.$$('.ptog')).length === 4, 'Jo\'s whole portfolio is there to pick from');
  await a.click('.ptog[title$=".png"] >> nth=0'); await a.click('.ptog[title$=".png"] >> nth=1'); await W(a, 300);
  for (let i = 0; i < 2; i++) { await (await a.$$('.scard select'))[i].selectOption({ label: 'Sports Action' }); await W(a, 300); }
  await a.setInputFiles('.drop[data-drop=bsDrop] input[type=file]', files(1, 'new')); await W(a, 1800);
  ok((await a.$$('.scard')).length === 3 && (await a.$$('.ptog')).length === 5, 'dropping new work saves it to the portfolio and selects it');
  await (await a.$$('.scard select'))[2].selectOption({ label: OTHER }); await W(a, 300);
  await a.click('[data-act=bsEnter]'); await W(a, 2000);
  txt = await a.innerText('main');
  ok(/Entered in this contest/.test(txt) && /SA001|SPA001/.test(txt) && (await a.$$('.eline')).length === 2 && (await a.$$('.ptog .used')).length === 3, 'Jo is entered in Sports Action (two photos) and ' + OTHER + '; the portfolio shows what\'s in use');
  let my = (await api(a, 'myContest', { c: C1.slug })).d, joSA = my.reg.roster.find(r => r.cat === SA && r.name === 'Jo Diaz');
  ok(joSA && my.work[joSA.id].uploads.length === 2 && my.work[joSA.id].uploads.every(u => /^lib\//.test(u.path) && u.lib), 'entries link to the portfolio\'s files; nothing is copied');

  // ---- Upload by Category: drop many, then say whose each one is ----
  await a.click('.modes a:has-text("By category")'); await W(a, 800);
  await a.click(`a[href$="/category/${SA}"]`); await W(a, 800);
  await a.setInputFiles('.drop[data-drop=bcDrop] input[type=file]', files(2, 'drop')); await W(a, 2000);
  ok((await a.$$('.scard')).length === 2, 'two dropped photos wait for a student');
  await a.click('[data-act=bcEnter]'); await W(a, 400);
  ok(/Say whose work/.test(await a.innerText('#toasts')), 'it won\'t enter until each piece has a student');
  const whos = await a.$$('.scard select[data-chg=bcWho]'); await whos[0].selectOption('Kim Lee'); await W(a, 300); await (await a.$$('.scard select[data-chg=bcWho]'))[1].selectOption('Lee Park'); await W(a, 300);
  ok((await a.inputValue('.scard select[data-chg=bcDiv] >> nth=0')) === 'Beginning', 'the division follows the student (Kim is Beginning) and can be changed per entry');
  await a.click('[data-act=bcEnter]'); await W(a, 2500);
  my = (await api(a, 'myContest', { c: C1.slug })).d; lib = (await api(a, 'libLoad', {})).d;
  const kim = my.reg.roster.find(r => r.cat === SA && r.name === 'Kim Lee'), kimF = lib.folders.find(f => f.name === 'Kim Lee');
  ok(kim && kim.div === 'Beginning' && my.work[kim.id].uploads.length === 1 && lib.items.filter(i => i.folder === kimF.id).length === 1, 'Kim\'s photo is entered as Beginning and filed in Kim\'s portfolio');
  await a.selectOption('select[data-chg=bcWhoPick]', 'Jo Diaz'); await W(a, 600);
  ok((await a.$$('.ptog')).length === 4, 'the category can pick from any student\'s portfolio (Jo\'s four photos)');
  await a.goto(BASE + '/#/c/' + C1.slug + '/school/category/' + catId(NEWS)); await W(a, 900);
  await a.fill('form[data-form=bcLink] input[name=url]', 'https://youtu.be/xyz12345'); await a.fill('form[data-form=bcLink] input[name=title]', 'Flood story'); await a.click('form[data-form=bcLink] button'); await W(a, 800);
  await a.selectOption('.scard select[data-chg=bcWho]', 'Jo Diaz'); await W(a, 300); await a.click('[data-act=bcEnter]'); await W(a, 2000);
  ok(/Flood story/.test(await a.innerText('main')), 'a video link entered by category, tied to Jo');

  // ---- your own work, as faculty ----
  await a.goto(BASE + '/#/c/' + C1.slug + '/school/student/' + encodeURIComponent('Ana Adviser')); await W(a, 900);
  ok((await a.inputValue('select[data-chg=bsDiv]')) === 'Faculty' && (await a.$$('.ptog')).length === 1, 'your own work enters from Your Work, in the faculty division');

  // ---- taking a piece out keeps it in the portfolio; a piece in use can't be deleted ----
  const inUse = my.work[joSA.id].uploads[0];
  const refused = await api(a, 'libItemDelete', { id: inUse.lib });
  ok(/entered in Sports Action/.test(refused.e || ''), 'a portfolio piece that\'s entered can\'t be deleted: ' + refused.e);
  await a.goto(BASE + '/#/c/' + C1.slug + '/school/entries'); await W(a, 900);
  await a.click(`[data-act=removeUpload][data-path="${inUse.path}"]`); await W(a, 300); await a.click('#modal [data-act=askYes]'); await W(a, 1200);
  lib = (await api(a, 'libLoad', {})).d;
  ok(lib.items.some(i => i.id === inUse.lib && !(i.entered || []).length), 'taking it out of the entry leaves it in Jo\'s portfolio');
  ok(!(await api(a, 'libItemDelete', { id: inUse.lib })).e, 'and now it can be deleted');

  // ---- the contest manager downloads copies ----
  const before = (await api(a, 'libLoad', {})).d.items.length;
  await a.goto(BASE + '/#/host/' + C1.slug); await W(a, 900); await a.click('[data-act=htab][data-k=entries]'); await W(a, 700);
  const [dl] = await Promise.all([a.waitForEvent('download', { timeout: 20000 }), a.click('[data-act=dlEntries]:not([data-blind])')]); const zp = '/tmp/entries-test.zip'; await dl.saveAs(zp);
  const list = execSync('unzip -l ' + zp).toString();
  ok(/Sports Action\/SA\w*-?\d* Jo Diaz - Austin High/.test(list) && /Links\.txt/.test(list), 'the manager downloads a zip: a folder per contest, files named by number, student and school');
  const [dl2] = await Promise.all([a.waitForEvent('download', { timeout: 20000 }), a.click('[data-act=dlEntries][data-blind]')]); await dl2.saveAs(zp);
  const list2 = execSync('unzip -l ' + zp).toString();
  ok(!/Jo Diaz|Austin/.test(list2) && /Sports Action\//.test(list2), 'the numbers-only download has no names, for judges');
  lib = (await api(a, 'libLoad', {})).d; ok(lib.items.length === before && before === 8, 'the portfolios still hold all ' + before + ' pieces after the download');

  // ---- a second school, so there's something to judge ----
  const bb = await mk(); await signUp(bb, 'Bob Adviser', 'bob@bowie.example', 'school');
  await api(bb, 'saveReg', { c: C1.id, reg: { school: 'Bowie High', adviser: 'Bob', email: 'bob@bowie.example', students: [{ name: 'Sam Ito', div: 'Advanced' }], roster: [] } });
  const it = await bb.evaluate(async () => window.__c.uploadFile(new File([new Uint8Array([137, 80, 78, 71])], 'sam.png', { type: 'image/png' }), { kind: 'lib', target: '' }));
  const er = (await api(bb, 'enterItems', { c: C1.id, items: [{ lib: it.id, cat: SA, name: 'Sam Ito' }] })).d;
  ok(er.entered === 1, 'a second school enters through the API the pages use');

  // ---- ...and a judge: never sees their own school ----
  await nav(a, 'c/' + C1.slug + '/judge'); await a.check('input[name=agree]'); await a.click('form[data-form=judgeSignup] button.primary'); await W(a, 900);
  const G = (await api(a, 'judgingLoad', { c: C1.id })).d, meJ = G.judges.find(j => j.email === 'ana@school.example');
  await api(a, 'judgeSet', { c: C1.id, id: meJ.id, patch: { status: 'approved' } }); await api(a, 'assignSet', { c: C1.id, cat: SA, judges: [meJ.id] }); await api(a, 'releaseToJudges', { c: C1.id, cats: [SA], on: true });
  const J = (await api(a, 'judgeCat', { c: C1.slug, cat: SA })).d;
  ok(J.entries.length === 1 && !JSON.stringify(J.entries).match(/lib\/[0-9a-f]+\/[^"]*jo|Jo Diaz|Austin/i), 'the same account judges, sees only the other school\'s photo, and the file link carries no names');
  await nav(a, ''); txt = await a.innerText('.doors');
  ok(/Contest managers/.test(txt) && /Schools/.test(txt) && /Judges/.test(txt) && /contest you manage|contests you manage/.test(txt) && /Entered in/.test(txt) && /Judging 1 contest/.test(txt), 'the front page shows all three roles for one account');

  // ---- timed contests by category; your school is remembered ----
  await nav(a, 'c/' + C2.slug + '/school');
  ok((await a.inputValue('input[name=school]')) === '', 'a new contest\'s form starts empty');
  await a.click('[data-act=fillFromAccount]'); await W(a, 900);
  ok((await a.inputValue('input[name=school]')) === 'Austin High' && (await a.inputValue('input[name=phone]')) === '512-555-0100', 'Fill in from my account fills the school saved the first time');
  ok(!(await a.isChecked('input[name=saveProfile]')), 'with something already saved, Save to my account starts unchecked');
  await a.click('form[data-form=regSchool] button.primary'); await W(a, 500); await a.check('input[name=stu][value="Jo Diaz"]'); await a.click('form[data-form=register] button.primary'); await W(a, 1800);
  const nw = (await api(a, 'contest', { c: C2.slug })).d.cats.find(x => x.name === 'News Writing').id;
  await a.goto(BASE + '/#/c/' + C2.slug + '/school/category/' + nw); await W(a, 900);
  await a.check('input[name=who][value="Jo Diaz"]'); await a.click('form[data-form=bcTimed] button'); await W(a, 1500);
  ok(/N001/.test(await a.innerText('main')), 'a timed contest takes students by category: Jo is N001');

  // ---- the Account page edits what's saved ----
  await nav(a, 'account'); ok((await a.inputValue('input[name=school]')) === 'Austin High', 'the Account page shows the saved school');
  await a.fill('input[name=address]', '100 Main St'); await a.click('form[data-form=accountSave] button.primary'); await W(a, 900);
  ok((await api(a, 'profileLoad', {})).d.profile.address === '100 Main St', 'and saves changes to it');

  // ---- on a phone ----
  await a.setViewportSize({ width: 390, height: 844 });
  await a.goto(BASE + '/#/c/' + C1.slug + '/school/student/' + encodeURIComponent('Jo Diaz')); await a.reload(); await W(a, 1200);
  const wide = await a.evaluate(() => document.documentElement.scrollWidth); ok(wide <= 392, 'Upload by Student fits a phone (' + wide + 'px wide)');
  if (process.env.SHOTS) { await a.screenshot({ path: process.env.SHOTS + '/school_phone.png', fullPage: true }); }

  await fetch(BASE + '/__clock?shift=0');
  console.log('errors:', errors.length ? errors.join(' | ') : 'none'); console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
