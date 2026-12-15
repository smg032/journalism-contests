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

  // ---- Student Work: the test meet adds sample portfolios and a yearbook ----
  await h.goto(BASE + '/#/schools/students'); await W(900); txt = await h.innerText('main');
  ok(/Sample: Ava Test/.test(txt) && /Sample: 2027 Yearbook/.test(txt), 'the test meet adds sample student portfolios and a yearbook');
  await h.fill('form[data-form=swAdd] input[name=name]', 'Mia Lopez'); await h.click('form[data-form=swAdd] button'); await W(900);
  await h.setInputFiles('.drop[data-drop=pfDrop] input[type=file]', [{ name: 'mia1.png', mimeType: 'image/png', buffer: png() }, { name: 'mia2.png', mimeType: 'image/png', buffer: png() }]); await W(2500);
  await h.fill('form[data-form=pfLink] input[name=url]', 'https://youtu.be/aqz-KE-bpKQ'); await h.fill('form[data-form=pfLink] input[name=title]', 'Mia\'s package'); await h.click('form[data-form=pfLink] button'); await W(800);
  ok((await h.$$('.lgrid .litem')).length === 3, 'a student portfolio holds uploaded photos and a link');

  // ---- your test school: Upload by Student, with pages cut from the yearbook ----
  await h.goto(BASE + '/#/c/' + slug + '/school'); await W(1200);
  ok(!!(await h.$('a.tile[href$="/student"]')) && !!(await h.$('a.tile[href$="/category"]')), 'your test school\'s page offers Upload by Student and Upload by Category');
  await h.click('a.tile[href$="/student"]'); await W(900);
  await h.fill('form[data-form=ctAddStudent] input[name=name]', 'Mia Lopez'); await h.click('form[data-form=ctAddStudent] button'); await W(1200);
  await h.click('a.person:has-text("Mia Lopez")'); await W(900);
  ok((await h.$$('.ptog')).length === 2, 'Mia\'s two photos are there to pick (the link fits no open contest here)');
  await h.click('.ptog >> nth=0'); await h.click('.ptog >> nth=1'); await W(300);
  for (let i = 0; i < 2; i++) { await (await h.$$('.scard select'))[i].selectOption({ label: 'Sports Action' }); await W(300); }
  await h.click('[data-act=bsPub]'); await W(900); await h.check('#modal input[name=lp] >> nth=0'); await h.click('[data-act=lpDone]'); await W(2500);
  ok((await h.$$('#modal .pg')).length === 12, 'the page picker shows all 12 yearbook pages');
  await h.click('#modal .pg[data-p="4"]'); await h.click('#modal .pg[data-p="5"]'); await h.click('[data-act=pgDone]'); await W(2500);
  ok((await h.$$('.scard')).length === 3 && /pp\. 4–5 spread/.test(await h.innerText('.scards')), 'pages 4 and 5 become one spread, saved to Mia\'s portfolio and picked');
  await (await h.$$('.scard select'))[2].selectOption({ label: 'Yearbook Spread (traditional)' }); await W(300);
  await h.click('[data-act=bsEnter]'); await W(2500);
  const mine = (await api('myContest', { c: slug })).d, sa = C.cats.find(c => c.name === 'Sports Action').id, yb = C.cats.find(c => c.name === 'Yearbook Spread (traditional)').id;
  const row = id => mine.reg.roster.find(r => r.cat === id && r.name === 'Mia Lopez'), w = id => mine.work[row(id).id] || {};
  ok(row(sa) && (w(sa).uploads || []).length === 2 && /SPA\d+/.test(await h.innerText('main')), 'Mia is entered in Sports Action with two photos (' + (row(sa) || {}).num + ')');
  const sp = (w(yb).uploads || [])[0], spUrl = sp && (await api('fileUrl', { c: slug, path: sp.path })).d.url, spBytes = spUrl && await (await fetch(BASE + spUrl)).arrayBuffer();
  const spDoc = spBytes && await PDFDocument.load(spBytes), sz = spDoc && spDoc.getPage(0).getSize();
  ok(spDoc && spDoc.getPageCount() === 1 && Math.round(sz.width) === 1224, 'the spread is a one-page PDF two pages wide (' + (sz ? Math.round(sz.width) + 'x' + Math.round(sz.height) : '') + ')');
  const lib = (await api('libLoad', {})).d, miaF = lib.folders.find(f => f.name === 'Mia Lopez');
  ok(lib.items.filter(i => i.folder === miaF.id).length === 4, 'Mia\'s portfolio holds her photos, the link and the spread (' + lib.items.filter(i => i.folder === miaF.id).length + ' pieces)');

  // ---- a portfolio entry from portfolio photos plus new ones (ATPI test meet), on a phone-size screen ----
  await h.setViewportSize({ width: 390, height: 844 });
  await h.goto(BASE + '/#/new'); await W(600); await h.click('.orgtabs [data-k=atpi]'); await W(300);
  await h.click('[data-act=seedTest]'); await W(2500);
  const aslug = h.url().split('/host/')[1], AC = (await api('contest', { c: aslug })).d;
  ok(await h.isVisible('select[data-chg=htabSel]') && !(await h.isVisible('nav.tabs')), 'on a phone, the manager\'s tabs become one menu');
  await h.goto(BASE + '/#/c/' + aslug + '/school/student'); await W(1200);
  await h.fill('form[data-form=ctAddStudent] input[name=name]', 'Sample: Ben Test'); await h.click('form[data-form=ctAddStudent] button'); await W(1200);
  await h.goto(BASE + '/#/c/' + aslug + '/school/student/' + encodeURIComponent('Sample: Ben Test')); await W(1200);
  const pics = await h.$$('.ptog[title$=".png"]'); for (let i = 0; i < 3; i++) { await (await h.$$('.ptog[title$=".png"]'))[i].click(); await W(250); }
  await h.setInputFiles('.drop[data-drop=bsDrop] input[type=file]', [{ name: 'p4.png', mimeType: 'image/png', buffer: png() }, { name: 'p5.png', mimeType: 'image/png', buffer: png() }]); await W(2000);
  const pcat = AC.cats.find(c => /^Portfolio/.test(c.name));
  const n = (await h.$$('.scard select')).length; for (let i = 0; i < n; i++) { await (await h.$$('.scard select'))[i].selectOption(pcat.id); await W(250); }
  ok(n === 5 && pics.length >= 3, 'five pieces picked: three from the portfolio, two new');
  await h.click('[data-act=bsLinkOpen]'); await W(300); await h.fill('form[data-form=bsLink] input[name=url]', 'https://youtu.be/aqz-KE-bpKQ'); await h.fill('form[data-form=bsLink] input[name=title]', 'Game recap'); await h.click('form[data-form=bsLink] button'); await W(1200);
  await (await h.$$('.scard select'))[5].selectOption({ label: 'News' }); await W(300);
  await h.click('[data-act=bsEnter]'); await W(3000);
  const am = (await api('myContest', { c: aslug })).d, nc = AC.cats.find(c => c.name === 'News').id;
  const prow = am.reg.roster.find(r => r.cat === pcat.id && r.name === 'Sample: Ben Test'), nrow = am.reg.roster.find(r => r.cat === nc && r.name === 'Sample: Ben Test');
  ok(prow && (am.work[prow.id].uploads || []).length === 5 && /5 of 5 pieces/.test(await h.innerText('main')), 'the five pieces become one portfolio entry');
  ok(nrow && (am.work[nrow.id].links || []).length === 1, 'the video link is entered in News');
  if (process.env.SHOTS) await h.screenshot({ path: process.env.SHOTS + '/phone_student.png', fullPage: true });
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
