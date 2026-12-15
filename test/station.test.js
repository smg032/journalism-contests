// Test meets, the school library, the entry station (drop a student's work, pick a contest for each), library picks,
// pages and spreads cut from a publication PDF, portfolios built from the library, messages and certificates.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const { PDFDocument } = require('/opt/npm-tools/node_modules/pdf-lib');
const BASE = 'http://localhost:5180';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } }), h = await ctx.newPage(); h.setDefaultTimeout(12000);
  h.on('pageerror', e => errors.push('pageerror: ' + e.message)); h.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|Failed to load resource|youtube|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
  await h.route('**/fonts.*/**', r => r.abort()); await h.route('**/*youtube*/**', r => r.abort()); await h.addInitScript(() => { window.__TEST__ = 1; });
  let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
  await fetch(BASE + '/__clock?shift=' + (Date.parse('2026-12-15T15:00:00Z') - Date.now()));
  const W = ms => h.waitForTimeout(ms), api = (action, p) => h.evaluate(([a, q]) => window.__c.Api.call(a, q).then(d => ({ d }), e => ({ e: e.message })), [action, p]);
  const png = i => Buffer.from(require('zlib') && 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAJ/wH/Ut5U7wAAAABJRU5ErkJggg==', 'base64');
  await h.goto(BASE + '/#/signin'); await W(500); await h.click('[data-act=signMode]');
  await h.fill('input[name=name]', 'Tia Tester'); await h.fill('input[name=email]', 'tia@test.example'); await h.fill('input[name=pw]', 'secret-pass-1'); await h.click('form button.primary'); await W(900);

  // ---- a test meet in one click ----
  await h.goto(BASE + '/#/new'); await W(600);
  await h.click('[data-act=seedTest]'); await W(2500);
  ok(/#\/host\//.test(h.url()) && /This is a test meet/.test(await h.innerText('main')), 'one click builds a test meet and opens it');
  const slug = h.url().split('/host/')[1], C = (await api('contest', { c: slug })).d;
  await h.click('[data-act=htab][data-k=schools]'); await W(800);
  let txt = await h.innerText('main'); ok(/4 schools/.test(txt) && /Your Test High School/.test(txt) && /Lakeview High \(sample\)/.test(txt), 'it has four schools, one of them yours');
  await h.click('[data-act=htab][data-k=judges]'); await W(900); txt = await h.innerText('main');
  ok(/4 judges/.test(txt) && /Sample Judge One/.test(txt) && /Tia Tester \(you\)/.test(txt), 'it has three sample judges and you');
  await h.click('[data-act=htab][data-k=results]'); await W(900);
  ok((await h.$$('select.award')).length > 3 && /Judge A/.test(await h.innerText('main')), 'the sample judges have already judged, so results add up');
  await h.click('[data-act=rApprove]'); await W(900);
  const [cw] = await Promise.all([ctx.waitForEvent('page'), h.click('[data-act=certPrint][data-k=win]')]); await cw.waitForLoadState(); const ct = await cw.content(); await cw.close();
  ok(/Certificate of Achievement/.test(ct) && /presented to/.test(ct) && /\(sample\)|Your Test High School/.test(ct), 'winners\' certificates print from approved results');

  // ---- messages without email set up ----
  await h.click('[data-act=htab][data-k=messages]'); await W(900);
  ok(/Email isn't connected yet/.test(await h.innerText('main')), 'Messages says email isn\'t connected and offers your own email');
  await h.fill('textarea[name=to]', 'a@x.example, b@y.example'); await h.click('form[data-form=mSend] button.primary'); await W(800);
  const mhref = await h.getAttribute('#modal a.btn.primary', 'href');
  ok(/^mailto:\?bcc=a%40x\.example%2Cb%40y\.example&subject=Will%20you%20judge/.test(mhref || ''), 'Send opens your email with everyone in BCC');
  await h.click('#modal [data-act=askNo]'); await W(300);

  // ---- the library ----
  await h.goto(BASE + '/#/library'); await W(900); txt = await h.innerText('main');
  ok(/Sample: Ava Test/.test(txt) && /Sample: 2027 Yearbook/.test(txt), 'the test meet adds a sample library: student folders and a yearbook');
  await h.fill('form[data-form=libNewFolder] input[name=name]', 'Mia Lopez'); await h.click('form[data-form=libNewFolder] button'); await W(800);
  await h.setInputFiles('.drop[data-drop=libDrop] input[type=file]', [{ name: 'mia1.png', mimeType: 'image/png', buffer: png() }, { name: 'mia2.png', mimeType: 'image/png', buffer: png() }]); await W(2500);
  await h.fill('form[data-form=libLink] input[name=url]', 'https://youtu.be/aqz-KE-bpKQ'); await h.fill('form[data-form=libLink] input[name=title]', 'Mia\'s package'); await h.click('form[data-form=libLink] button'); await W(800);
  ok((await h.$$('.lgrid .litem')).length === 3, 'a student folder holds uploaded photos and a link');

  // ---- the entry station on your test school's page ----
  await h.goto(BASE + '/#/c/' + slug + '/school'); await W(1200);
  ok(!!(await h.$('.station')), 'your school page has the entry station');
  await h.fill('[data-inp=stName]', 'Mia Lopez');
  await h.setInputFiles('.drop[data-drop=stDrop] input[type=file]', [{ name: 'a.png', mimeType: 'image/png', buffer: png() }, { name: 'b.png', mimeType: 'image/png', buffer: png() }, { name: 'c.png', mimeType: 'image/png', buffer: png() }]); await W(900);
  ok((await h.$$('.scard')).length === 3, 'dropping three photos makes three cards');
  const pick = async (i, label) => { const sel = (await h.$$('.scard select'))[i]; const v = await sel.$$eval('option', (os, l) => (os.find(o => o.textContent === l) || {}).value, label); await sel.selectOption(v); await W(300); };
  await pick(0, 'Sports Action'); await pick(1, 'Sports Action'); await pick(2, 'Clubs & Student Life');
  await h.click('[data-act=stLib]'); await W(900);
  ok((await h.$$('#modal .pickable')).length === 2, 'Choose from library opens the student\'s folder, showing only what this contest takes');
  await h.check('#modal input[name=lp] >> nth=0'); await h.click('[data-act=lpDone]'); await W(500);
  await pick(3, 'Academic');
  // pages from the sample yearbook, as a spread
  await h.click('[data-act=stPub]'); await W(900); await h.check('#modal input[name=lp] >> nth=0'); await h.click('[data-act=lpDone]'); await W(2500);
  ok((await h.$$('#modal .pg')).length === 12, 'the page picker shows all 12 yearbook pages');
  await h.click('#modal .pg[data-p="4"]'); await h.click('#modal .pg[data-p="5"]'); await h.click('[data-act=pgDone]'); await W(600);
  ok(/pp\. 4–5, as a spread/.test(await h.innerText('.scards')), 'pages 4 and 5 become one spread card');
  await pick(4, 'Yearbook Spread (traditional)');
  await h.click('[data-act=stEnter]'); await W(6000);
  txt = await h.innerText('.scards');
  ok((txt.match(/Entered as/g) || []).length === 5, 'all five entered: ' + (txt.match(/Entered as \S+/g) || []).join(', '));
  const mine = (await api('myContest', { c: slug })).d, sa = C.cats.find(c => c.name === 'Sports Action').id, yb = C.cats.find(c => c.name === 'Yearbook Spread (traditional)').id;
  const row = id => mine.reg.roster.find(r => r.cat === id && r.name === 'Mia Lopez'), w = id => mine.work[row(id).id] || {};
  ok(row(sa) && (w(sa).uploads || []).length === 2, 'Mia is entered in Sports Action with two photos (' + (row(sa) || {}).num + ')');
  const sp = (w(yb).uploads || [])[0], spUrl = sp && (await api('fileUrl', { c: slug, path: sp.path })).d.url, spBytes = spUrl && await (await fetch(BASE + spUrl)).arrayBuffer();
  const spDoc = spBytes && await PDFDocument.load(spBytes), sz = spDoc && spDoc.getPage(0).getSize();
  ok(spDoc && spDoc.getPageCount() === 1 && Math.round(sz.width) === 1224, 'the spread is cut into a one-page PDF two pages wide (' + (sz ? Math.round(sz.width) + 'x' + Math.round(sz.height) : '') + ')');
  const lib = (await api('libLoad', {})).d, miaF = lib.folders.find(f => f.name === 'Mia Lopez');
  ok(lib.items.filter(i => i.folder === miaF.id).length === 7, 'everything dropped in is kept in Mia\'s library folder (' + lib.items.filter(i => i.folder === miaF.id).length + ' items)');

  // ---- a portfolio from library photos plus new ones (ATPI test meet) ----
  await h.goto(BASE + '/#/new'); await W(600); await h.click('.orgtabs [data-k=atpi]'); await W(300);
  await h.click('[data-act=seedTest]'); await W(2500);
  const aslug = h.url().split('/host/')[1], AC = (await api('contest', { c: aslug })).d;
  await h.goto(BASE + '/#/c/' + aslug + '/school'); await W(1200);
  await h.fill('[data-inp=stName]', 'Sample: Ben Test');
  const pv = await h.$$eval('#stPortCat option', os => (os.find(o => /^Portfolio/.test(o.textContent)) || {}).value); await h.selectOption('#stPortCat', pv); await h.click('[data-act=stPortAdd]'); await W(400);
  await h.click('[data-act=stPortLib]'); await W(900);
  for (let i = 0; i < 3; i++) await h.check(`#modal input[name=lp] >> nth=${i}`);
  await h.click('[data-act=lpDone]'); await W(500);
  await h.setInputFiles('.drop[data-drop=stPortDrop] input[type=file]', [{ name: 'p4.png', mimeType: 'image/png', buffer: png() }, { name: 'p5.png', mimeType: 'image/png', buffer: png() }]); await W(800);
  ok(/5 of 5 pieces/.test(await h.innerText('.port')), 'the portfolio fills from three library photos and two new ones');
  await h.fill('#stUrl', 'https://youtu.be/aqz-KE-bpKQ'); await h.fill('#stTitle', 'Game recap'); await h.click('[data-act=stLink]'); await W(400);
  const lsel = (await h.$$('.scard select')).pop(), lv = await lsel.$$eval('option', os => (os.find(o => o.textContent === 'News') || {}).value); await lsel.selectOption(lv); await W(300);
  await h.click('[data-act=stEnter]'); await W(6000);
  const am = (await api('myContest', { c: aslug })).d, pc = AC.cats.find(c => /^Portfolio/.test(c.name)).id, nc = AC.cats.find(c => c.name === 'News').id;
  const prow = am.reg.roster.find(r => r.cat === pc && r.name === 'Sample: Ben Test'), nrow = am.reg.roster.find(r => r.cat === nc && r.name === 'Sample: Ben Test');
  ok(prow && (am.work[prow.id].uploads || []).length === 5 && !(await h.$('.port')), 'the portfolio is entered as one entry with five copied pieces');
  ok(nrow && (am.work[nrow.id].links || []).length === 1, 'the video link is entered in News');

  // ---- you can judge the test meet, but never your own school ----
  await h.goto(BASE + '/#/c/' + slug + '/judge'); await W(1000); txt = await h.innerText('main');
  ok(/Your contests/.test(txt) && (await h.$$('table.grid tbody tr')).length > 2, 'you can judge the test meet yourself');
  const first = await h.$eval('table.grid tbody tr a', a => a.getAttribute('href')); await h.goto(BASE + '/' + first); await W(1200);
  ok(!/Your Test High School|Mia Lopez/.test(await h.innerText('main')), 'your own school\'s entries are hidden from you as a judge');

  // ---- delete the test meet ----
  await h.goto(BASE + '/#/host/' + slug); await W(900); await h.click('[data-act=delTest]'); await W(300); await h.click('#modal [data-act=askYes]'); await W(900);
  ok(!(await api('contest', { c: slug })).d, 'a test meet can be deleted');

  console.log('errors:', errors.length ? errors.join(' | ') : 'none'); console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
