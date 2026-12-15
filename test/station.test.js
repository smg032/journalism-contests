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

  // ---- the school page is a set of big buttons; entering work is four steps ----
  await h.goto(BASE + '/#/c/' + slug + '/school'); await W(1200);
  ok((await h.$$('a.tile')).length >= 5 && !!(await h.$('a.tile[href$="/enter"]')), 'your school page opens with big buttons, Enter students\' work first');
  await h.click('a.tile[href$="/enter"]'); await W(900);
  ok(/Who is entering\?/.test(await h.innerText('main')) && !!(await h.$('.person[data-k="Mia Lopez"]')), 'step 1 lists students, including Mia from the library');
  await h.click('.person[data-k="Mia Lopez"]'); await W(500);
  ok(/Add Mia Lopez's work/.test(await h.innerText('main')) && /3 in Mia's folder/.test(await h.innerText('main')), 'step 2 knows Mia\'s library folder');
  await h.setInputFiles('.drop[data-drop=stDrop] input[type=file]', [{ name: 'a.png', mimeType: 'image/png', buffer: png() }, { name: 'b.png', mimeType: 'image/png', buffer: png() }, { name: 'c.png', mimeType: 'image/png', buffer: png() }]); await W(900);
  ok((await h.$$('.mini-th')).length === 3, 'adding three photos shows three pieces');
  await h.click('[data-act=stLib]'); await W(900);
  ok((await h.$$('#modal .pickable')).length === 2, 'From the library opens the student\'s folder, showing only what this contest takes');
  await h.check('#modal input[name=lp] >> nth=0'); await h.click('[data-act=lpDone]'); await W(500);
  await h.click('[data-act=stPub]'); await W(900); await h.check('#modal input[name=lp] >> nth=0'); await h.click('[data-act=lpDone]'); await W(2500);
  ok((await h.$$('#modal .pg')).length === 12, 'the page picker shows all 12 yearbook pages');
  await h.click('#modal .pg[data-p="4"]'); await h.click('#modal .pg[data-p="5"]'); await h.click('[data-act=pgDone]'); await W(600);
  ok(/pp\. 4–5, as a spread/.test(await h.innerText('.minis')), 'pages 4 and 5 become one spread piece');
  await h.click('[data-act=stStep][data-k=cats]'); await W(600);
  const pick = async (i, label) => { const sel = (await h.$$('.scard select'))[i]; const v = await sel.$$eval('option', (os, l) => (os.find(o => o.textContent === l) || {}).value, label); await sel.selectOption(v); await W(300); };
  await h.click('[data-act=stStep][data-k=check]'); await W(400);
  ok(/Which contest is each piece for/.test(await h.innerText('main')), 'step 3 won\'t move on until every piece has a contest');
  await pick(0, 'Sports Action'); await pick(1, 'Sports Action'); await pick(2, 'Clubs & Student Life'); await pick(3, 'Academic'); await pick(4, 'Yearbook Spread (traditional)');
  await h.click('[data-act=stStep][data-k=check]'); await W(500);
  txt = await h.innerText('main');
  ok(/Check and enter/.test(txt) && /Sports Action/.test(txt) && /Yearbook Spread/.test(txt) && (await h.$$('.review li')).length === 4, 'step 4 sums it up by contest');
  await h.click('[data-act=stEnter]'); await W(6000);
  txt = await h.innerText('main');
  ok(/Entered/.test(txt) && (await h.$$('.review li')).length === 5 && /SPA001/.test(txt) && /YBT001/.test(txt), 'all five entered, with contestant numbers');
  const mine = (await api('myContest', { c: slug })).d, sa = C.cats.find(c => c.name === 'Sports Action').id, yb = C.cats.find(c => c.name === 'Yearbook Spread (traditional)').id;
  const row = id => mine.reg.roster.find(r => r.cat === id && r.name === 'Mia Lopez'), w = id => mine.work[row(id).id] || {};
  ok(row(sa) && (w(sa).uploads || []).length === 2, 'Mia is entered in Sports Action with two photos (' + (row(sa) || {}).num + ')');
  const sp = (w(yb).uploads || [])[0], spUrl = sp && (await api('fileUrl', { c: slug, path: sp.path })).d.url, spBytes = spUrl && await (await fetch(BASE + spUrl)).arrayBuffer();
  const spDoc = spBytes && await PDFDocument.load(spBytes), sz = spDoc && spDoc.getPage(0).getSize();
  ok(spDoc && spDoc.getPageCount() === 1 && Math.round(sz.width) === 1224, 'the spread is cut into a one-page PDF two pages wide (' + (sz ? Math.round(sz.width) + 'x' + Math.round(sz.height) : '') + ')');
  const lib = (await api('libLoad', {})).d, miaF = lib.folders.find(f => f.name === 'Mia Lopez');
  ok(lib.items.filter(i => i.folder === miaF.id).length === 7, 'everything added is kept in Mia\'s library folder (' + lib.items.filter(i => i.folder === miaF.id).length + ' items)');
  await h.click('[data-act=stAnother]'); await W(500);
  ok(/Who is entering\?/.test(await h.innerText('main')), 'Enter another student starts over at step 1');

  // ---- a portfolio from library photos plus new ones (ATPI test meet), on a phone-size screen ----
  await h.setViewportSize({ width: 390, height: 844 });
  await h.goto(BASE + '/#/new'); await W(600); await h.click('.orgtabs [data-k=atpi]'); await W(300);
  await h.click('[data-act=seedTest]'); await W(2500);
  const aslug = h.url().split('/host/')[1], AC = (await api('contest', { c: aslug })).d;
  ok(await h.isVisible('select[data-chg=htabSel]') && !(await h.isVisible('nav.tabs')), 'on a phone, the manager\'s tabs become one menu');
  await h.goto(BASE + '/#/c/' + aslug + '/school/enter'); await W(1200);
  await h.click('.person[data-k="Sample: Ben Test"]'); await W(500);
  await h.click('[data-act=stLib]'); await W(900);
  for (let i = 0; i < 3; i++) await h.check(`#modal input[name=lp] >> nth=${i}`);
  await h.click('[data-act=lpDone]'); await W(500);
  await h.setInputFiles('.drop[data-drop=stDrop] input[type=file]', [{ name: 'p4.png', mimeType: 'image/png', buffer: png() }, { name: 'p5.png', mimeType: 'image/png', buffer: png() }]); await W(800);
  await h.click('[data-act=stLinkOpen]'); await W(300); await h.fill('#stUrl', 'https://youtu.be/aqz-KE-bpKQ'); await h.fill('#stTitle', 'Game recap'); await h.click('[data-act=stLink]'); await W(400);
  await h.click('[data-act=stStep][data-k=cats]'); await W(600);
  const pv = await h.$$eval('#stPortCat option', os => (os.find(o => /^Portfolio/.test(o.textContent)) || {}).value); await h.selectOption('#stPortCat', pv); await h.click('[data-act=stPortAdd]'); await W(400);
  for (let i = 0; i < 5; i++) { await h.click(`.ptog >> nth=${i}`); await W(250); }
  ok(/5 of 5 pieces/.test(await h.innerText('.port')) && (await h.$$('.ptog .badge')).length === 5, 'tapping five pieces fills the portfolio, numbered in order');
  const lsel = (await h.$$('.scard select')).pop(), lv = await lsel.$$eval('option', os => (os.find(o => o.textContent === 'News') || {}).value); await lsel.selectOption(lv); await W(300);
  await h.click('[data-act=stStep][data-k=check]'); await W(500);
  await h.click('[data-act=stEnter]'); await W(6000);
  const am = (await api('myContest', { c: aslug })).d, pc = AC.cats.find(c => /^Portfolio/.test(c.name)).id, nc = AC.cats.find(c => c.name === 'News').id;
  const prow = am.reg.roster.find(r => r.cat === pc && r.name === 'Sample: Ben Test'), nrow = am.reg.roster.find(r => r.cat === nc && r.name === 'Sample: Ben Test');
  ok(prow && (am.work[prow.id].uploads || []).length === 5 && /portfolio of 5/.test(await h.innerText('main')), 'the portfolio is entered as one entry with five copied pieces');
  ok(nrow && (am.work[nrow.id].links || []).length === 1, 'the video link is entered in News');
  if (process.env.SHOTS) await h.screenshot({ path: process.env.SHOTS + '/phone_done.png', fullPage: true });
  await h.setViewportSize({ width: 1360, height: 900 });

  // ---- judging: assigned isn't released; release, then you judge (never your own school) ----
  await h.goto(BASE + '/#/c/' + slug + '/judge'); await W(1000); txt = await h.innerText('main');
  ok(/Your contests/.test(txt) && /Entries open when the contest manager releases them/.test(txt) && !(await h.$('a[href*="/judge/"]')), 'as a judge you see your contests but no entries until they\'re released');
  await h.goto(BASE + '/#/host/' + slug); await W(900); await h.click('[data-act=htab][data-k=judges]'); await W(900);
  await h.click('[data-act=jReleaseAll]'); await W(400); await h.click('#modal [data-act=askYes]'); await W(1200);
  ok(!(await h.$('[data-act=jReleaseAll]')) && /Released to judges/.test(await h.innerText('main')), 'Release all releases every assigned contest');
  await h.goto(BASE + '/#/c/' + slug + '/judge'); await W(1000);
  ok((await h.$$('a[href*="/judge/"]')).length > 2, 'now your contests open');
  const first = await h.$eval('a[href*="/judge/"]', a => a.getAttribute('href')); await h.goto(BASE + '/' + first); await W(1200);
  ok((await h.$$('.jitem')).length > 0 && !/Your Test High School|Mia Lopez/.test(await h.innerText('main')), 'you judge blind, and your own school\'s entries are hidden from you');
  await h.goto(BASE + '/#/judging'); await W(800);
  ok((await h.$$('.biglist li')).length >= 2 && /Approved/.test(await h.innerText('main')), 'the Judging page lists every contest you judge');

  // ---- reassigning when every judge is already on a contest: just take the judge off ----
  const HJ = (await api('hostLoad', { c: slug })).d, G0 = (await api('judgingLoad', { c: HJ.rec.id })).d, meJ = G0.judges.find(j => j.email === 'tia@test.example');
  await h.goto(BASE + '/#/host/' + slug); await W(900); await h.click('[data-act=htab][data-k=judges]'); await W(900);
  await h.click(`tr [data-act=jMove][data-id="${meJ.id}"]`); await W(500);
  const firstSel = await h.$('#modal select'), firstVal = firstSel && await firstSel.inputValue();
  ok(firstVal === 'none' && /just take/.test(await h.innerText('#modal')), 'with no free judge, Reassign offers to just take you off');
  await h.click('#modal button.primary'); await W(1200);
  const G1 = (await api('judgingLoad', { c: HJ.rec.id })).d;
  const live1 = G1.cats.filter(c => !c.final && c.judges.length);
  ok(live1.length > 3 && live1.every(c => !c.judges.includes(meJ.id) && c.judges.length === 3) && G1.cats.filter(c => c.final).every(c => c.judges.includes(meJ.id)), 'you come off every unfinished contest; the other three judges stay, and finished results are left alone');

  // ---- delete the test meet ----
  await h.goto(BASE + '/#/host/' + slug); await W(900); await h.click('[data-act=delTest]'); await W(300); await h.click('#modal [data-act=askYes]'); await W(900);
  ok(!(await api('contest', { c: slug })).d, 'a test meet can be deleted');

  console.log('errors:', errors.length ? errors.join(' | ') : 'none'); console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
