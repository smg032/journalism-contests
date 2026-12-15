/* Builds the journalism contest site into ./project (what Vercel deploys). */
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = (f, s) => { const p = path.join(__dirname, 'project', f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
const logic = R('src/logic.js');
const names = /module\.exports = \{([^}]+)\}/.exec(logic)[1];
const order = ['base.js', 'app.js', 'host.js', 'adviser.js', 'library.js', 'school.js', 'student.js', 'judge.js', 'site.js'];
const tpl = R('src/templates.js'), tnames = /module\.exports = \{([^}]+)\}/.exec(tpl)[1];
const client = '/* ===== logic.js ===== */\n' + logic.replace(/^if \(typeof module.*$/m, '') + `\nconst L = {${names}};\n`
  + '/* ===== templates.js ===== */\n' + tpl.replace(/^if \(typeof module.*$/m, '') + `\nconst T = {${tnames}};\n`
  + order.map(f => `/* ===== ${f} ===== */\n` + R('src/' + f)).join('\n')
  + `\nif (/^\\/go/.test(location.pathname) && !location.hash) location.hash = '#/go' + (location.pathname.split('/')[2] ? '/' + location.pathname.split('/')[2] : '');\nAuth.fromHash(); Auth.conf().then(c => { S.site = c.site || S.site; document.title = S.site; }).catch(() => {}); render();\nif (window.__TEST__) window.__c = { S, STU, L, T, Api, render, uploadFile };`;
const html = R('src/template.html').replace('/*STYLES*/', () => R('src/styles.css')).replace('/*SCRIPTS*/', () => client);
out('index.html', html);
out('lib/logic.js', logic);
out('lib/templates.js', tpl);
for (const f of fs.readdirSync(path.join(__dirname, 'vendor'))) { const b = fs.readFileSync(path.join(__dirname, 'vendor', f)); fs.mkdirSync(path.join(__dirname, 'project/vendor'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'project/vendor', f), b); }
fs.writeFileSync(path.join(__dirname, 'project/lib/pdf-lib.min.js'), fs.readFileSync(path.join(__dirname, 'vendor/pdf-lib.min.js')));
out('lib/store.js', R('lib/store.js'));
out('api/index.js', R('src-server/api.js'));
out('package.json', JSON.stringify({ name: 'journalism-contests', private: true, version: '0.1.0', description: 'Journalism contest site: registration, timed write-offs, uploads, judging and results.', engines: { node: '22.x' } }, null, 2) + '\n');
out('vercel.json', JSON.stringify({ regions: ['pdx1'], functions: { 'api/index.js': { maxDuration: 30 } }, rewrites: [{ source: '/go', destination: '/index.html' }, { source: '/go/:code', destination: '/index.html' }] }, null, 2) + '\n');
console.log('index.html ' + (html.length / 1024).toFixed(0) + 'KB');
