// Local stand-in for Vercel: serves the site and /api, plus fake Supabase auth and file storage.
process.env.MOCK_STORE = process.env.MOCK_STORE || '1';
process.env.ADMIN_EMAILS = process.env.ADMIN_EMAILS || 'admin@test.example';
process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'test-anon';
const http = require('http'), fs = require('fs'), path = require('path');
const handler = require('../project/api/index.js');
const PORT = +process.env.PORT || 5180;
const body = req => new Promise(ok => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => ok(Buffer.concat(ch))); });
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api') return handler(req, res);
  const users = global.__mockUsers = global.__mockUsers || {};
  if (u.pathname === '/__clock') { global.__clockShift = +u.searchParams.get('shift') || 0; return res.end('ok'); }
  if (u.pathname === '/__files/put') { const b = await body(req); (global.__memFiles = global.__memFiles || {})[u.searchParams.get('path')] = { b, type: req.headers['content-type'] }; return res.end('{}'); }
  if (u.pathname === '/__files/get') { const f = (global.__memFiles || {})[u.searchParams.get('path')]; if (!f) { res.statusCode = 404; return res.end('missing'); } res.setHeader('Content-Type', f.type || 'application/octet-stream'); return res.end(f.b); }
  if (u.pathname === '/__mockauth/auth/v1/signup') {
    const b = JSON.parse((await body(req)).toString() || '{}'), em = String(b.email || '').toLowerCase(); res.setHeader('Content-Type', 'application/json');
    if (users[em]) { res.statusCode = 422; return res.end(JSON.stringify({ msg: 'User already registered' })); }
    users[em] = { pw: b.password, meta: b.data || {} };
    return res.end(JSON.stringify({ access_token: 'test-user:' + em, refresh_token: 'r:' + em, expires_in: 3600, user: { email: em, user_metadata: b.data || {} } }));
  }
  if (u.pathname === '/__mockauth/auth/v1/recover') { global.__lastRecover = JSON.parse((await body(req)).toString() || '{}').email; res.setHeader('Content-Type', 'application/json'); return res.end('{}'); }
  if (u.pathname === '/__mockauth/auth/v1/user' && req.method === 'PUT') {
    const em = String(req.headers.authorization || '').replace(/^Bearer test-user:/, '').toLowerCase(), b = JSON.parse((await body(req)).toString() || '{}');
    res.setHeader('Content-Type', 'application/json');
    if (!em || !b.password) { res.statusCode = 401; return res.end(JSON.stringify({ msg: 'Invalid token' })); }
    users[em] = Object.assign(users[em] || { meta: {} }, { pw: b.password }); return res.end(JSON.stringify({ email: em }));
  }
  if (u.pathname.startsWith('/__mockauth/auth/v1/token')) {
    const b = JSON.parse((await body(req)).toString() || '{}'); res.setHeader('Content-Type', 'application/json');
    if (u.searchParams.get('grant_type') === 'password') {
      const known = users[String(b.email || '').toLowerCase()];
      if (known ? known.pw !== b.password : b.password !== 'testpass123') { res.statusCode = 400; return res.end(JSON.stringify({ error_description: 'Invalid login credentials' })); }
      return res.end(JSON.stringify({ access_token: 'test-user:' + b.email, refresh_token: 'r:' + b.email, expires_in: 3600, user: { email: b.email } }));
    }
    const em = String(b.refresh_token || '').slice(2); return res.end(JSON.stringify({ access_token: 'test-user:' + em, refresh_token: 'r:' + em, expires_in: 3600, user: { email: em } }));
  }
  if (u.pathname.startsWith('/vendor/')) { const f = path.join(__dirname, '../project', path.normalize(u.pathname).replace(/^(\.\.[\/\\])+/, '')); if (!fs.existsSync(f)) { res.statusCode = 404; return res.end('missing'); } res.setHeader('Content-Type', /\.m?js$/.test(f) ? 'text/javascript' : 'application/octet-stream'); return res.end(fs.readFileSync(f)); }
  if (u.pathname === '/' || u.pathname === '/index.html' || u.pathname.startsWith('/go')) { res.setHeader('Content-Type', 'text/html'); return res.end(fs.readFileSync(path.join(__dirname, '../project/index.html'))); }
  res.statusCode = 404; res.end('not found');
}).listen(PORT, () => console.log('listening ' + PORT));
