/* Storage for the server: Supabase in production, memory for local testing. */
const crypto = require('crypto');

function supabaseStore() {
  const base = () => String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = () => String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '');
  if (!process.env.SUPABASE_URL || !key()) {
    throw new Error('The site is missing its database settings. Add SUPABASE_SERVICE_KEY in Vercel (Settings > Environment Variables), then redeploy.');
  }
  const headers = extra => {
    const k = key(), h = Object.assign({ apikey: k, 'Content-Type': 'application/json' }, extra || {});
    if (k.startsWith('eyJ')) h.Authorization = 'Bearer ' + k; // older-style keys are JWTs and also go here
    return h;
  };
  async function rest(path, opt = {}) {
    const r = await fetch(base() + '/rest/v1/' + path, Object.assign({}, opt, { headers: headers(opt.headers) }));
    const text = await r.text();
    if (!r.ok) throw new Error('Database error ' + r.status + ': ' + text.slice(0, 300));
    return text ? JSON.parse(text) : null;
  }
  const enc = encodeURIComponent;
  async function paged(path) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const rows = await rest(path + `&order=col.asc,id.asc&limit=1000&offset=${from}`);
      out.push(...rows); if (rows.length < 1000) break;
    }
    return out;
  }
  return {
    all: meet => paged(`docs?meet=eq.${enc(meet)}&deleted=is.false&select=col,id,data,deleted,updated_at`),
    since: (meet, t) => paged(`docs?meet=eq.${enc(meet)}&updated_at=gt.${Number(t) || 0}&select=col,id,data,deleted,updated_at`),
    colAll: col => paged(`docs?col=eq.${enc(col)}&deleted=is.false&select=meet,col,id,data,updated_at`),
    async one(meet, col, id) { const r = await rest(`docs?meet=eq.${enc(meet)}&col=eq.${enc(col)}&id=eq.${enc(id)}&deleted=is.false&select=col,id,data,deleted,updated_at&limit=1`); return r[0] || null; },
    colOf: (meet, col) => paged(`docs?meet=eq.${enc(meet)}&col=eq.${enc(col)}&deleted=is.false&select=col,id,data,deleted,updated_at`),
    /* across every contest (namespaces 'c:…'): only the fields asked for, so the answer stays small */
    scan: (cols, fields) => paged(`docs?meet=like.c:*&col=in.(${cols.map(enc).join(',')})&deleted=is.false&select=meet,col,id,${Object.entries(fields).map(([k, v]) => k + ':data->' + v).join(',')}`),
    configs: () => paged(`docs?meet=like.c:*&col=eq.config&id=eq.main&deleted=is.false&select=meet,col,id,data`),
    upsert: rows => rest('docs?on_conflict=meet,col,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) }),
    async tokenReg(meet, token) { if (!token) return null; const r = await rest(`coach_tokens?token=eq.${enc(token)}&meet=eq.${enc(meet)}&select=reg_id&limit=1`); return r[0] ? r[0].reg_id : null; },
    async tokenFor(meet, regId) { const r = await rest(`coach_tokens?reg_id=eq.${enc(regId)}&meet=eq.${enc(meet)}&select=token&limit=1`); return r[0] ? r[0].token : null; },
    async newToken(meet, regId) { const token = crypto.randomBytes(20).toString('hex'); await rest('coach_tokens', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify([{ token, reg_id: regId, meet }]) }); return token; },
    dropTokens: (meet, regId) => rest(`coach_tokens?reg_id=eq.${enc(regId)}&meet=eq.${enc(meet)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }),
    async bump(k, max, secs) { const r = await rest('rpc/bump_hit', { method: 'POST', body: JSON.stringify({ p_k: k, p_max: max, p_secs: secs }) }); return r === true || r === 'true'; },
    async authUser(jwt) {
      if (!jwt) return null;
      const r = await fetch(base() + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_ANON_KEY || key(), Authorization: 'Bearer ' + jwt } });
      if (!r.ok) return null; return r.json();
    },
    files: {      // private bucket in Supabase Storage; the browser uploads and downloads with short-lived signed links
      bucket: () => process.env.CONTEST_BUCKET || 'contest-files',
      async signUpload(path, type) {
        const r = await fetch(base() + '/storage/v1/object/upload/sign/' + this.bucket() + '/' + path, { method: 'POST', headers: headers(), body: '{}' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.url) throw new Error('File storage is not ready (' + r.status + (j.message || j.error ? ': ' + (j.message || j.error) : '') + '). Check the private bucket named ' + this.bucket() + ' in Supabase Storage.');
        return { url: base() + '/storage/v1' + j.url, method: 'PUT', headers: { 'Content-Type': type || 'application/octet-stream', 'x-upsert': 'true' } };
      },
      async signDownload(path, name) {
        const r = await fetch(base() + '/storage/v1/object/sign/' + this.bucket() + '/' + path, { method: 'POST', headers: headers(), body: JSON.stringify({ expiresIn: 3600 }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !(j.signedURL || j.signedUrl)) throw new Error('That file could not be opened.');
        return base() + '/storage/v1' + (j.signedURL || j.signedUrl) + (name ? '&download=' + encodeURIComponent(name) : '');
      },
      async signMany(paths) {      // one request for a whole judging queue
        if (!paths.length) return {};
        const r = await fetch(base() + '/storage/v1/object/sign/' + this.bucket(), { method: 'POST', headers: headers(), body: JSON.stringify({ expiresIn: 3600, paths }) });
        const j = await r.json().catch(() => []), out = {};
        if (Array.isArray(j)) for (const x of j) if (x && x.path && (x.signedURL || x.signedUrl)) out[x.path] = base() + '/storage/v1' + (x.signedURL || x.signedUrl);
        return out;
      },
      async copy(from, to) {      // entries copy library files, so deleting from the library never breaks an entry
        const r = await fetch(base() + '/storage/v1/object/copy', { method: 'POST', headers: headers(), body: JSON.stringify({ bucketId: this.bucket(), sourceKey: from, destinationKey: to }) });
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error('The file could not be copied (' + r.status + (j.message ? ': ' + j.message : '') + ').'); }
      },
      async put(path, buf, type) {
        const r = await fetch(base() + '/storage/v1/object/' + this.bucket() + '/' + path, { method: 'POST', headers: headers({ 'Content-Type': type || 'application/octet-stream', 'x-upsert': 'true' }), body: buf });
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error('The file could not be saved (' + r.status + (j.message ? ': ' + j.message : '') + ').'); }
      },
      async probeBatch() { const r = await fetch(base() + '/storage/v1/object/sign/' + this.bucket(), { method: 'POST', headers: headers(), body: JSON.stringify({ expiresIn: 60, paths: ['_health/none.txt'] }) }); const j = await r.json().catch(() => null); return r.ok && Array.isArray(j) ? true : 'status ' + r.status + ' ' + JSON.stringify(j).slice(0, 120); },
      async exists(path) { const r = await fetch(base() + '/storage/v1/object/info/' + this.bucket() + '/' + path, { headers: headers() }); return r.ok; },
      async remove(paths) { if (!paths.length) return; await fetch(base() + '/storage/v1/object/' + this.bucket(), { method: 'DELETE', headers: headers(), body: JSON.stringify({ prefixes: paths }) }); }
    }
  };
}

function memoryStore() {
  const g = global.__memStore = global.__memStore || { docs: new Map(), tokens: new Map(), hits: new Map() };
  const k3 = (m, c, i) => m + '\u0000' + c + '\u0000' + i;
  return {
    async all(meet) { return [...g.docs.values()].filter(r => r.meet === meet && !r.deleted).map(r => JSON.parse(JSON.stringify(r))); },
    async colAll(col) { return [...g.docs.values()].filter(r => r.col === col && !r.deleted).map(r => JSON.parse(JSON.stringify(r))); },
    async one(meet, col, id) { const r = g.docs.get(k3(meet, col, id)); return r && !r.deleted ? JSON.parse(JSON.stringify(r)) : null; },
    async colOf(meet, col) { return [...g.docs.values()].filter(r => r.meet === meet && r.col === col && !r.deleted).map(r => JSON.parse(JSON.stringify(r))); },
    async scan(cols, fields) { return [...g.docs.values()].filter(r => /^c:/.test(r.meet) && cols.includes(r.col) && !r.deleted && r.data).map(r => { const o = { meet: r.meet, col: r.col, id: r.id }; for (const [k, v] of Object.entries(fields)) { const key = v.replace(/^>/, ''); o[k] = r.data[key] === undefined ? null : JSON.parse(JSON.stringify(r.data[key])); } return o; }); },
    async configs() { return [...g.docs.values()].filter(r => /^c:/.test(r.meet) && r.col === 'config' && r.id === 'main' && !r.deleted).map(r => JSON.parse(JSON.stringify(r))); },
    async since(meet, t) { return [...g.docs.values()].filter(r => r.meet === meet && r.updated_at > (Number(t) || 0)).map(r => JSON.parse(JSON.stringify(r))); },
    async upsert(rows) { for (const r of rows) g.docs.set(k3(r.meet, r.col, r.id), JSON.parse(JSON.stringify(r))); },
    async tokenReg(meet, t) { const x = g.tokens.get(t); return x && x.meet === meet ? x.reg : null; },
    async tokenFor(meet, id) { for (const [t, x] of g.tokens) if (x.reg === id && x.meet === meet) return t; return null; },
    async newToken(meet, id) { const t = crypto.randomBytes(20).toString('hex'); g.tokens.set(t, { reg: id, meet }); return t; },
    async dropTokens(meet, id) { for (const [t, x] of g.tokens) if (x.reg === id && x.meet === meet) g.tokens.delete(t); },
    async bump(k, max, secs) { const now = Date.now(), h = g.hits.get(k); if (!h || h.reset < now) { g.hits.set(k, { n: 1, reset: now + secs * 1000 }); return 1 <= max; } h.n++; return h.n <= max; },
    async authUser(jwt) { const m = /^test-user:(.+)$/.exec(jwt || ''); if (!m) return null; const u = (global.__mockUsers || {})[m[1].toLowerCase()]; return { email: m[1], user_metadata: (u && u.meta) || {} }; },
    files: {      // test stand-in: the test server keeps uploaded bytes in memory
      async signUpload(path, type) { return { url: '/__files/put?path=' + encodeURIComponent(path), method: 'PUT', headers: { 'Content-Type': type || 'application/octet-stream' } }; },
      async signDownload(path, name) { return '/__files/get?path=' + encodeURIComponent(path) + (name ? '&name=' + encodeURIComponent(name) : ''); },
      async signMany(paths) { const o = {}; for (const p of paths) o[p] = '/__files/get?path=' + encodeURIComponent(p); return o; },
      async probeBatch() { return true; },
      async exists(path) { return !!(global.__memFiles && global.__memFiles[path]); },
      async copy(from, to) { const m = global.__memFiles = global.__memFiles || {}; if (!m[from]) throw new Error('The file could not be copied (404).'); m[to] = Object.assign({}, m[from]); },
      async put(path, buf, type) { (global.__memFiles = global.__memFiles || {})[path] = { b: Buffer.from(buf), type }; },
      async remove(paths) { for (const p of paths) if (global.__memFiles) delete global.__memFiles[p]; }
    }
  };
}

let cached = null;
module.exports = function store() {
  if (!cached) cached = process.env.MOCK_STORE ? memoryStore() : supabaseStore();
  return cached;
};
