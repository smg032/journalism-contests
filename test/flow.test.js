// The whole virtual meet in the browser: host setup, registration, numbers, invoice, timed contests, uploads.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const BASE = 'http://localhost:5180';
const shot = process.env.SHOTS || '/home/claude/meet/contest/test';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errors = [];
  const mk = async (w, h) => { const ctx = await b.newContext({ viewport: { width: w || 1360, height: h || 900 } }), pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
    pg.on('pageerror', e => errors.push('pageerror: ' + e.message)); pg.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await pg.route('**/fonts.*/**', r => r.abort()); await pg.addInitScript(() => { window.__TEST__ = 1; }); return pg; };
  let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'ok  ' : 'FAIL') + ' ' + m); };
  const clockTo = async iso => { const shift = Date.parse(iso) - Date.now(); await fetch(BASE + '/__clock?shift=' + shift); };
  await clockTo('2026-12-15T15:00:00Z');
  const W = (pg, ms) => pg.waitForTimeout(ms);
  const signUp = async (pg, name, email) => {
    await pg.goto(BASE + '/#/signin'); await W(pg, 500); await pg.click('[data-act=signMode]');
    await pg.fill('input[name=name]', name); await pg.fill('input[name=email]', email); await pg.fill('input[name=pw]', 'secret-pass-1'); await pg.click('form button.primary'); await W(pg, 900);
  };

  // ---- host ----
  const h = await mk();
  await signUp(h, 'Hana Host', 'host@test.example');
  await h.goto(BASE + '/#/new'); await W(h, 500);
  await h.fill('input[name=name]', 'Caney Creek Virtual Journalism Meet 2027'); await h.fill('input[name=hostName]', 'Caney Creek Student Media'); await h.click('form button.primary'); await W(h, 1200);
  ok(/#\/host\//.test(h.url()), 'new contest opens the host dashboard');
  let txt = await h.innerText('main');
  ok(/Friday/.test(txt) && /Monday/.test(txt), 'setup shows the weekday beside each date');
  const slug = h.url().split('/host/')[1];
  await h.fill('input[name=payTo]', 'Caney Creek High School'); await h.click('form[data-form=saveSetup] button.primary'); await W(h, 700);
  await h.click('[data-act=htab][data-k=cats]'); await W(h, 400);
  txt = await h.innerText('main'); const nrows = (await h.$$('table.cats tbody tr')).length; ok(nrows === 18 && /Headline Writing/.test(await h.innerHTML('table.cats')), 'template brings 18 contests: 5 writing, 4 design, 9 photo (' + nrows + ')');
  // prompts
  await h.click('[data-act=htab][data-k=prompts]'); await W(h, 400);
  await h.fill('[data-chg=ptext]', 'Cityville High School is in Central Texas.\n\nPrincipal Langston said tutorials end in January.'); await h.click('[data-act=promptSave]'); await W(h, 600);
  await h.click('[data-act=pcat][data-k=headline]'); await W(h, 300);
  await h.click('[data-act=storyAdd]'); await W(h, 300);
  await h.fill('[data-chg=storySpec]', 'Write a 1-line main headline counting 14-20 and a 2-line secondary headline with each line counting 18-24'); await h.press('[data-chg=storySpec]', 'Tab'); await W(h, 300);
  ok((await h.$$('.specs .chip')).length === 3, 'pasting the UIL assignment creates three lines with their counts');
  await h.fill('[data-chg=storyText]', 'Junior Rowan All helped rescue a stranded beluga whale calf on Saturday.'); await h.press('[data-chg=storyText]', 'Tab');
  await h.click('[data-act=storyAdd]'); await W(h, 300);
  await h.fill('.story[data-i="1"] [data-chg=storySpec]', 'Write a 2-line headline with each line counting 26-32'); await h.press('.story[data-i="1"] [data-chg=storySpec]', 'Tab'); await W(h, 300);
  await h.fill('.story[data-i="1"] [data-chg=storyText]', 'The robotics team won first place at the Metro Region Qualifier.'); await h.press('.story[data-i="1"] [data-chg=storyText]', 'Tab');
  await h.click('[data-act=promptSave]'); await W(h, 600);
  await h.click('[data-act=pcat][data-k=copy]'); await W(h, 300);
  await h.fill('textarea[name=p1]', 'There are {less|fewer*} than 50 students in the class.\nShe ran a {5K*|5k|5-K} last weekend.'); await h.press('textarea[name=p1]', 'Tab'); await W(h, 300);
  await h.fill('textarea[name=p2]', 'The principle at Cityville Highschool announced the winner of the art contest. She said she was Grateful to see so many entries.');
  await h.fill('textarea[name=key2]', 'principal; High School; grateful'); await h.press('textarea[name=key2]', 'Tab');
  await h.fill('textarea[name=p3]', 'Senior student Alyssa MacGregor admitted she enjoys recording in class when she is bored.'); await h.press('textarea[name=p3]', 'Tab');
  await h.click('[data-act=promptSave]'); await W(h, 600);
  ok(/2 questions, 0 without/.test(await h.innerText('main')), 'copy editing Part 1 reads the starred answers');

  // ---- a draft until the manager publishes ----
  ok(/Draft\./.test(await h.innerText('main')) && !!(await h.$('[data-act=pubOn]')), 'a new contest is a draft, with a Publish button');
  const peek = await mk(); await peek.goto(BASE + '/#/c/' + slug); await W(peek, 900);
  ok(/isn't published yet/.test(await peek.innerText('main')), 'nobody else can open a draft');
  await peek.goto(BASE + '/#/'); await W(peek, 800); ok(!/Caney Creek/.test(await peek.innerText('main')) && /Host a Contest/.test(await peek.innerText('main')), 'a draft isn\'t on the front page, which has a Host a Contest button');
  await h.click('[data-act=pubOn]'); await W(h, 400); await h.click('#modal [data-act=askYes]'); await W(h, 1000);
  ok(/Live/.test(await h.innerText('main')) && !(await h.$('[data-act=pubOn]')), 'Publish makes it live');
  await peek.reload(); await W(peek, 900); ok(/Caney Creek/.test(await peek.innerText('main')), 'once published, it\'s on the front page');

  // ---- adviser registers ----
  const a = await mk();
  await signUp(a, 'Ava Adviser', 'ava@school.example');
  await a.goto(BASE + '/#/c/' + slug); await W(a, 700);
  ok(/Register your school/.test(await a.innerText('main')), 'contest page invites schools to register');
  await a.click('text=Register your school'); await W(a, 800);
  await a.fill('input[name=school]', 'Sabine High School'); await a.selectOption('select[name=conf]', '3A'); await a.fill('input[name=phone]', '903-555-0100');
  await a.fill('input[name=billName]', 'Pam Finance'); await a.fill('input[name=billEmail]', 'pam@school.example');
  await a.click('form[data-form=regSchool] button.primary'); await W(a, 600);
  await a.fill('input[name=newNames]', 'Gabriela Resendiz, Faith Nelson, Natalie Dillingham, Daisy Perkins, Nikki Dumas');
  await a.click('form[data-form=register] button.primary'); await W(a, 1800);
  ok(/5 students competing/.test(await a.innerText('main')), 'registering takes the school, then the students competing');
  const timed = async (cat, names) => { await a.goto(BASE + '/#/c/' + slug + '/school/category/' + cat); await W(a, 900); for (const n of names) await a.check(`input[name=who][value="${n}"]`); await a.click('form[data-form=bcTimed] button'); await W(a, 1200); };
  await timed('news', ['Gabriela Resendiz', 'Faith Nelson']); await timed('headline', ['Natalie Dillingham']); await timed('copy', ['Daisy Perkins']);
  await timed('sports-action', ['Nikki Dumas']);
  ok(/Enter students now, add their work later/.test(await a.innerText('main')) || /SPA001/.test(await a.innerText('main')), 'before the window, a photo contest takes students now and work later');
  await a.goto(BASE + '/#/c/' + slug + '/school/entries'); await W(a, 900); txt = await a.innerText('main');
  ok(/N001/.test(txt) && /N002/.test(txt) && /H001/.test(txt) && /C001/.test(txt) && /SPA001/.test(txt), 'contestant numbers assigned with each contest\'s prefix');
  await a.goto(BASE + '/#/c/' + slug + '/school/pay'); await W(a, 900);
  ok(/\$40/.test(await a.innerText('main')), 'invoice: four timed entries at $10 = $40 (photos billed as they are entered)');

  // second school gets the next numbers
  const a2 = await mk(); await signUp(a2, 'Wes Willis', 'wes@willis.example');
  await a2.goto(BASE + '/#/c/' + slug + '/school'); await W(a2, 800);
  await a2.fill('input[name=school]', 'Willis High School'); await a2.click('form[data-form=regSchool] button.primary'); await W(a2, 500);
  await a2.fill('input[name=newNames]', 'Sarah Adam'); await a2.click('form[data-form=register] button.primary'); await W(a2, 1500);
  await a2.goto(BASE + '/#/c/' + slug + '/school/category/news'); await W(a2, 900); await a2.check('input[name=who][value="Sarah Adam"]'); await a2.click('form[data-form=bcTimed] button'); await W(a2, 1200);
  ok(/N003/.test(await a2.innerText('main')), 'numbers keep running across schools (N003)');

  // ---- the window opens ----
  await clockTo('2027-01-26T16:00:00Z');
  await a.goto(BASE + '/?x=1#/c/' + slug + '/school'); await W(a, 1200);
  txt = await a.innerText('main');
  ok(/contest window is open/i.test(txt) && (await a.$$('a.tile')).length >= 5, 'the school page is a set of big buttons, and says the window is open');
  await a.click('a.tile[href$="/timed"]'); await W(a, 900);
  ok(/Timed contests on the site/.test(await a.innerText('main')), 'Timed contests opens its own page');
  await a.click('.tcat[data-cat=headline] [data-act=startSession]'); await W(a, 1000);
  const code = (await a.innerText('.tcat[data-cat=headline] .session .code b')).trim();
  ok(/^[A-Z2-9]{6}$/.test(code), 'starting a session shows a six-character join code: ' + code);

  // ---- a student writes headlines ----
  const s = await mk(1360, 860);
  await s.goto(BASE + '/go/' + code); await W(s, 700);
  ok(/#\/go\//.test(s.url()) && (await s.inputValue('.codein')) === code, '/go/CODE opens the join page with the code filled in');
  await s.click('form[data-form=joinCode] button.primary'); await W(s, 700);
  await s.click('text=Natalie Dillingham'); await W(s, 1200);
  ok(/Headline Writing/.test(await s.innerText('.sbar')) && /H001/.test(await s.innerText('.sbar')), 'student sees the contest and their number, not their name');
  const lines = await s.$$('.hrow input');
  await lines[0].fill('Whale of a rescue'); await lines[1].fill('Junior helps rescue'); await lines[2].fill('stranded beluga whale calf'); await W(s, 300);
  txt = await s.innerText('.heads');
  ok(/17 · in range/.test(txt) && /19 · in range/.test(txt) && /26 · 2 over/.test(txt), 'live counts: 17 and 19 in range, 26 is 2 over');
  const saved = await s.waitForFunction(() => /Saved/.test((document.querySelector('#savestate') || {}).innerText || ''), null, { timeout: 9000 }).then(() => true, () => false);
  ok(saved, 'work autosaves');
  await s.screenshot({ path: shot + '/headline.png' });
  await s.click('[data-act=story][data-k="1"]'); await W(s, 400);
  ok((await s.$$('.hrow input')).length === 2 && (await s.inputValue('.hrow input')) === '', 'story 2 has its own two lines');
  await s.click('[data-act=story][data-k="0"]'); await W(s, 300);
  ok((await s.inputValue('.hrow input')) === 'Whale of a rescue', 'going back keeps story 1\'s headlines');

  // ---- copy editing with marks ----
  await a.click('.tcat[data-cat=copy] [data-act=startSession]'); await W(a, 1000);
  const code2 = (await a.innerText('.tcat[data-cat=copy] .session .code b')).trim();
  const c = await mk(1360, 900);
  await c.goto(BASE + '/#/go'); await W(c, 500); await c.fill('.codein', code2); await c.click('form button.primary'); await W(c, 600); await c.click('text=Daisy Perkins'); await W(c, 1200);
  ok((await c.$$('.p1 li')).length === 2, 'Part 1 shows two questions');
  const p1 = await c.evaluate(() => JSON.stringify(window.__c.STU.data.prompt.parts.p1));
  ok(!/key/.test(p1), 'the answer key never reaches the student');
  await c.click('.p1 li:first-child label.choice:nth-of-type(2) input'); await W(c, 200);
  await c.click('[data-act=cpart][data-k="2"]'); await W(c, 500);
  ok((await c.$$('.sym')).length === 11 && !(await c.innerText('.ptools')).match(/caret|delete|capital/i), 'eleven proofreading marks, no labels');
  const box = await c.$('#paper').then(e => e.boundingBox());
  await c.mouse.move(box.x + 90, box.y + 60); await c.mouse.down(); await c.mouse.move(box.x + 140, box.y + 62, { steps: 6 }); await c.mouse.move(box.x + 170, box.y + 61, { steps: 4 }); await c.mouse.up();
  await (await c.$$('.sym'))[2].click(); await W(c, 200); await c.mouse.click(box.x + 300, box.y + 80);
  await c.click('[data-act=tool][data-k=text]'); await c.mouse.click(box.x + 95, box.y + 40); await W(c, 200); await c.keyboard.type('principal'); await c.keyboard.press('Enter'); await W(c, 300);
  const m = await c.evaluate(() => window.__c.STU.data.data.p2);
  ok(m.strokes.length === 1 && m.stamps.length === 1 && m.texts.length === 1 && m.texts[0].t === 'principal', 'pen stroke, a proofreading mark and a red text box recorded');
  ok(await c.evaluate(() => getComputedStyle(document.querySelector('.marks .ink')).stroke) === 'rgb(208, 2, 27)', 'marks draw in red');
  await c.screenshot({ path: shot + '/copyedit.png' });
  await c.click('[data-act=undo]'); await W(c, 200);
  ok((await c.evaluate(() => window.__c.STU.data.data.p2.texts.length)) === 0, 'Undo removes the last mark');
  await W(c, 3000);

  // ---- photo upload with rule checks ----
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DAwMDAAAAJ/wH/Ut5U7wAAAABJRU5ErkJggg==', 'base64');
  await a.goto(BASE + '/#/c/' + slug + '/school/category/sports-action'); await W(a, 1000);
  await a.setInputFiles('.drop[data-drop=bcDrop] input[type=file]', { name: 'action.png', mimeType: 'image/png', buffer: png }); await W(a, 1800);
  await a.selectOption('.scard select[data-chg=bcWho]', 'Nikki Dumas'); await W(a, 300); await a.fill('[data-inp=bcCap]', 'Nikki Dumas runs.'); await W(a, 200);
  txt = await a.innerText('.scards');
  ok(/No capture date/.test(txt) && /full story/.test(txt), 'the rule checks flag a missing capture date and a short caption before entering');
  await a.click('[data-act=bcEnter]'); await W(a, 1800);
  txt = await a.innerText('main');
  ok(/SPA001/.test(txt) && /action\.png/.test(txt) && /No capture date/.test(txt), 'entered by category: Nikki is SPA001, with the flag kept on the entry');
  await a.goto(BASE + '/#/c/' + slug + '/school/pay'); await W(a, 900);
  ok(/\$45/.test(await a.innerText('main')), 'invoice adds the photo: $45');
  await a.setInputFiles('input[data-chg=proofFile]', { name: 'po.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }); await W(a, 1500);
  ok(/Proof of payment received/.test(await a.innerText('main')), 'proof of payment upload sets the status');

  // ---- host sees it all ----
  await h.reload(); await W(h, 1000); await h.click('[data-act=htab][data-k=schools]'); await W(h, 500);
  txt = await h.innerText('main');
  ok(/Sabine High School/.test(txt) && /Willis High School/.test(txt) && /\$55/.test(txt), 'host: two schools, $55 billed');
  ok((await h.inputValue('select[data-chg=payStatus]')) === 'proof', 'host sees proof received');
  await h.click('[data-act=htab][data-k=entries]'); await h.selectOption('select[data-chg=ecat]', 'headline'); await W(h, 400);
  ok(/Writing/.test(await h.innerText('main')), 'host sees the headline entry in progress');

  // ---- time runs out ----
  await clockTo('2027-01-26T16:40:00Z'); await W(s, 16500);
  ok(/Turned in/.test(await s.innerText('main')), 'when time is up, the entry turns itself in');
  const late = await s.evaluate(async () => { try { await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'studentSave', p: Object.assign({ data: { heads: [['late']] } }, JSON.parse(localStorage.getItem('deadline.v1.stu'))) }) }).then(r => r.json()).then(j => { throw new Error(j.error || 'saved'); }); } catch (e) { return e.message; } });
  ok(/already turned in|Time is up/.test(late), 'saves after time are refused: ' + late);
  await h.reload(); await W(h, 900); await h.click('[data-act=htab][data-k=entries]'); await h.selectOption('select[data-chg=ecat]', 'headline'); await W(h, 400);
  ok(/Turned in/.test(await h.innerText('main')), 'host sees it turned in');

  await clockTo('2026-12-15T15:00:00Z');
  console.log(errors.length ? 'errors:\n' + errors.join('\n') : 'errors: none');
  console.log(fails ? fails + ' FAILED' : 'all passed');
  await b.close(); process.exit(fails || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
