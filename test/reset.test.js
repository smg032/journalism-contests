// A password-reset link signs the person in, asks for a new password, and the new one works.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const B = 'http://localhost:5180';
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
  await pg.goto(B + '/#/signin'); await pg.waitForSelector('[data-act=forgot]');
  await pg.fill('input[name=email]', 'reset@test.org'); await pg.click('[data-act=forgot]');
  await pg.waitForTimeout(400); ok(/reset link is on its way/.test(await pg.textContent('body')), 'forgot password says a link was sent');
  await pg.goto(B + '/#access_token=test-user:reset@test.org&refresh_token=r:reset@test.org&expires_in=3600&type=recovery');
  await pg.waitForSelector('form[data-form=newPw]'); ok(true, 'reset link opens the new-password page');
  ok(!/access_token/.test(await pg.evaluate(() => location.href)), 'the link\'s token is removed from the address bar');
  ok(/reset@test\.org/.test(await pg.textContent('header')), 'signed in from the link');
  await pg.fill('input[name=pw]', 'brandnew123'); await pg.click('form[data-form=newPw] button');
  await pg.waitForTimeout(500); ok(/Password saved/.test(await pg.textContent('body')), 'new password saved');
  await pg.click('[data-act=signOut]'); await pg.goto(B + '/#/signin'); await pg.waitForSelector('form[data-form=signIn]');
  await pg.fill('input[name=email]', 'reset@test.org'); await pg.fill('input[name=pw]', 'brandnew123'); await pg.click('form[data-form=signIn] button.primary');
  await pg.waitForTimeout(600); ok(/reset@test\.org/.test(await pg.textContent('header')), 'signs in with the new password');
  await pg.goto(B + '/#error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
  await pg.waitForTimeout(500); ok(/expired/.test(await pg.textContent('body')), 'an expired link says so');
  console.log('errors:', errs.length ? errs.join(' | ') : 'none'); await br.close();
})();
