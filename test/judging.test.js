// Judging end to end: sign-ups with school ties, agreement, conflict-free assignment, blind screening, a tiebreaker,
// finals, comments and photo pins, approval, release, public results and the adviser's feedback. Then a UIL-style ranking.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:5180';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } }), pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => errors.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|Failed to load resource|youtube|ERR_/.test(m.text())) errors.push('console: ' + m.text()); });
    await pg.route('**/fonts.*/**', r => r.abort()); await pg.route('**/*youtube*/**', r => r.abort()); await pg.addInitScript(() => { window.__TEST__ = 1; }); return pg; };
  let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
  await fetch(BASE + '/__clock?shift=' + (Date.parse('2026-12-15T15:00:00Z') - Date.now()));
  const W = (pg, ms) => pg.waitForTimeout(ms);
  const signUp = async (pg, name, email) => {
    await pg.goto(BASE + '/#/signin'); await W(pg, 500); await pg.click('[data-act=signMode]');
    await pg.fill('input[name=name]', name); await pg.fill('input[name=email]', email); await pg.fill('input[name=pw]', 'secret-pass-1'); await pg.click('form button.primary'); await W(pg, 900);
  };
  const api = (pg, action, p) => pg.evaluate(([a, q]) => window.__c.Api.call(a, q).then(d => ({ d }), e => ({ e: e.message })), [action, p]);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAJ/wH/Ut5U7wAAAABJRU5ErkJggg==', 'base64');

  // ---- host sets up an ATPI-style contest ----
  const h = await mk(); await signUp(h, 'Hal Host', 'hal@host.example');
  const made = (await api(h, 'createContest', { template: 'atpi-fall', name: 'Fall Photo 2027' })).d, slug = made.slug;
  let cfg = (await api(h, 'hostLoad', { c: slug })).d.config; Object.assign(cfg.dates, { regDeadline: '2027-01-10', windowStart: '2026-12-01', windowEnd: '2027-01-15' });
  cfg.cats = cfg.cats.filter(c => ['Sports Action', 'News'].includes(c.name)); await api(h, 'saveConfig', { c: made.id, config: cfg }); await api(h, 'publishContest', { c: made.id, on: true });
  await api(h, 'judgingSave', { c: made.id, settings: { library: ['Strong peak action', 'Watch the background'], feedback: 'with-results' } });

  // ---- two schools enter photos ----
  const sa = (await api(h, 'contest', { c: slug })).d.cats.find(c => c.name === 'Sports Action').id;
  const school = async (name, email, sch, rowName) => {
    const pg = await mk(); await signUp(pg, name, email);
    await pg.goto(BASE + '/#/c/' + slug + '/school'); await W(pg, 800);
    const r = await api(pg, 'saveReg', { c: made.id, reg: { school: sch, adviser: name, email, conf: 'Texas school', roster: [{ id: 'r' + sch.slice(0, 4).toLowerCase() + 'sa01', cat: sa, name: rowName, div: 'Advanced' }] } });
    await pg.goto(BASE + '/#/c/' + slug + '/school/entries'); await W(pg, 900); return { pg, reg: r.d, row: r.d.roster[0].id };
  };
  const A = await school('Ann Adviser', 'ann@a.example', 'Austin High', 'Jo Diaz'), B = await school('Bob Adviser', 'bob@b.example', 'Bowie High', 'Kim Lee');
  for (let i = 1; i <= 2; i++) { await A.pg.evaluate(() => document.querySelectorAll('details.uadd').forEach(d => { d.open = true; })); await A.pg.setInputFiles(`input[data-chg=entryFile][data-row=${A.row}]`, { name: 'jo' + i + '.png', mimeType: 'image/png', buffer: png }); await W(A.pg, 1200); }
  await B.pg.evaluate(() => document.querySelectorAll('details.uadd').forEach(d => { d.open = true; })); await B.pg.setInputFiles(`input[data-chg=entryFile][data-row=${B.row}]`, { name: 'kim.png', mimeType: 'image/png', buffer: png }); await W(B.pg, 1200);

  // ---- agreement ----
  await h.goto(BASE + '/#/host/' + slug); await W(h, 700); await h.click('[data-act=htab][data-k=judges]'); await W(h, 900);
  ok(/Send judges this sign-up link/.test(await h.innerText('main')), 'host sees the judge sign-up link');
  await h.setInputFiles('input[data-chg=agrFile]', { name: 'Judge agreement.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 agreement') }); await W(h, 1400);
  ok(/Judge agreement\.pdf/.test(await h.innerText('main')), 'host uploads the judge agreement');

  // ---- judges sign up; one is tied to Austin High ----
  const judge = async (name, email, tieTo) => {
    const pg = await mk(); await signUp(pg, name, email); await pg.goto(BASE + '/#/c/' + slug + '/judge'); await W(pg, 900);
    if (tieTo) await pg.check(`input[name=affil][value="${tieTo}"]`);
    await pg.check('input[name=agree]'); await pg.click('form[data-form=judgeSignup] button.primary'); await W(pg, 900); return pg;
  };
  const X = await judge('Xena Tied', 'x@j.example', A.reg.id), Y = await judge('Yuri Judge', 'y@j.example'), Z = await judge('Zoe Judge', 'z@j.example');
  ok(/will approve you/.test(await Y.innerText('main')), 'a new judge waits for approval');
  ok(/Download Judge agreement\.pdf/.test(await Y.innerText('main')), 'judges can download the agreement');
  await Y.setInputFiles('input[data-chg=jSigned]', { name: 'signed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 signed') }); await W(Y, 1400);
  ok(/Signed copy received/.test(await Y.innerText('main')), 'a judge uploads the signed agreement');
  await h.click('[data-act=htab][data-k=judges]'); await W(h, 900);
  for (let k = 0; k < 3; k++) { await h.click('[data-act=jApprove] >> nth=0'); await W(h, 700); }
  let txt = await h.innerText('main');
  ok(/3 judges/.test(txt) && /Austin High/.test(txt) && /Signed/.test(txt), 'host approves three judges and sees the tie and the signed agreement');
  await h.click('[data-act=jAuto]'); await W(h, 1000); if (process.env.SHOTS) await h.screenshot({ path: process.env.SHOTS + '/j_host.png', fullPage: true });
  let G = (await api(h, 'judgingLoad', { c: made.id })).d, gc = G.cats.find(c => c.id === sa), byName = n => G.judges.find(j => j.name === n).id;
  ok(gc.need === 2 && gc.uncovered === 0 && gc.judges.length === 2 && !gc.judges.includes(byName('Xena Tied')), 'auto-assign covers every photo with two judges and skips the tied judge (' + gc.judges.map(id => G.judges.find(j => j.id === id).name).join(', ') + ')');
  await api(h, 'assignSet', { c: made.id, cat: sa, judges: gc.judges.concat(byName('Xena Tied')) });
  // ---- assigned is not released: judges see nothing until the manager releases ----
  await Y.goto(BASE + '/#/c/' + slug + '/judge'); await Y.reload(); await W(Y, 900);
  const yt = await Y.innerText('main'), ylink = await Y.$('main a[href*="/judge/"]');
  ok(/Entries open when the contest manager releases them/.test(yt) && !ylink, 'an assigned judge sees the contest but no link to entries yet'); if (fails) console.log(yt.slice(0, 500));
  await Y.goto(BASE + '/#/c/' + slug + '/judge/' + sa); await W(Y, 900);
  ok(/hasn't released its entries/.test(await Y.innerText('main')) && !(await Y.$('.jitem')), 'opening it directly shows no entries');
  const early = await api(Y, 'judgeCat', { c: slug, cat: sa }), earlyMark = await api(Y, 'judgeMark', { c: slug, cat: sa, row: 'x', mark: { thumb: 1 } });
  ok(early.d.waiting && !early.d.entries.length && /hasn't released/.test(earlyMark.e || ''), 'the server sends no entries and refuses marks before release');
  await h.click('[data-act=htab][data-k=judges]'); await W(h, 900);
  ok(/0 of 1 assigned released/.test(await h.innerText('main')), 'the manager sees nothing released yet');
  await h.click(`[data-act=jRelease][data-cat="${sa}"][data-on="1"]`); await W(h, 900);
  ok(/Released to judges/.test(await h.innerText('main')), 'the manager releases Sports Action to judges');
  await X.goto(BASE + '/#/c/' + slug + '/judge/' + sa); await W(X, 1000);
  ok((await X.$$('.jitem')).length === 1 && !/Austin|Bowie|Jo Diaz|Kim Lee/.test(await X.innerText('main')), 'the tied judge sees only the other school\'s photo, by number only');
  await api(h, 'assignSet', { c: made.id, cat: sa, judges: gc.judges });

  // ---- screening: thumbs up or down ----
  await Y.goto(BASE + '/#/c/' + slug + '/judge/' + sa); await Y.reload(); await W(Y, 1000);
  ok((await Y.$$('.jitem')).length === 3 && /SA001-1/.test(await Y.innerText('.jlist')), 'each of the three photos is its own entry (SA001-1, SA001-2, SA002)');
  ok(!/Austin|Bowie|Jo Diaz|Kim Lee|jo1\.png/.test(await Y.innerText('main')), 'blind: no names, schools or file names on the judging screen');
  ok(!!(await Y.$('.pinwrap img')), 'the photo shows in the judging screen');
  await Y.keyboard.press('u'); await W(Y, 500); await Y.keyboard.press('d'); await W(Y, 500); await Y.keyboard.press('u'); await W(Y, 900);
  ok(/3 of 3 decided/.test(await Y.innerText('main')), 'keyboard U and D decide and move on');
  await Z.goto(BASE + '/#/c/' + slug + '/judge/' + sa); await W(Z, 1000);
  for (let k = 0; k < 3; k++) { await Z.click('[data-act=jThumb][data-k="1"]'); await W(Z, 600); }
  await Z.click('[data-act=jSubmit]'); await W(Z, 900);
  ok(/Turned in/.test(await Z.innerText('main')), 'a judge turns in the screening');
  await h.click('[data-act=htab][data-k=results]'); await W(h, 1000);
  txt = await h.innerText('main');
  ok(/2 advancing, 1 split/.test(txt) && /Split/.test(txt), 'results show two advancing and one split');
  // a tiebreaker sees only the split
  const tw = await mk(); await signUp(tw, 'Walt Tiebreak', 'w@j.example');
  await api(h, 'judgeAdd', { c: made.id, email: 'w@j.example', name: 'Walt Tiebreak' }); G = (await api(h, 'judgingLoad', { c: made.id })).d;
  await api(h, 'assignSet', { c: made.id, cat: sa, tiebreak: [G.judges.find(j => j.name === 'Walt Tiebreak').id] });
  await tw.goto(BASE + '/#/c/' + slug + '/judge/' + sa); await W(tw, 1000);
  ok((await tw.$$('.jitem')).length === 1 && /tiebreaker/.test(await tw.innerText('main')), 'the tiebreaker sees only the split photo');
  await tw.click('[data-act=jThumb][data-k="-1"]'); await W(tw, 800);
  await h.click('[data-act=htab][data-k=results]'); await W(h, 1000);
  ok(/2 advancing, 0 split/.test(await h.innerText('main')), 'the tiebreak settles it');
  await h.click('[data-act=rFinals]'); await W(h, 1000);
  ok(/Finals: 2 entries/.test(await h.innerText('main')), 'the two advancing photos go to the finals');

  // ---- finals: places, comments, a pin ----
  await Y.reload(); await W(Y, 1200); await Z.reload(); await W(Z, 1200);
  ok((await Y.$$('.jitem')).length === 2 && /finals/.test(await Y.innerText('h1')), 'judges now see only the finalists');
  const lvl = async (pg, i, v) => { await pg.click(`[data-act=jGo][data-k="${i}"]`); await W(pg, 400); await pg.selectOption('[data-chg=jLevel]', v); await W(pg, 600); };
  await lvl(Y, 0, '1'); await lvl(Y, 1, '0');
  await Y.click('[data-act=jGo][data-k="0"]'); await W(Y, 400);
  await Y.click('[data-act=libAdd][data-k="0"]'); await W(Y, 300); await Y.type('#jcomment', 'nice timing.'); await W(Y, 300);
  const box = await (await Y.$('.pinwrap')).boundingBox(); await Y.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5); await W(Y, 500);
  await Y.fill('[data-inp=pinText]', 'Crop tighter here'); await W(Y, 1200);
  await Y.reload(); await W(Y, 1200);
  if (process.env.SHOTS) await Y.screenshot({ path: process.env.SHOTS + '/j_judge.png', fullPage: true });
  ok((await Y.inputValue('#jcomment')).startsWith('Strong peak action') && (await Y.$$('.pin')).length === 1, 'the library comment, typed comment and photo pin are saved');
  await lvl(Z, 0, '4'); await lvl(Z, 1, '0');
  await Y.click('[data-act=jSubmit]'); await W(Y, 900);
  await h.click('[data-act=htab][data-k=results]'); await W(h, 1000);
  const proposed = await h.$$eval('select.award', els => els.map(e => e.selectedOptions[0].textContent));
  if (process.env.SHOTS) await h.screenshot({ path: process.env.SHOTS + '/j_results.png', fullPage: true });
  ok(proposed.join() === '1st,2nd', 'proposed awards from both judges: ' + proposed.join(', '));
  await h.click('[data-act=rApprove]'); await W(h, 900);
  ok(/Approved/.test(await h.innerText('main')), 'host approves the results');
  const late = await api(Z, 'judgeMark', { c: slug, cat: sa, row: 'x', mark: {} });
  ok(/final/.test(late.e || ''), 'judges can\'t change marks once results are final');
  await h.check('[data-chg=rRelease]'); await W(h, 800);

  // ---- results are public; the adviser reads the comments ----
  const pub = await mk(); await pub.goto(BASE + '/#/c/' + slug + '/results'); await W(pub, 1000);
  txt = await pub.innerText('main');
  ok(/1st/.test(txt) && /Kim Lee/.test(txt) && /Bowie High/.test(txt) && /2nd/.test(txt) && /Jo Diaz/.test(txt) && (await pub.$$('.gallery img')).length === 2, 'public results list the winners with a gallery'); if (fails) console.log(txt.slice(0, 600), (await pub.$$('.gallery img')).length);
  await A.pg.goto(BASE + '/#/c/' + slug + '/school/results'); await W(A.pg, 1200); txt = await A.pg.innerText('#results');
  ok(/2nd/.test(txt) && /Strong peak action nice timing/.test(txt) && /Crop tighter here/.test(txt) && !/Yuri/.test(txt), 'the adviser sees the award and the comments, signed only "Judge A/B"'); if (fails) console.log(txt.slice(0, 800));

  // ---- a UIL-style ranking with three judges ----
  // the virtual UIL meet, with the manager choosing UIL-style ranking (three judges rank the top six, no ties)
  const uil = (await api(h, 'createContest', { template: 'virtual', name: 'UIL Check' })).d;
  let ucfg = (await api(h, 'hostLoad', { c: uil.slug })).d.config; const news = ucfg.cats.find(c => c.name === 'News Writing').id;
  ucfg.awards = Object.assign({}, ucfg.awards, { method: 'rank', levels: ['1st', '2nd', '3rd', '4th', '5th', '6th'] }); ucfg.payGate = false; await api(h, 'saveConfig', { c: uil.id, config: ucfg });
  await api(h, 'publishContest', { c: uil.id, on: true }); ucfg = (await api(h, 'hostLoad', { c: uil.slug })).d.config;
  await api(A.pg, 'saveReg', { c: uil.id, reg: { school: 'Austin High', adviser: 'Ann', email: 'ann@a.example', roster: [{ cat: news, name: 'A1' }, { cat: news, name: 'A2' }] } });
  await api(B.pg, 'saveReg', { c: uil.id, reg: { school: 'Bowie High', adviser: 'Bob', email: 'bob@b.example', roster: [{ cat: news, name: 'B1' }, { cat: news, name: 'B2' }] } });
  const jp = [Y, Z, tw]; for (const pg of jp) await api(pg, 'judgeSignup', { c: uil.id, judge: { name: 'J', agree: true } });
  G = (await api(h, 'judgingLoad', { c: uil.id })).d; for (const j of G.judges) await api(h, 'judgeSet', { c: uil.id, id: j.id, patch: { status: 'approved' } });
  const au = (await api(h, 'autoAssign', { c: uil.id })).d; G = (await api(h, 'judgingLoad', { c: uil.id })).d;
  ok(G.cats.find(c => c.id === news).judges.length === 3 && !au.short.length, 'UIL ranking gets three judges per paper');
  const rel = (await api(h, 'releaseToJudges', { c: uil.id, cats: 'all', on: true })).d;
  ok(rel.changed === 1 && rel.judges === 3, 'Release all releases every assigned contest to its judges');
  const q = (await api(Y, 'judgeCat', { c: uil.slug, cat: news })).d.entries.map(e => e.row);
  const order = [[1, 2, 3, 4], [2, 1, 3, 4], [1, 3, 2, 4]];
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) await api(jp[k], 'judgeMark', { c: uil.slug, cat: news, row: q[i], mark: { rank: order[k][i] <= 6 ? order[k][i] : 0 } });
  const dup = await api(Y, 'judgeMark', { c: uil.slug, cat: news, row: q[1], mark: { rank: 1 } });
  const tie = await api(Y, 'judgeSubmit', { c: uil.slug, cat: news });
  ok(/exactly one entry/.test(tie.e || ''), 'a judge can\'t turn in tied ranks: ' + tie.e);
  await api(Y, 'judgeMark', { c: uil.slug, cat: news, row: q[1], mark: { rank: 2 } });
  const RR = (await api(h, 'resultsLoad', { c: uil.id, cat: news })).d;
  ok(RR.results.map(o => o.proposed).join() === '0,1,2,3' && RR.results[0].row === q[0] && RR.results[0].sum === 4, 'rank totals decide the order (lowest total wins): ' + RR.results.map(o => o.sum).join(', '));
  // ---- a judge doesn't follow through: reassign their work, keeping their decisions as a head start ----
  const rr = await mk(); await signUp(rr, 'Rita Reserve', 'rita@j.example'); await api(rr, 'judgeSignup', { c: uil.id, judge: { name: 'Rita Reserve', agree: true } });
  G = (await api(h, 'judgingLoad', { c: uil.id })).d; const rita = G.judges.find(j => j.name === 'Rita Reserve'), yid = G.judges.find(j => j.email === 'y@j.example').id;
  await api(h, 'judgeSet', { c: uil.id, id: rita.id, patch: { status: 'approved' } });
  await h.goto(BASE + '/#/host/' + uil.slug); await W(h, 900); await h.click('[data-act=htab][data-k=judges]'); await W(h, 900);
  await h.click(`[data-act=jMove][data-id="${yid}"][data-cat="${news}"]`); await W(h, 500);
  ok(/Reassign/.test(await h.innerText('#modal')) && (await h.inputValue(`#modal select[name="to_${news}"]`)) === rita.id, 'Reassign suggests the free judge');
  await h.click('#modal button.primary'); await W(h, 1200);
  G = (await api(h, 'judgingLoad', { c: uil.id })).d; const nc = G.cats.find(c => c.id === news);
  ok(nc.judges.includes(rita.id) && !nc.judges.includes(yid) && nc.sub[rita.id].done === 4, 'the new judge takes over with the old judge\'s 4 decisions carried over');
  const gone = await api(Y, 'judgeCat', { c: uil.slug, cat: news });
  ok(/aren't judging/.test(gone.e || ''), 'the old judge no longer sees the contest');
  const RR2 = (await api(h, 'resultsLoad', { c: uil.id, cat: news })).d;
  ok(RR2.results.map(o => o.sum).join() === RR.results.map(o => o.sum).join(), 'results are unchanged by the hand-off');
  await api(h, 'assignSet', { c: uil.id, cat: news, deadline: '2026-12-01' });
  const closed = await api(Z, 'judgeMark', { c: uil.slug, cat: news, row: q[0], mark: { rank: 1 } });
  ok(/closed on/.test(closed.e || ''), 'after the deadline judges can\'t change marks');

  console.log('errors:', errors.length ? errors.join(' | ') : 'none'); console.log(fails ? fails + ' failed' : 'all passed');
  await b.close(); process.exit(fails ? 1 : 0);
})();
