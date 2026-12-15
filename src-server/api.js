/* Journalism contest site: the whole server is this one function (Vercel /api).
   It shares Meet Manager's database tables and accounts: users and schools live in '_site';
   each contest's records live under the key 'c:<contest id>'. */
const crypto = require('crypto');
const L = require('../lib/logic.js');
const T = require('../lib/templates.js');
const getStore = require('../lib/store.js');

const SITE = '_site', CL = '_contests';
const SITE_NAME = process.env.SITE_NAME || 'Deadline';
const db = () => getStore();
const lc = s => String(s || '').trim().toLowerCase();
const uid = (n = 10) => crypto.randomBytes(16).toString('hex').slice(0, n);
const clock = () => Date.now() + (global.__clockShift || 0);      // tests move the clock to open and close windows
const GRACE = 45 * 1000;                                           // saves still land this long after time is called
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const emailList = v => String(v || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
const siteAdmins = () => [...new Set(emailList(process.env.ADMIN_EMAILS).concat(emailList(process.env.OWNER_EMAILS)))];      // owners, set in Vercel; can't be removed from the site
/* Site settings live in this site's own namespace (never Meet Manager's '_site'). */
const SDEF = () => ({ name: '', notice: '', managers: [], hostMode: 'open', hostList: [], starter: [] });
async function siteCfg(ctx) { if (ctx && ctx.site) return ctx.site; const v = Object.assign(SDEF(), (await doc(CL, 'site', 'main')) || {}); if (ctx) ctx.site = v; return v; }
async function isSiteMgr(p, ctx) { const m = await me(p, ctx); if (!m) return false; return siteAdmins().includes(m.email) || (await siteCfg(ctx)).managers.includes(m.email); }
async function needSite(p, ctx) { if (!(await isSiteMgr(p, ctx))) throw new Error('Only site managers can do that.'); return me(p, ctx); }
async function canHost(p, ctx) { const m = await me(p, ctx), sc = await siteCfg(ctx); return !!m && (sc.hostMode !== 'approved' || sc.hostList.includes(m.email) || await isSiteMgr(p, ctx)); }
async function needCanHost(p, ctx) { if (!(await canHost(p, ctx))) throw new Error('Only approved contest managers can start contests here. Ask a site manager to add your email.'); }
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : (b || a + 's'));
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

module.exports = async (req, res) => {
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
  if (req.method === 'GET' && /[?&]health\b/.test(req.url || '')) return send(200, await health());
  if (req.method !== 'POST') return send(405, { ok: false, error: 'Use POST.' });
  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body || '{}'); if (!body) body = await readJson(req); }
  catch (e) { return send(400, { ok: false, error: 'Bad request.' }); }
  const { action, p } = body || {};
  const ctx = { req, ip: String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || 'x').split(',')[0].trim() };
  try {
    const fn = API[action]; if (!fn) throw new Error('Unknown action.');
    const data = await RQ.run({ ns: new Map(), cols: new Map(), docs: new Map() }, async () => {
      if (p && p.c) {      // a contest's records load once, alongside the sign-in check, then everything below reads from memory
        const [rec] = await Promise.all([contestRec(p.c), p.jwt ? me(p, ctx) : null]);
        if (rec) { await rows(NS(rec.id)); if (rec.draft && !(await isHost(p, ctx, rec))) throw new Error('This contest isn\'t published yet.'); }      // drafts: managers and site managers only
      }
      return fn(p || {}, ctx);
    });
    send(200, { ok: true, data, now: clock() });
  } catch (e) { send(200, { ok: false, error: dbError(e) }); }
};
function dbError(e) {
  const msg = String((e && e.message) || e);
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|getaddrinfo|ETIMEDOUT|UND_ERR/i.test(msg)) return 'The site can\'t reach its database right now. Try again in a few minutes.';
  return msg;
}
/* GET /api?health — says whether the database and file storage answer, and nothing else */
async function health() {
  const out = { ok: true, keySet: !!(process.env.MOCK_STORE || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY), db: false, files: false };
  const why = e => clip(String((e && e.message) || e).replace(/sb_secret_\S+|eyJ[\w.-]+/g, '[key]'), 160);
  try { const t = Date.now(); await db().all(CL); out.db = true; out.dbMs = Date.now() - t; } catch (e) { out.dbError = why(e); }
  try { await Promise.all([db().one(CL, 'site', 'main'), db().colOf(CL, 'contests'), db().configs(), db().scan(['regs', 'judges'], { owner: '>owner', email: '>email', co: 'coAdvisers', status: '>status' })]); out.queries = true; } catch (e) { out.queries = false; out.queriesError = why(e); }
  out.region = process.env.VERCEL_REGION || '';
  try { await db().files.signUpload('_health/check.txt'); out.files = true; } catch (e) { out.filesError = why(e); }
  try { const b = await db().files.probeBatch(); out.judgeFiles = b === true; if (b !== true) out.judgeFilesError = why(b); } catch (e) { out.judgeFiles = false; out.judgeFilesError = why(e); }
  out.email = !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  out.ok = out.db && out.files;
  return out;
}
function readJson(req) { return new Promise((ok, bad) => { let s = ''; req.on('data', c => { s += c; if (s.length > 5e6) bad(new Error('too big')); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { bad(e); } }); req.on('error', bad); }); }

/* ---------- storage ---------- */
/* One click is one request. Within it, each set of records is read from the database once and kept here;
   every reader gets its own copy, and a write clears what it touched. Nothing is kept between requests. */
const { AsyncLocalStorage } = require('async_hooks'), RQ = new AsyncLocalStorage();
const rq = () => RQ.getStore();
const copy = x => x == null ? x : structuredClone(x);
async function rows(ns) {
  const c = rq(); if (!c) return db().all(ns);
  if (!c.ns.has(ns)) c.ns.set(ns, db().all(ns));
  return copy(await c.ns.get(ns));
}
async function col(ns, cn) {
  const c = rq(), live = list => { const m = {}; for (const r of list) if (r.col === cn && !r.deleted && r.data) m[r.id] = copy(r.data); return m; };
  if (!c) return live(await db().all(ns));
  if (c.ns.has(ns)) return live(await c.ns.get(ns));
  const k = ns + '\u0000' + cn; if (!c.cols.has(k)) c.cols.set(k, db().colOf(ns, cn));
  return live(await c.cols.get(k));
}
async function doc(ns, cn, id) {
  const c = rq(), pick = r => r && !r.deleted ? copy(r.data) : null;
  if (c && c.ns.has(ns)) return pick((await c.ns.get(ns)).find(x => x.col === cn && x.id === id));
  const ck = ns + '\u0000' + cn; if (c && c.cols.has(ck)) return pick((await c.cols.get(ck)).find(x => x.id === id));
  if (!c) return pick(await db().one(ns, cn, id));
  const k = ck + '\u0000' + id; if (!c.docs.has(k)) c.docs.set(k, db().one(ns, cn, id));
  return pick(await c.docs.get(k));
}
function forget(ns) { const c = rq(); if (!c) return; c.ns.delete(ns); for (const m of [c.cols, c.docs]) for (const k of [...m.keys()]) if (k.startsWith(ns + '\u0000')) m.delete(k); }
async function put(ns, c, id, data) { forget(ns); await db().upsert([{ meet: ns, col: c, id, data, deleted: false, updated_at: clock() }]); forget(ns); }
async function drop(ns, c, id) { forget(ns); await db().upsert([{ meet: ns, col: c, id, data: null, deleted: true, updated_at: clock() }]); forget(ns); }
async function throttle(key, max, secs) { if (!(await db().bump(key, max, secs))) throw new Error('Too many tries. Wait a few minutes and try again.'); }
const NS = id => 'c:' + id;

/* ---------- people ---------- */
/* Who's signed in: asking Supabase takes a trip, so a confirmed sign-in is remembered for a few minutes (never past the token's own expiry). */
const WHO = new Map();
function jwtExp(t) { try { return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString()).exp * 1000 || 0; } catch (e) { return 0; } }
async function authUser(jwt) {
  const now = Date.now(), hit = WHO.get(jwt); if (hit && hit.until > now) return hit.u;
  const u = await db().authUser(jwt); if (!u) { WHO.delete(jwt); return null; }
  const exp = jwtExp(jwt); WHO.set(jwt, { u, until: Math.min(now + 5 * 60 * 1000, exp ? exp - 5000 : now + 60 * 1000) });
  if (WHO.size > 2000) for (const [k, v] of WHO) if (v.until <= now || WHO.size > 1500) WHO.delete(k);
  return u;
}
async function me(p, ctx) {
  if (ctx.me !== undefined) return ctx.me;
  ctx.me = null; if (!p.jwt) return null;
  const u = await authUser(p.jwt), email = lc(u && u.email);
  if (email) ctx.me = { email, name: String(((u && u.user_metadata) || {}).name || '').slice(0, 120) };
  return ctx.me;
}
async function needMe(p, ctx) { const m = await me(p, ctx); if (!m) throw new Error('Please sign in again.'); return m; }

/* ---------- contests ---------- */
async function contestRec(key) {
  const all = await col(CL, 'contests');
  return all[key] || Object.values(all).find(c => c.slug === key) || null;
}
async function needContest(p) { const rec = await contestRec(p.c); if (!rec) throw new Error('That contest was not found.'); return rec; }
const hostsOf = rec => [...new Set([rec.owner].concat(rec.hosts || []).map(lc).filter(Boolean))];
async function isHost(p, ctx, rec) { const m = await me(p, ctx); return !!m && (hostsOf(rec).includes(m.email) || await isSiteMgr(p, ctx)); }
async function needHost(p, ctx, rec) { if (!(await isHost(p, ctx, rec))) throw new Error('Only this contest\'s hosts can do that.'); }
async function config(rec) { const c = await doc(NS(rec.id), 'config', 'main'); if (!c) throw new Error('This contest is not set up yet.'); return c; }
function publicContest(rec, cfg) {
  return {
    id: rec.id, slug: rec.slug, name: cfg.name, intro: cfg.intro || '', host: rec.hostName || '', dates: cfg.dates, payGate: !!cfg.payGate, pay: cfg.pay || {}, conferences: cfg.conferences || L.CONFERENCES,
    divisions: cfg.divisions || [], schoolFee: +cfg.schoolFee || 0, awards: cfg.awards || null, org: cfg.org || '',
    cats: (cfg.cats || []).map(c => ({ id: c.id, name: c.name, kind: c.kind, area: c.area, fee: c.fee, minutes: c.minutes, prefix: c.prefix, prompt: !!c.prompt, capture: !!c.capture, orient: c.orient, bw: c.bw, caption: c.caption, maxMB: c.maxMB, rules: c.rules || '',
      accept: c.accept || 'file', pieces: c.pieces || 1, maxPer: c.maxPer || 0, perSchool: c.perSchool || 0, team: c.team == null ? 1 : c.team, onsite: !!c.onsite, opens: c.opens || '', closes: c.closes || '' })),
    status: L.windowOver(cfg, clock()) ? 'over' : L.windowOpen(cfg, clock()) ? 'window' : L.regOpen(cfg, clock()) ? 'registration' : 'closed'
  };
}
const slugify = s => lc(s).normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'contest';
function cleanConfig(old, c) {
  const d = c.dates || {}, iso = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
  const int = (v, lo, hi, dflt) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt; };
  const cats = (Array.isArray(c.cats) ? c.cats : []).slice(0, 200).map(x => {
    const k = L.KINDS[x.kind] ? x.kind : 'writing', y = L.catDefaults({ kind: k });
    return {
      id: L.catSlug(x.id || x.name), name: clip(x.name || 'Contest', 80), kind: k, area: L.AREAS[x.area] ? x.area : y.area,
      fee: Math.max(0, Math.min(1000, +x.fee || 0)), minutes: Math.max(0, Math.min(600, Math.round(+x.minutes || 0))),
      prefix: clip(String(x.prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), 4), start: Math.max(1, Math.min(9000, Math.round(+x.start || 1))),
      prompt: !!x.prompt, capture: !!x.capture, orient: ['any', 'horizontal', 'vertical'].includes(x.orient) ? x.orient : 'any',
      bw: x.bw === 'no' ? 'no' : 'yes', caption: ['none', 'name', 'full'].includes(x.caption) ? x.caption : 'none', maxMB: Math.max(1, Math.min(200, +x.maxMB || 25)), rules: clip(x.rules, 4000),
      accept: L.ACCEPTS[x.accept] ? x.accept : L.catDefaults({ kind: k, area: x.area }).accept, pieces: int(x.pieces, 1, 50, 1), maxPer: int(x.maxPer, 0, 50, 0), perSchool: int(x.perSchool, 0, 200, 0),
      team: int(x.team == null ? 1 : x.team, 0, 20, 1), onsite: !!x.onsite, opens: iso(x.opens), closes: iso(x.closes)
    };
  });
  const ids = new Set(); for (const x of cats) { let id = x.id, n = 2; while (ids.has(id)) id = x.id + '-' + n++; x.id = id; ids.add(id); }
  return {
    name: clip(c.name || old.name || 'Contest', 120), intro: clip(c.intro, 6000),
    dates: { regDeadline: iso(d.regDeadline), windowStart: iso(d.windowStart), windowEnd: iso(d.windowEnd), photoStart: iso(d.photoStart), photoEnd: iso(d.photoEnd), payDeadline: iso(d.payDeadline) },
    payGate: !!c.payGate, pay: { payTo: clip((c.pay || {}).payTo, 120), address: clip((c.pay || {}).address, 300), memo: clip((c.pay || {}).memo, 120), note: clip((c.pay || {}).note, 1000) },
    conferences: (Array.isArray(c.conferences) && c.conferences.length ? c.conferences : L.CONFERENCES).map(x => clip(x, 40)).slice(0, 20),
    divisions: (Array.isArray(c.divisions) ? c.divisions : []).map(x => clip(x, 40)).filter(Boolean).slice(0, 12),
    schoolFee: Math.max(0, Math.min(5000, +c.schoolFee || 0)), org: clip(c.org || old.org, 20), template: clip(c.template || old.template, 40),
    awards: cleanAwards(c.awards || old.awards),
    cats
  };
}

function cleanAwards(a) {
  a = a || {};
  return { method: ['place', 'rate', 'rank', 'screen', 'select', 'score'].includes(a.method) ? a.method : 'place', levels: (Array.isArray(a.levels) ? a.levels : ['1st', '2nd', '3rd', 'Honorable mention']).map(x => clip(x, 60)).filter(Boolean).slice(0, 12),
    points: (Array.isArray(a.points) ? a.points : []).map(n => Math.max(0, Math.min(100, +n || 0))).slice(0, 12), sweeps: clip(a.sweeps, 80), rounds: clip(a.rounds, 600),
    cutoffs: (Array.isArray(a.cutoffs) ? a.cutoffs : []).map(n => Math.max(0, +n || 0)).slice(0, 12), max: Math.max(1, Math.min(100000, +a.max || 100)) };
}

/* ---------- registrations ---------- */
async function regsAll(rec) { return col(NS(rec.id), 'regs'); }
function ownsReg(reg, email) { return !!email && [reg.owner, reg.email].concat(reg.coAdvisers || []).map(lc).includes(email); }
async function myReg(p, ctx, rec) {
  const m = await needMe(p, ctx), all = await regsAll(rec);
  return Object.values(all).find(r => ownsReg(r, m.email)) || null;
}
async function workAll(rec) { return col(NS(rec.id), 'work'); }
function uploadsByRow(work) { const m = {}; for (const w of Object.values(work)) m[w.row] = (w.uploads || []).length + (w.links || []).length; return m; }
function rosterClean(cfg, roster) {
  const cats = Object.fromEntries((cfg.cats || []).map(c => [c.id, c])), divs = cfg.divisions || [];
  const out = (Array.isArray(roster) ? roster : []).slice(0, 1500).filter(r => cats[r.cat] && String(r.name || '').trim()).map(r => ({ id: /^[a-z0-9]{6,16}$/.test(r.id || '') ? r.id : uid(10), cat: r.cat, name: clip(String(r.name).trim(), 160), div: divs.includes(r.div) ? r.div : (divs[0] || '') }));
  for (const c of Object.values(cats)) { const n = out.filter(r => r.cat === c.id).length; if (c.perSchool && n > c.perSchool) throw new Error(`${c.name} allows ${c.perSchool} ${c.perSchool === 1 ? 'entry' : 'entries'} per school. You have ${n}.`); }
  return out;
}
function regView(cfg, reg, work) {
  const inv = L.invoiceLines(cfg, reg, uploadsByRow(work));
  return Object.assign({}, reg, { invoice: inv });
}

/* ---------- sessions: an adviser starts a timed contest and students join with a code ---------- */
async function newCode() {
  const codes = await col(CL, 'codes');
  for (let i = 0; i < 50; i++) {
    let c = ''; for (let j = 0; j < 6; j++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!codes[c]) return c;
  }
  throw new Error('Could not make a join code. Try again.');
}
const endsAt = (ses, rowId) => ses.start + (ses.minutes + ((ses.extra || {})[rowId] || 0)) * 60000;
async function sessionByCode(code) {
  const hit = await doc(CL, 'codes', String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
  if (!hit) throw new Error('That code didn\'t work. Check it with your adviser.');
  const rec = await contestRec(hit.contest); if (!rec) throw new Error('That contest was removed.');
  const ses = await doc(NS(rec.id), 'sessions', hit.session); if (!ses || ses.closed) throw new Error('That session has ended.');
  return { rec, ses };
}
async function studentCtx(p) {
  const { rec, ses } = await sessionByCode(p.code);
  const rowId = (ses.tokens || {})[p.token]; if (!rowId) throw new Error('Join again with the code from your adviser.');
  return { rec, ses, rowId };
}

/* ---------- files ---------- */
const FILE_RULES = { prompt: { mb: 40, types: /^(application\/pdf|image\/(png|jpeg))$/ }, scan: { mb: 40, types: /^(application\/pdf|image\/(png|jpeg|heic|heif))$/ }, photo: { mb: 200, types: /^(application\/pdf|image\/(png|jpeg|gif|tiff|heic|heif)|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/ }, proof: { mb: 15, types: /^(application\/pdf|image\/(png|jpeg))$/ },
  agreement: { mb: 40, types: /^(application\/pdf|image\/(png|jpeg)|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/msword)$/ }, signed: { mb: 15, types: /^(application\/pdf|image\/(png|jpeg|heic|heif))$/ },
  lib: { mb: 200, types: /^(application\/pdf|image\/(png|jpeg|gif|tiff|heic|heif|webp)|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/ },
  jresult: { mb: 100, types: /^(application\/pdf|image\/(png|jpeg|heic|heif)|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/msword|text\/plain)$/ } };
const safeName = s => String(s || 'file').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);

const API = {
  async config(p, ctx) {
    const ready = !!process.env.MOCK_STORE || !!(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY));
    let sc = SDEF(); try { if (ready) sc = await siteCfg(); } catch (e) { /* not set up yet */ }
    return { site: sc.name || SITE_NAME, notice: sc.notice || '', ready, supabaseUrl: process.env.MOCK_STORE ? '/__mockauth' : (process.env.SUPABASE_URL || ''), anonKey: process.env.SUPABASE_ANON_KEY || '' };
  },
  async whoami(p, ctx) {
    const m = await me(p, ctx); if (!m) return null;
    const all = await col(CL, 'contests'), admin = await isSiteMgr(p, ctx), owner = siteAdmins().includes(m.email), host = await canHost(p, ctx);
    const hosting = Object.values(all).filter(r => admin || hostsOf(r).includes(m.email)).map(r => ({ id: r.id, slug: r.slug, name: r.name, draft: !!r.draft, test: !!r.test }));
    const entered = [], judging = [], byId = Object.fromEntries(Object.values(all).map(r => [r.id, r]));
    for (const x of await db().scan(['regs', 'judges'], { owner: '>owner', email: '>email', co: 'coAdvisers', status: '>status' })) {
      const r = byId[String(x.meet).slice(2)]; if (!r) continue;
      if (x.col === 'regs' && ownsReg({ owner: x.owner, email: x.email, coAdvisers: x.co || [] }, m.email) && !entered.some(e => e.id === r.id)) entered.push({ id: r.id, slug: r.slug, name: r.name, test: !!r.test });
      if (x.col === 'judges' && lc(x.email) === m.email && !judging.some(e => e.id === r.id)) judging.push({ id: r.id, slug: r.slug, name: r.name, status: x.status, test: !!r.test });
    }
    const by = (a, b) => a.name.localeCompare(b.name);
    return { email: m.email, name: m.name, admin, owner, canHost: host, hosting: hosting.sort(by), entered: entered.sort(by), judging: judging.sort(by) };
  },
  async contests() {
    const all = await col(CL, 'contests'), out = [], cfgs = {}; for (const x of await db().configs()) cfgs[String(x.meet).slice(2)] = x.data;
    for (const r of Object.values(all)) { if (r.test || r.hidden || r.draft) continue; const c = cfgs[r.id]; if (c) out.push(publicContest(r, c)); }
    return out.sort((a, b) => String(a.dates.windowStart).localeCompare(String(b.dates.windowStart)));
  },
  async contest(p) { const rec = await needContest(p); return Object.assign(publicContest(rec, await config(rec)), { released: !!(await judgingDoc(rec)).released, draft: !!rec.draft }); },
  /* A draft goes live when a contest manager or site manager publishes it. */
  async publishContest(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); if (rec.test) throw new Error('Test meets stay private.');
    rec.draft = p.on === false; if (!rec.draft) { rec.publishedAt = clock(); rec.publishedBy = (await me(p, ctx)).email; }
    await put(CL, 'contests', rec.id, rec); return { draft: rec.draft };
  },

  /* ----- hosts ----- */
  async createContest(p, ctx) {
    const m = await needMe(p, ctx); await needCanHost(p, ctx); await throttle('newc:' + m.email, 10, 3600);
    const t = T.makeTemplate(p.template || 'virtual');
    const name = clip(p.name || t.name, 120), all = await col(CL, 'contests');
    let slug = slugify(p.slug || name), n = 2; const used = new Set(Object.values(all).map(x => x.slug)); while (used.has(slug)) slug = slugify(p.slug || name) + '-' + n++;
    const rec = { id: uid(10), slug, name, owner: m.email, hosts: [], hostName: clip(p.hostName, 120), created: clock(), test: !!p.test, draft: !p.test };      // new contests start as drafts
    await put(CL, 'contests', rec.id, rec);
    await put(NS(rec.id), 'config', 'main', cleanConfig({}, Object.assign(t, { name })));
    const st = (await siteCfg(ctx)).starter; if (st.length) await put(NS(rec.id), 'judging', 'main', Object.assign(JDEF(), { library: st.slice() }));
    return { id: rec.id, slug };
  },
  async hostLoad(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec);
    const ns = NS(rec.id), all = await rows(ns), by = c => { const o = {}; for (const r of all) if (r.col === c && !r.deleted && r.data) o[r.id] = r.data; return o; };
    const cfg = by('config').main, work = by('work'); await finalizeLate(ns, Object.values(by('sessions')), work);
    const regs = by('regs'); for (const id in regs) regs[id] = regView(cfg, regs[id], work);
    const ses = Object.values(by('sessions')).map(s => ({ id: s.id, reg: s.reg, cat: s.cat, code: s.code, start: s.start, minutes: s.minutes, rows: s.rows, closed: !!s.closed }));
    return { rec: Object.assign({}, rec), config: cfg, prompts: by('prompts'), regs, work: workSummary(work, true), sessions: ses, now: clock() };
  },
  async saveConfig(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec);
    const old = await config(rec), next = cleanConfig(old, p.config || {});
    await put(NS(rec.id), 'config', 'main', next);
    const meta = Object.assign({}, rec, { name: next.name, hostName: clip(p.hostName != null ? p.hostName : rec.hostName, 120), hosts: p.hosts ? emailList(p.hosts).filter(isEmail).slice(0, 12) : rec.hosts });
    await put(CL, 'contests', rec.id, meta);
    return next;
  },
  async savePrompt(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec);
    const cfg = await config(rec), cat = cfg.cats.find(c => c.id === p.cat); if (!cat) throw new Error('That contest is not in this meet.');
    const old = (await doc(NS(rec.id), 'prompts', cat.id)) || {}, x = p.prompt || {};
    const next = { text: clip(x.text, 40000), notes: clip(x.notes, 20000), files: old.files || [] };
    if (cat.kind === 'headline') next.stories = (Array.isArray(x.stories) ? x.stories : []).slice(0, 12).map(st => ({ text: clip(st.text, 12000), spec: clip(st.spec, 300), lines: (Array.isArray(st.lines) && st.lines.length ? st.lines : L.parseHeadSpec(st.spec)).slice(0, 8).map(l => ({ label: clip(l.label, 40), min: Math.max(1, Math.round(+l.min || 1)), max: Math.max(1, Math.round(+l.max || 1)) })) }));
    if (cat.kind === 'copyedit') { const pt = x.parts || {}; next.parts = { p1: clip(pt.p1, 20000), p2: clip(pt.p2, 20000), p3: clip(pt.p3, 20000), key2: clip(pt.key2, 20000), key3: clip(pt.key3, 20000) }; }
    await put(NS(rec.id), 'prompts', cat.id, next);
    return next;
  },
  async setPay(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec);
    const reg = await doc(NS(rec.id), 'regs', p.reg); if (!reg) throw new Error('That school was not found.');
    reg.pay = Object.assign({}, reg.pay || {}, { status: ['unpaid', 'proof', 'paid'].includes(p.status) ? p.status : 'unpaid', hostNote: clip(p.note, 500), at: clock() });
    await put(NS(rec.id), 'regs', reg.id, reg); return reg.pay;
  },
  async hostSaveReg(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec);
    return saveReg(rec, p.reg, null, true);
  },

  /* ----- advisers ----- */
  async myContest(p, ctx) {
    const rec = await needContest(p), cfg = await config(rec), m = await needMe(p, ctx);
    const reg = await myReg(p, ctx, rec), now = clock();
    const out = { contest: publicContest(rec, cfg), reg: null, prompts: null, sessions: [], work: {}, now, host: await isHost(p, ctx, rec), me: m };
    if (!reg) return out;
    const ns = NS(rec.id), work = await workAll(rec), mine = {};
    await finalizeLate(ns, Object.values(await col(ns, 'sessions')).filter(x => x.reg === reg.id), work);
    for (const w of Object.values(work)) if (w.reg === reg.id) mine[w.row] = w;
    out.reg = regView(cfg, reg, mine);
    const J = await judgingDoc(rec);
    if (J.released) { out.results = await adviserResults(rec, cfg, J, reg); out.cert = J.cert || null; out.hostName = rec.hostName || ''; }
    out.work = workSummary(mine, false);
    out.sessions = Object.values(await col(ns, 'sessions')).filter(s => s.reg === reg.id).map(s => sessionView(s, mine, now));
    if (L.promptsOut(cfg, now)) {
      const pr = await col(ns, 'prompts'); out.prompts = {};
      for (const c of cfg.cats) if (pr[c.id]) out.prompts[c.id] = L.publicPrompt(c, pr[c.id]);
    }
    return out;
  },
  async saveReg(p, ctx) {
    const rec = await needContest(p), m = await needMe(p, ctx);
    const cur = await myReg(p, ctx, rec), out = await saveReg(rec, p.reg, cur, false, m.email);
    if (p.saveProfile) await put(LIBNS(m.email), 'profile', 'main', profileOf(out));
    return out;
  },
  /* School details saved to your account, to fill in any contest's form */
  async profileLoad(p, ctx) { const m = await needMe(p, ctx); return { profile: await doc(LIBNS(m.email), 'profile', 'main'), name: m.name, email: m.email }; },
  async profileSave(p, ctx) { const m = await needMe(p, ctx), x = p.profile || {}; if (!clip(x.school, 120).trim()) throw new Error('Add your school\'s name.'); const pr = profileOf(x); await put(LIBNS(m.email), 'profile', 'main', pr); return pr; },
  async startSession(p, ctx) {
    const rec = await needContest(p), cfg = await config(rec), reg = await myReg(p, ctx, rec), now = clock();
    if (!reg) throw new Error('Register your school first.');
    if (!L.windowOpen(cfg, now)) throw new Error('Timed contests can only start during the contest window (' + L.niceDate(cfg.dates.windowStart) + ' to ' + L.niceDate(cfg.dates.windowEnd) + ').');
    const cat = cfg.cats.find(c => c.id === p.cat); if (!cat || cat.kind === 'upload' || cat.kind === 'inperson') throw new Error('Pick a timed contest.');
    const pr = await doc(NS(rec.id), 'prompts', cat.id); if (!pr) throw new Error('The host hasn\'t posted this prompt yet.');
    const roster = (reg.roster || []).filter(r => r.cat === cat.id), want = new Set(p.rows || roster.map(r => r.id));
    const pick = roster.filter(r => want.has(r.id)); if (!pick.length) throw new Error('Pick at least one student.');
    const work = await workAll(rec);
    const started = pick.filter(r => work[r.id] && (work[r.id].started || work[r.id].submittedAt));
    if (started.length && !p.restart) throw new Error(started.map(r => r.name).join(', ') + ' already took this contest.');
    const ses = { id: uid(10), reg: reg.id, cat: cat.id, code: await newCode(), start: now, minutes: cat.minutes || 45, rows: pick.map(r => r.id), extra: {}, tokens: {}, by: (await me(p, ctx)).email };
    await put(NS(rec.id), 'sessions', ses.id, ses);
    await put(CL, 'codes', ses.code, { contest: rec.id, session: ses.id });
    return sessionView(ses, {}, now);
  },
  async sessionStatus(p, ctx) {
    const rec = await needContest(p), reg = await myReg(p, ctx, rec), ses = await doc(NS(rec.id), 'sessions', p.id);
    if (!reg || !ses || ses.reg !== reg.id) throw new Error('That session was not found.');
    const work = await workAll(rec); return sessionView(ses, work, clock());
  },
  async extraTime(p, ctx) {
    const rec = await needContest(p), reg = await myReg(p, ctx, rec), ses = await doc(NS(rec.id), 'sessions', p.id);
    if (!reg || !ses || ses.reg !== reg.id || !ses.rows.includes(p.row)) throw new Error('That student is not in this session.');
    ses.extra = ses.extra || {}; ses.extra[p.row] = Math.max(0, Math.min(240, Math.round(+p.minutes || 0)));
    await put(NS(rec.id), 'sessions', ses.id, ses); return sessionView(ses, await workAll(rec), clock());
  },
  async endSession(p, ctx) {
    const rec = await needContest(p), reg = await myReg(p, ctx, rec), ses = await doc(NS(rec.id), 'sessions', p.id);
    if (!reg || !ses || ses.reg !== reg.id) throw new Error('That session was not found.');
    const work = await workAll(rec), now = clock();
    for (const r of ses.rows) { const w = work[r]; if (w && !w.submittedAt) { w.submittedAt = now; w.auto = true; await put(NS(rec.id), 'work', r, w); } }
    ses.closed = now; await put(NS(rec.id), 'sessions', ses.id, ses); await drop(CL, 'codes', ses.code);
    return { ok: true };
  },
  async promptPacket(p, ctx) {      // every prompt once the window opens, to print or keep
    const rec = await needContest(p), cfg = await config(rec), reg = await myReg(p, ctx, rec);
    if (!reg && !(await isHost(p, ctx, rec))) throw new Error('Register first.');
    if (!L.promptsOut(cfg, clock()) && !(await isHost(p, ctx, rec))) throw new Error('Prompts open on ' + L.niceDate(cfg.dates.windowStart) + '.');
    const pr = await col(NS(rec.id), 'prompts'), out = {};
    for (const c of cfg.cats) if (pr[c.id]) out[c.id] = L.publicPrompt(c, pr[c.id]);
    return out;
  },

  /* ----- students ----- */
  async join(p, ctx) {
    await throttle('join:' + ctx.ip, 60, 600);
    const { rec, ses } = await sessionByCode(p.code), cfg = await config(rec), reg = await doc(NS(rec.id), 'regs', ses.reg);
    const cat = cfg.cats.find(c => c.id === ses.cat), names = (reg.roster || []).filter(r => ses.rows.includes(r.id)).map(r => ({ row: r.id, name: r.name }));
    return { contest: cfg.name, cat: cat.name, school: reg.school, students: names };
  },
  async joinAs(p, ctx) {
    await throttle('joinas:' + ctx.ip, 60, 600);
    const { rec, ses } = await sessionByCode(p.code);
    if (!ses.rows.includes(p.row)) throw new Error('Pick your name from the list.');
    const token = uid(24); ses.tokens = ses.tokens || {}; ses.tokens[token] = p.row;
    await put(NS(rec.id), 'sessions', ses.id, ses);
    return { token };
  },
  async studentLoad(p) {
    const { rec, ses, rowId } = await studentCtx(p), cfg = await config(rec), now = clock();
    const cat = cfg.cats.find(c => c.id === ses.cat), reg = await doc(NS(rec.id), 'regs', ses.reg), row = reg.roster.find(r => r.id === rowId);
    const pr = await doc(NS(rec.id), 'prompts', cat.id);
    let w = await doc(NS(rec.id), 'work', rowId);
    if (!w) { w = { row: rowId, reg: reg.id, cat: cat.id, num: row.num, data: {}, started: now }; await put(NS(rec.id), 'work', rowId, w); }
    const end = endsAt(ses, rowId);
    return { contest: cfg.name, cat: { id: cat.id, name: cat.name, kind: cat.kind, minutes: cat.minutes }, num: row.num, name: row.name, prompt: L.publicPrompt(cat, pr), data: w.data || {}, savedAt: w.savedAt || 0, submitted: !!w.submittedAt || now > end + GRACE, endsAt: end, now };
  },
  async studentPing(p) {      // keeps the student's clock honest and picks up extra time or an ended session
    const { rec, ses, rowId } = await studentCtx(p).catch(e => { if (/ended/.test(e.message)) return { ended: true }; throw e; });
    if (!rec) return { submitted: true };
    const w = await doc(NS(rec.id), 'work', rowId), now = clock(), end = endsAt(ses, rowId);
    return { endsAt: end, submitted: !!(w && w.submittedAt) || now > end + GRACE, now };
  },
  async studentSave(p) {
    const { rec, ses, rowId } = await studentCtx(p), now = clock();
    const w = await doc(NS(rec.id), 'work', rowId); if (!w) throw new Error('Reload the page and join again.');
    if (w.submittedAt) throw new Error('This entry was already turned in.');
    if (now > endsAt(ses, rowId) + GRACE) { w.submittedAt = endsAt(ses, rowId); w.auto = true; await put(NS(rec.id), 'work', rowId, w); throw new Error('Time is up. Your last save was kept.'); }
    const data = p.data || {}, size = JSON.stringify(data).length; if (size > 400000) throw new Error('That entry is too long to save.');
    w.data = data; w.savedAt = now; if (p.submit) w.submittedAt = now;
    await put(NS(rec.id), 'work', rowId, w);
    return { savedAt: now, submitted: !!w.submittedAt, endsAt: endsAt(ses, rowId) };
  },

  /* ----- files ----- */
  async uploadUrl(p, ctx) {
    if (p.kind === 'lib') return libUploadUrl(p, ctx);
    const rec = await needContest(p), kind = p.kind, rule = FILE_RULES[kind]; if (!rule) throw new Error('Unknown upload.');
    const type = String(p.type || ''), size = +p.size || 0;
    if (!rule.types.test(type)) throw new Error('That kind of file can\'t be uploaded here. Use PDF, JPG or PNG' + (kind === 'photo' ? ', or a Word file for writing. Videos and podcasts go in as links.' : '.'));
    await allowUpload(p, ctx, rec, kind, size, rule);
    const path = rec.id + '/' + kind + '/' + uid(12) + '-' + safeName(p.name);
    await put(NS(rec.id), 'pending', path.replace(/\//g, '~'), { path, kind, by: (ctx.me && ctx.me.email) || '', at: clock(), target: clip(p.target, 40) });
    return Object.assign({ path }, await db().files.signUpload(path, type));
  },
  async attachFile(p, ctx) {
    if (p.kind === 'lib') return libAttach(p, ctx);
    const rec = await needContest(p), ns = NS(rec.id), pend = await doc(ns, 'pending', String(p.path || '').replace(/\//g, '~'));
    if (!pend) throw new Error('Upload the file again.');
    const f = { path: pend.path, name: clip(p.name, 120), type: clip(p.type, 60), size: +p.size || 0, at: clock() };
    if (pend.kind === 'prompt') {
      await needHost(p, ctx, rec); const pr = (await doc(ns, 'prompts', pend.target)) || {};
      pr.files = (pr.files || []).concat(f); await put(ns, 'prompts', pend.target, pr);
    } else if (pend.kind === 'agreement') {
      await needHost(p, ctx, rec); const J = await judgingDoc(rec); J.agreement = (J.agreement || []).concat(f); await put(ns, 'judging', 'main', J);
    } else if (pend.kind === 'signed' || pend.kind === 'jresult') {
      const D = await loadAll(rec), jud = await myJudge(p, ctx, D); if (!jud) throw new Error('Sign up to judge first.');
      if (pend.kind === 'signed') { jud.signed = f; jud.signedAt = clock(); await put(ns, 'judges', jud.id, jud); }
      else { const cj = catJ(D.J, pend.target), k = jud.id + '~' + pend.target + '~' + cj.round, sub = D.jsub[k] || { judge: jud.id, cat: pend.target, round: cj.round }; sub.files = (sub.files || []).concat(f); await put(ns, 'jsub', k, sub); }
    } else if (pend.kind === 'proof') {
      const reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register first.');
      reg.pay = Object.assign({}, reg.pay || {}, { proof: f, status: (reg.pay || {}).status === 'paid' ? 'paid' : 'proof', note: clip(p.note, 500), at: clock() });
      await put(ns, 'regs', reg.id, reg);
    } else {
      const cfg = await config(rec), reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register first.');
      const row = (reg.roster || []).find(r => r.id === pend.target); if (!row) throw new Error('That student is not on your roster.');
      const cat = cfg.cats.find(c => c.id === row.cat);
      const w = (await doc(ns, 'work', row.id)) || { row: row.id, reg: reg.id, cat: row.cat, num: row.num, data: {} };
      if (pend.kind === 'scan') { w.scans = (w.scans || []).concat(f); w.submittedAt = w.submittedAt || clock(); w.paper = true; }
      else {
        const meta = p.meta || {}, m = { w: +meta.w || 0, h: +meta.h || 0, taken: /^\d{4}-\d{2}-\d{2}$/.test(meta.taken || '') ? meta.taken : '', gray: !!meta.gray, caption: clip(meta.caption, 3000) };
        w.uploads = (w.uploads || []).concat(Object.assign(f, m, { k: (w.uploads || []).length + 1, checks: L.photoChecks(cfg, cat, m) }));
      }
      await put(ns, 'work', row.id, w);
    }
    await drop(ns, 'pending', pend.path.replace(/\//g, '~'));
    return f;
  },
  async addLink(p, ctx) {
    const rec = await needContest(p), cfg = await config(rec), reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register your school first.');
    const row = (reg.roster || []).find(r => r.id === p.row); if (!row) throw new Error('That student is not on your roster.');
    const cat = cfg.cats.find(c => c.id === row.cat), url = String(p.url || '').trim();
    if (!cat || cat.kind !== 'upload' || cat.accept === 'file') throw new Error('This contest takes files, not links.');
    if (!okUrl(url)) throw new Error('Paste the full link, starting with https://');
    checkCatOpen(cfg, cat, clock());
    const ns = NS(rec.id), w = (await doc(ns, 'work', row.id)) || { row: row.id, reg: reg.id, cat: row.cat, num: row.num, data: {} };
    checkRoom(cat, w);
    if ((w.links || []).some(l => l.url === url)) throw new Error('That link is already entered.');
    w.links = (w.links || []).concat({ id: uid(8), url: clip(url, 600), title: clip(p.title, 160), caption: clip(p.caption, 3000), at: clock() });
    await put(ns, 'work', row.id, w);
    return { ok: true };
  },
  async removeLink(p, ctx) {
    const rec = await needContest(p), cfg = await config(rec), reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register first.');
    const ns = NS(rec.id), w = await doc(ns, 'work', p.row); if (!w || w.reg !== reg.id) throw new Error('Not found.');
    const cat = cfg.cats.find(c => c.id === w.cat); if (cat) checkCatOpen(cfg, cat, clock());
    const gone = (w.links || []).find(l => l.id === p.id);
    w.links = (w.links || []).filter(l => l.id !== p.id); await put(ns, 'work', w.row, w);
    if (gone && gone.lib) await libUnmark(gone.owner || reg.owner, gone.lib, rec.id, w.row);
    return { ok: true };
  },
  async removeUpload(p, ctx) {
    const rec = await needContest(p), cfg = await config(rec), reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register first.');
    const ns = NS(rec.id), w = await doc(ns, 'work', p.row); if (!w || w.reg !== reg.id) throw new Error('Not found.');
    const cat = cfg.cats.find(c => c.id === w.cat); if (cat && cat.kind === 'upload') checkCatOpen(cfg, cat, clock()); else if (L.windowOver(cfg, clock())) throw new Error('The contest window has closed.');
    const gone = [].concat(w.uploads || [], w.scans || []).find(f => f.path === p.path);
    for (const k of ['uploads', 'scans']) w[k] = (w[k] || []).filter(f => f.path !== p.path);
    (w.uploads || []).forEach((u, i) => { u.k = i + 1; });
    await put(ns, 'work', w.row, w);
    if (gone && gone.lib) await libUnmark(gone.owner || reg.owner, gone.lib, rec.id, w.row);      // a portfolio piece: the file stays in the portfolio
    else if (gone) await db().files.remove([p.path]);
    return { ok: true };
  },
  async fileUrl(p, ctx) {
    const rec = await needContest(p), path = String(p.path || ''), ns = NS(rec.id);
    if (!path.startsWith(rec.id + '/')) {      // a portfolio file: only if it's entered in this contest
      if (!path.startsWith('lib/')) throw new Error('Not found.');
      const work = Object.values(await workAll(rec)), w = work.find(x => (x.uploads || []).some(f => f.path === path)); if (!w) throw new Error('Not found.');
      let ok2 = await isHost(p, ctx, rec); if (!ok2) { const reg = await myReg(p, ctx, rec); ok2 = !!reg && reg.id === w.reg; }
      if (!ok2) throw new Error('You can\'t open that file.');
      return { url: await db().files.signDownload(path, p.download ? clip(p.name, 120) : '') };
    }
    let ok = await isHost(p, ctx, rec);
    if (!ok && /\/(agreement|signed|jresult)\//.test(path)) {
      const D = await loadAll(rec), jud = await myJudge(p, ctx, D);
      ok = !!jud && (path.includes('/agreement/') || ((jud.signed || {}).path === path) || Object.values(D.jsub).some(x => x.judge === jud.id && (x.files || []).some(f => f.path === path)));
    } else if (!ok && path.includes('/prompt/')) {
      const cfg = await config(rec);
      if (p.code) { const s = await studentCtx(p).catch(() => null); ok = !!s && s.rec.id === rec.id; }
      else ok = !!(await myReg(p, ctx, rec)) && L.promptsOut(cfg, clock());
    } else if (!ok) {
      const reg = await myReg(p, ctx, rec);
      if (reg) { const work = await workAll(rec); ok = Object.values(work).some(w => w.reg === reg.id && [].concat(w.uploads || [], w.scans || []).some(f => f.path === path)) || ((reg.pay || {}).proof || {}).path === path; }
    }
    if (!ok) throw new Error('You can\'t open that file.');
    return { url: await db().files.signDownload(path, p.download ? clip(p.name, 120) : '') };
  }
};

async function allowUpload(p, ctx, rec, kind, size, rule) {
  const cfg = await config(rec), mb = size / 1048576;
  if (kind === 'prompt') { await needHost(p, ctx, rec); if (!cfg.cats.some(c => c.id === p.target)) throw new Error('Pick a contest.'); if (mb > rule.mb) throw new Error('Prompt files can be up to ' + rule.mb + ' MB.'); return; }
  if (kind === 'agreement') { await needHost(p, ctx, rec); if (mb > rule.mb) throw new Error('Agreements can be up to ' + rule.mb + ' MB.'); return; }
  if (kind === 'signed' || kind === 'jresult') {
    const D = await loadAll(rec), jud = await myJudge(p, ctx, D); if (!jud) throw new Error('Sign up to judge first.');
    if (mb > rule.mb) throw new Error('Files here can be up to ' + rule.mb + ' MB.');
    if (kind === 'jresult') { const cat = cfg.cats.find(c => c.id === p.target), cj = cat && D.J.cats[cat.id]; if (!cj || !(cj.judges.includes(jud.id) || cj.tiebreak.includes(jud.id))) throw new Error('You aren\'t judging that contest.'); judgeOpen(D, cat, jud); }
    return;
  }
  const reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register your school first.');
  if (kind === 'proof') { if (mb > rule.mb) throw new Error('Proof of payment can be up to ' + rule.mb + ' MB.'); return; }
  const row = (reg.roster || []).find(r => r.id === p.target); if (!row) throw new Error('That student is not on your roster.');
  const cat = cfg.cats.find(c => c.id === row.cat), now = clock();
  checkCatOpen(cfg, cat, now);
  if (kind === 'photo') {
    if (cat.kind !== 'upload') throw new Error(cat.kind === 'inperson' ? 'This contest happens in person.' : 'This contest is taken on the site, not uploaded.');
    if (cat.accept === 'link') throw new Error(cat.name + ' takes links, not files.');
    if (mb > (cat.maxMB || 25)) throw new Error('Files in ' + cat.name + ' can be up to ' + (cat.maxMB || 25) + ' MB.');
    const w = await doc(NS(rec.id), 'work', row.id); checkRoom(cat, w);
  }
  if (kind === 'scan' && mb > rule.mb) throw new Error('Scans can be up to ' + rule.mb + ' MB.');
}

function checkCatOpen(cfg, cat, now) {
  if (L.catOpen(cfg, cat, now)) return;
  const d = L.catDates(cfg, cat);
  throw new Error(`${cat.name} takes entries ${L.niceDate(d.from)} to ${L.niceDate(d.to)}.`);
}
/* Room left for this student: single items up to maxPer (0 = no limit); sets up to pieces x maxPer. */
function checkRoom(cat, w) {
  const have = ((w && w.uploads) || []).length + ((w && w.links) || []).length, cap = cat.pieces > 1 ? cat.pieces * (cat.maxPer || 1) : cat.maxPer;
  if (cap && have >= cap) throw new Error(cat.pieces > 1 ? `This entry already has all ${cat.pieces} pieces.` : `${cat.name} allows ${cap} ${cap === 1 ? 'entry' : 'entries'} per student.`);
}
const okUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.'); } catch (e) { return false; } };

async function saveReg(rec, input, cur, asHost, email) {
  const ns = NS(rec.id), cfg = await config(rec), now = clock(), x = input || {};
  const all = await regsAll(rec);
  let reg = cur || (asHost && x.id && all[x.id]) || null;
  if (!reg && !asHost && !L.regOpen(cfg, now)) throw new Error('Registration closed on ' + L.niceDate(cfg.dates.regDeadline) + '.');
  const fresh = !reg;
  reg = reg ? JSON.parse(JSON.stringify(reg)) : { id: uid(10), owner: email, created: now, pay: { status: 'unpaid' } };
  reg.school = clip(x.school || reg.school, 120); if (!reg.school.trim()) throw new Error('Add your school\'s name.');
  reg.adviser = clip(x.adviser != null ? x.adviser : reg.adviser, 120); reg.email = lc(x.email || reg.email || email); reg.phone = clip(x.phone != null ? x.phone : reg.phone, 40);
  reg.address = clip(x.address != null ? x.address : reg.address, 300); reg.conf = clip(x.conf != null ? x.conf : reg.conf, 40);
  reg.bill = { name: clip((x.bill || reg.bill || {}).name, 120), email: lc((x.bill || reg.bill || {}).email), phone: clip((x.bill || reg.bill || {}).phone, 40) };
  if (x.roster) {
    const locked = !asHost && !L.regOpen(cfg, now), next = rosterClean(cfg, x.roster), old = reg.roster || [];
    if (locked) {
      const oldIds = new Set(old.map(r => r.id)), nextIds = new Set(next.map(r => r.id));
      if (next.some(r => !oldIds.has(r.id)) || old.some(r => !nextIds.has(r.id))) throw new Error('Registration closed on ' + L.niceDate(cfg.dates.regDeadline) + '. Email the host to change entries.');
    }
    const byId = Object.fromEntries(old.map(r => [r.id, r]));
    reg.roster = next.map(r => { const o = byId[r.id]; return o && o.cat === r.cat ? Object.assign({}, o, { name: r.name, div: r.div }) : r; });
  }
  if (Array.isArray(x.students)) reg.students = studentsClean(cfg, x.students);
  reg.roster = reg.roster || []; reg.updated = now;
  L.assignNumbers(cfg, Object.values(all).filter(r => r.id !== reg.id), reg);
  await put(ns, 'regs', reg.id, reg);
  const work = {}; for (const w of Object.values(await workAll(rec))) if (w.reg === reg.id) work[w.row] = w;
  return Object.assign(regView(cfg, reg, work), { fresh });
}
const profileOf = x => ({ school: clip(x.school, 120), conf: clip(x.conf, 40), adviser: clip(x.adviser, 120), email: lc(x.email), phone: clip(x.phone, 40), address: clip(x.address, 300), bill: { name: clip((x.bill || {}).name, 120), email: lc((x.bill || {}).email), phone: clip((x.bill || {}).phone, 40) }, at: clock() });
/* The students a school is bringing to a contest: name, division, and whether it's the adviser's own work. */
function studentsClean(cfg, list) {
  const divs = cfg.divisions || [], seen = new Set();
  return list.slice(0, 300).map(x => ({ name: clip(String(x.name || '').trim(), 120), div: divs.includes(x.div) ? x.div : (divs[0] || ''), self: !!x.self })).filter(x => x.name && !seen.has(lc(x.name)) && seen.add(lc(x.name)));
}
async function finalizeLate(ns, sessions, work) {      // time ran out with nobody on the page: the last save is the entry
  const now = clock();
  for (const s of sessions) for (const r of s.rows) {
    const w = work[r], end = endsAt(s, r);
    if (w && w.started && !w.submittedAt && now > end + GRACE) { w.submittedAt = end; w.auto = true; await put(ns, 'work', r, w); }
  }
}
function workSummary(work, full) {
  const out = {};
  for (const [id, w] of Object.entries(work)) out[id] = { row: w.row, reg: w.reg, cat: w.cat, num: w.num, started: w.started || 0, savedAt: w.savedAt || 0, submittedAt: w.submittedAt || 0, auto: !!w.auto, paper: !!w.paper, scans: w.scans || [], uploads: w.uploads || [], links: w.links || [], data: full ? w.data : undefined };
  return out;
}
function sessionView(s, work, now) {
  return {
    id: s.id, cat: s.cat, code: s.closed ? '' : s.code, start: s.start, minutes: s.minutes, closed: !!s.closed, now,
    students: s.rows.map(r => { const w = work[r] || {}, end = endsAt(s, r); return { row: r, extra: (s.extra || {})[r] || 0, endsAt: end, joined: Object.values(s.tokens || {}).includes(r), savedAt: w.savedAt || 0, submitted: !!w.submittedAt || now > end + GRACE }; })
  };
}


/* ===================== judging ===================== */
const JDEF = () => ({ deadline: '', feedback: 'with-results', released: false, autoApprove: false, library: [], agreement: [], agreementDue: '', cats: {} });
async function judgingDoc(rec) { return Object.assign(JDEF(), (await doc(NS(rec.id), 'judging', 'main')) || {}); }
async function loadAll(rec) {      // one read of the whole contest
  const all = await rows(NS(rec.id)), by = c => { const o = {}; for (const r of all) if (r.col === c && !r.deleted && r.data) o[r.id] = r.data; return o; };
  const cfg = by('config').main; if (!cfg) throw new Error('This contest is not set up yet.');
  return { rec, cfg, regs: by('regs'), work: by('work'), judges: by('judges'), marks: by('marks'), jsub: by('jsub'), prompts: by('prompts'), J: Object.assign(JDEF(), by('judging').main || {}) };
}
const catJ = (J, id) => (J.cats[id] = Object.assign({ judges: [], tiebreak: [], deadline: '', round: 1, finals: [], final: null, need: 0, toJudges: 0 }, J.cats[id] || {}));
const isHeld = (cfg, reg) => !!cfg.payGate && ((reg.pay || {}).status || 'unpaid') === 'unpaid';
const awardsOf = cfg => Object.assign({ method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'], points: [], cutoffs: [], max: 100 }, cfg.awards || {});
const mkey = (jid, row, round) => jid + '~' + row + '~' + round;
/* What judges judge. Timed contests and multi-piece entries: one per student. Single photos, files and links: each one is its own entry (SA001-1, SA001-2). */
function entriesOf(D, catId) {
  const cat = D.cfg.cats.find(c => c.id === catId) || {}, perItem = cat.kind === 'upload' && !(cat.pieces > 1), out = [];
  for (const reg of Object.values(D.regs)) for (const r of reg.roster || []) {
    if (r.cat !== catId || r.dropped) continue;
    const base = { num: r.num, name: r.name, div: r.div || '', reg: reg.id, school: reg.school, held: isHeld(D.cfg, reg), base: r.id, owners: [reg.owner, reg.email].concat(reg.coAdvisers || []).map(lc).filter(Boolean) };
    if (!perItem) { out.push(Object.assign({ row: r.id }, base)); continue; }
    const w = D.work[r.id] || {}, items = [].concat((w.uploads || []).map(f => ({ key: f.path.split('/').pop().slice(0, 12), file: f.path, at: f.at || 0 })), (w.links || []).map(l => ({ key: l.id, link: l.id, at: l.at || 0 }))).sort((a, b) => a.at - b.at);
    items.forEach((it, k) => out.push(Object.assign({}, base, { row: r.id + '.' + it.key, num: items.length > 1 ? r.num + '-' + (k + 1) : r.num, item: it })));
  }
  return out.sort((a, b) => String(a.num).localeCompare(String(b.num), undefined, { numeric: true }));
}
const conflicted = (jud, e) => (jud.affil || []).includes(e.reg) || (e.owners || []).includes(lc(jud.email));      // tied schools, and always your own
function roundOneTally(D, cat, cj, es) {
  const aw = awardsOf(D.cfg), ms = Object.values(D.marks).filter(m => m.cat === cat.id && m.round === 1 && cj.judges.concat(cj.tiebreak).includes(m.judge));
  return L.tally('thumb', aw.levels, es.map(e => e.row), ms, aw);
}
function queueFor(D, jud, cat) {
  const cj = catJ(D.J, cat.id), aw = awardsOf(D.cfg), es = entriesOf(D, cat.id).filter(e => !e.held && !conflicted(jud, e));
  if (L.twoRounds(aw.method) && cj.round > 1) return cj.judges.includes(jud.id) ? es.filter(e => cj.finals.includes(e.row)) : [];
  if (cj.judges.includes(jud.id)) return es;
  if (cj.tiebreak.includes(jud.id) && L.twoRounds(aw.method)) {      // a tiebreaker sees only the splits the first two judges left
    const t = roundOneTally(Object.assign({}, D, { marks: Object.fromEntries(Object.entries(D.marks).filter(([, m]) => m.judge !== jud.id)) }), cat, Object.assign({}, cj, { tiebreak: [] }), es);
    const split = new Set(t.filter(x => x.status === 'split').map(x => x.row)), mine = new Set(Object.values(D.marks).filter(m => m.judge === jud.id && m.cat === cat.id && m.round === 1).map(m => m.row));
    return es.filter(e => split.has(e.row) || mine.has(e.row));
  }
  return [];
}
async function myJudge(p, ctx, D) { const m = await me(p, ctx); return m ? Object.values(D.judges).find(j => j.email === m.email) || null : null; }
async function needJudge(p, ctx, D) { const j = await myJudge(p, ctx, D); if (!j) throw new Error('Sign up to judge first.'); if (j.status !== 'approved') throw new Error('The host hasn\'t approved you to judge yet.'); return j; }
const judgeDeadline = (D, cat) => catJ(D.J, cat.id).deadline || D.J.deadline || '';
function judgeOpen(D, cat, jud) {
  const dl = judgeDeadline(D, cat), cj = catJ(D.J, cat.id);
  if (!cj.toJudges) throw new Error('The contest manager hasn\'t released ' + cat.name + ' to judges yet.');
  if (dl && L.centralDay(clock()) > dl) throw new Error('Judging for ' + cat.name + ' closed on ' + L.niceDate(dl) + '. Ask the host for more time.');
  if ((D.jsub[mkey(jud.id, cat.id, cj.round)] || {}).submittedAt) throw new Error('You already turned in ' + cat.name + '. Ask the host to reopen it.');
  if (cj.final) throw new Error('Results for ' + cat.name + ' are final.');
}
const markDone = (mode, m) => !!m && (mode === 'thumb' ? m.thumb === 1 || m.thumb === -1 : mode === 'rate' || mode === 'place' ? m.level != null : mode === 'rank' ? m.rank != null : mode === 'score' ? m.score != null && m.score !== '' : false);
function judgeLetters(D, cat) { const cj = catJ(D.J, cat.id), ids = [...new Set(cj.judges.concat(cj.tiebreak))], o = {}; ids.forEach((id, i) => { o[id] = 'Judge ' + String.fromCharCode(65 + i); }); return o; }
function blindEntry(D, cat, e, signed) {
  const w = D.work[e.base] || {}, timed = !['upload', 'inperson'].includes(cat.kind), it = e.item;
  let k = 0;
  return { row: e.row, num: e.num, div: e.div, turnedIn: !!w.submittedAt, paper: !!w.paper, data: timed ? (w.data || {}) : undefined,
    files: [].concat(w.uploads || [], w.scans || []).filter(f => !it || f.path === it.file).map(f => ({ path: f.path, label: (cat.pieces > 1 ? 'Piece ' : 'File ') + (++k), type: f.type, url: signed[f.path] || '', caption: f.caption || '', taken: f.taken || '', w: f.w || 0, h: f.h || 0 })),
    links: (w.links || []).filter(l => !it || l.id === it.link).map(l => ({ url: l.url, title: l.title || '', caption: l.caption || '', embed: L.embedUrl(l.url) })) };
}

Object.assign(API, {
  /* ----- judges sign up and see their assignments ----- */
  async judgeHome(p, ctx) {
    const rec = await needContest(p), m = await needMe(p, ctx), D = await loadAll(rec), jud = await myJudge(p, ctx, D), aw = awardsOf(D.cfg);
    const out = { contest: publicContest(rec, D.cfg), me: m, judge: jud, host: await isHost(p, ctx, rec), schools: Object.values(D.regs).map(r => ({ id: r.id, school: r.school })).sort((a, b) => a.school.localeCompare(b.school)),
      areas: Object.keys(L.AREAS).filter(a => D.cfg.cats.some(c => c.area === a)), deadline: D.J.deadline, agreementDue: D.J.agreementDue, agreement: [], cats: [] };
    if (!jud) return out;
    const sig = await db().files.signMany((D.J.agreement || []).map(f => f.path)); out.agreement = (D.J.agreement || []).map(f => ({ name: f.name, url: sig[f.path] || '' }));
    if (jud.status !== 'approved') return out;
    for (const cat of D.cfg.cats) {
      const cj = D.J.cats[cat.id]; if (!cj || !(cj.judges.includes(jud.id) || cj.tiebreak.includes(jud.id))) continue;
      const c2 = catJ(D.J, cat.id), q = c2.toJudges ? queueFor(D, jud, cat) : [], mode = L.modeFor(aw.method, c2.round, aw.levels);
      out.cats.push({ id: cat.id, name: cat.name, kind: cat.kind, area: cat.area, round: c2.round, mode, released: !!c2.toJudges, count: q.length, done: q.filter(e => markDone(mode, D.marks[mkey(jud.id, e.row, c2.round)])).length,
        deadline: judgeDeadline(D, cat), submitted: !!(D.jsub[mkey(jud.id, cat.id, c2.round)] || {}).submittedAt, final: !!c2.final, tiebreak: c2.tiebreak.includes(jud.id) });
    }
    return out;
  },
  async judgeSignup(p, ctx) {
    const rec = await needContest(p), m = await needMe(p, ctx); await throttle('jsign:' + m.email, 20, 3600);
    const D = await loadAll(rec), x = p.judge || {};
    const jud = (await myJudge(p, ctx, D)) || { id: uid(10), email: m.email, created: clock(), status: D.J.autoApprove ? 'approved' : 'pending' };
    jud.name = clip(x.name || m.name || m.email, 120); jud.phone = clip(x.phone, 40); jud.notes = clip(x.notes, 1000); jud.bio = clip(x.bio, 600);
    jud.affil = (Array.isArray(x.affil) ? x.affil : []).filter(id => D.regs[id]).slice(0, 40); jud.affilText = clip(x.affilText, 300);
    jud.areas = (Array.isArray(x.areas) ? x.areas : []).filter(a => L.AREAS[a]); jud.agree = !!x.agree;
    await put(NS(rec.id), 'judges', jud.id, jud);
    return jud;
  },
  /* ----- the judging screen ----- */
  async judgeCat(p, ctx) {
    const rec = await needContest(p), D = await loadAll(rec), jud = await needJudge(p, ctx, D), cat = D.cfg.cats.find(c => c.id === p.cat); if (!cat) throw new Error('That contest is gone.');
    const cj = catJ(D.J, cat.id); if (!cj.judges.includes(jud.id) && !cj.tiebreak.includes(jud.id)) throw new Error('You aren\'t judging that contest.');
    if (!cj.toJudges) return { waiting: true, contest: D.cfg.name, cat: { id: cat.id, name: cat.name, kind: cat.kind, area: cat.area }, deadline: judgeDeadline(D, cat), entries: [], marks: {}, files: [], library: [] };
    const aw = awardsOf(D.cfg), q = queueFor(D, jud, cat), mode = L.modeFor(aw.method, cj.round, aw.levels);
    const paths = []; for (const e of q) { const w = D.work[e.base] || {}; for (const f of [].concat(w.uploads || [], w.scans || [])) if (!e.item || f.path === e.item.file) paths.push(f.path); }
    const signed = await db().files.signMany(paths.slice(0, 2000)), pr = D.prompts[cat.id] || null;
    const marks = {}; for (const e of q) { const mk = D.marks[mkey(jud.id, e.row, cj.round)]; if (mk) marks[e.row] = mk; }
    const sub = D.jsub[mkey(jud.id, cat.id, cj.round)] || {};
    let open = true; try { judgeOpen(D, cat, jud); } catch (e) { open = false; }
    const entries = q.map(e => blindEntry(D, cat, e, signed));
    if (cat.kind === 'copyedit' && pr) { const items = L.parseChoices((pr.parts || {}).p1); for (const e of entries) e.part1 = L.gradePart1(items, (e.data || {}).p1); }
    return { contest: D.cfg.name, cat: { id: cat.id, name: cat.name, kind: cat.kind, area: cat.area, pieces: cat.pieces || 1, minutes: cat.minutes, rules: cat.rules || '' }, method: aw.method, mode, levels: aw.levels, max: +aw.max || 100, rounds: aw.rounds || '',
      round: cj.round, deadline: judgeDeadline(D, cat), open, submitted: !!sub.submittedAt, files: sub.files || [], library: D.J.library || [], entries, marks,
      prompt: pr ? { text: pr.text || '', notes: pr.notes || '', stories: pr.stories || [], parts: pr.parts ? Object.assign({}, pr.parts, { p1items: L.parseChoices(pr.parts.p1) }) : null } : null, tiebreak: cj.tiebreak.includes(jud.id) && !cj.judges.includes(jud.id) };
  },
  async judgeMark(p, ctx) {
    const rec = await needContest(p), D = await loadAll(rec), jud = await needJudge(p, ctx, D), cat = D.cfg.cats.find(c => c.id === p.cat); if (!cat) throw new Error('That contest is gone.');
    judgeOpen(D, cat, jud);
    const cj = catJ(D.J, cat.id), q = queueFor(D, jud, cat); if (!q.some(e => e.row === p.row)) throw new Error('That entry isn\'t in your stack.');
    const aw = awardsOf(D.cfg), x = p.mark || {}, n = aw.levels.length, int = (v, lo, hi) => (v === null || v === '' || v === undefined) ? null : Math.max(lo, Math.min(hi, Math.round(+v)));
    const mk = { judge: jud.id, row: p.row, cat: cat.id, round: cj.round, at: clock(),
      thumb: [1, -1].includes(+x.thumb) ? +x.thumb : 0, level: int(x.level, -1, n - 1), rank: int(x.rank, 0, Math.max(n, 1)),
      score: x.score === null || x.score === '' || x.score === undefined ? null : Math.max(0, Math.min(+aw.max || 100, +x.score || 0)),
      comment: clip(x.comment, 6000), pins: (Array.isArray(x.pins) ? x.pins : []).slice(0, 40).map(pn => ({ f: clip(pn.f, 200), x: Math.max(0, Math.min(100, +pn.x || 0)), y: Math.max(0, Math.min(100, +pn.y || 0)), t: clip(pn.t, 600) })) };
    await put(NS(rec.id), 'marks', mkey(jud.id, p.row, cj.round), mk);
    return { at: mk.at };
  },
  async judgeSubmit(p, ctx) {
    const rec = await needContest(p), D = await loadAll(rec), jud = await needJudge(p, ctx, D), cat = D.cfg.cats.find(c => c.id === p.cat); if (!cat) throw new Error('That contest is gone.');
    judgeOpen(D, cat, jud);
    const cj = catJ(D.J, cat.id), aw = awardsOf(D.cfg), mode = L.modeFor(aw.method, cj.round, aw.levels), q = queueFor(D, jud, cat), ms = q.map(e => D.marks[mkey(jud.id, e.row, cj.round)]);
    const missing = q.filter((e, i) => !markDone(mode, ms[i]) && mode !== 'place' && mode !== 'rank').map(e => e.num);
    if (missing.length && !p.anyway) throw new Error(`${plural(missing.length, 'entry', 'entries')} still need a decision: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}.`);
    if (mode === 'rank') { const want = Math.min(aw.levels.length, q.length), got = ms.filter(m => m && m.rank > 0).map(m => m.rank); for (let k = 1; k <= want; k++) if (got.filter(x => x === k).length !== 1) throw new Error(`Give rank ${k} to exactly one entry. Ranks can't tie.`); }
    if (mode === 'place' && q.length && !ms.some(m => m && m.level === 0)) throw new Error('Award at least ' + aw.levels[0] + ' before turning in.');
    const k = mkey(jud.id, cat.id, cj.round), sub = D.jsub[k] || { judge: jud.id, cat: cat.id, round: cj.round }; sub.submittedAt = clock();
    await put(NS(rec.id), 'jsub', k, sub); return { ok: true };
  },

  /* ----- the host runs judging ----- */
  async judgingLoad(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), aw = awardsOf(D.cfg);
    const load = {}; for (const j of Object.values(D.judges)) load[j.id] = 0;
    const cats = D.cfg.cats.map(cat => {
      const cj = catJ(D.J, cat.id), es = entriesOf(D, cat.id), need = L.judgesNeeded(aw.method, cj), judges = cj.judges.map(id => D.judges[id]).filter(Boolean);
      const live = es.filter(e => !e.held), uncovered = live.filter(e => judges.filter(j => !conflicted(j, e)).length < need).length;
      for (const j of judges) load[j.id] += live.filter(e => !conflicted(j, e)).length;
      const sub = {}; for (const id of cj.judges.concat(cj.tiebreak)) { const q = D.judges[id] ? queueFor(D, D.judges[id], cat) : [], mode = L.modeFor(aw.method, cj.round, aw.levels); sub[id] = { submitted: !!(D.jsub[mkey(id, cat.id, cj.round)] || {}).submittedAt, done: q.filter(e => markDone(mode, D.marks[mkey(id, e.row, cj.round)])).length, of: q.length, files: (D.jsub[mkey(id, cat.id, cj.round)] || {}).files || [] }; }
      return { id: cat.id, name: cat.name, area: cat.area, entries: live.length, held: es.length - live.length, need, uncovered, judges: cj.judges, tiebreak: cj.tiebreak, deadline: cj.deadline, round: cj.round, final: !!cj.final, toJudges: cj.toJudges || 0, sub };
    });
    const sig = await db().files.signMany((D.J.agreement || []).map(f => f.path));
    return { judges: Object.values(D.judges).map(j => Object.assign({}, j, { load: load[j.id] || 0 })).sort((a, b) => a.name.localeCompare(b.name)), J: Object.assign({}, D.J, { cats: undefined, agreement: (D.J.agreement || []).map(f => Object.assign({}, f, { url: sig[f.path] || '' })) }),
      cats, schools: Object.values(D.regs).map(r => ({ id: r.id, school: r.school })).sort((a, b) => a.school.localeCompare(b.school)), method: aw.method, levels: aw.levels };
  },
  async judgingSave(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const J = await judgingDoc(rec), x = p.settings || {}, iso = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
    if ('deadline' in x) J.deadline = iso(x.deadline); if ('agreementDue' in x) J.agreementDue = iso(x.agreementDue);
    if ('feedback' in x) J.feedback = ['with-results', 'never'].includes(x.feedback) ? x.feedback : 'with-results';
    if ('autoApprove' in x) J.autoApprove = !!x.autoApprove;
    if ('library' in x) J.library = (Array.isArray(x.library) ? x.library : String(x.library || '').split('\n')).map(t => clip(String(t).trim(), 300)).filter(Boolean).slice(0, 200);
    if ('released' in x) { J.released = !!x.released; J.releasedAt = J.released ? clock() : 0; }
    if ('removeAgreement' in x) J.agreement = (J.agreement || []).filter(f => f.path !== x.removeAgreement);
    if ('autoMail' in x) J.autoMail = !!x.autoMail;
    if (x.cert) J.cert = { title: clip(x.cert.title, 120), signer: clip(x.cert.signer, 120), signerTitle: clip(x.cert.signerTitle, 120), note: clip(x.cert.note, 300), color: /^#[0-9a-f]{6}$/i.test(x.cert.color || '') ? x.cert.color : '#1d5fbf', participation: !!x.cert.participation };
    const wasReleased = !!((await doc(NS(rec.id), 'judging', 'main')) || {}).released;
    await put(NS(rec.id), 'judging', 'main', J);
    if (J.released && !wasReleased && J.autoMail) await autoMail(rec, 'results').catch(() => {});
    return Object.assign({}, J, { cats: undefined });
  },
  async judgeAdd(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), email = lc(p.email);
    if (!isEmail(email)) throw new Error('Add the judge\'s email.');
    const jud = Object.values(D.judges).find(j => j.email === email) || { id: uid(10), email, created: clock(), affil: [], areas: [] };
    jud.name = clip(p.name || jud.name || email, 120); jud.status = 'approved'; jud.addedBy = 'host';
    await put(NS(rec.id), 'judges', jud.id, jud); return jud;
  },
  async judgeSet(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), jud = D.judges[p.id]; if (!jud) throw new Error('That judge is gone.');
    const x = p.patch || {}, ns = NS(rec.id);
    if (x.remove) {
      await drop(ns, 'judges', jud.id);
      for (const id in D.J.cats) { const cj = D.J.cats[id]; cj.judges = (cj.judges || []).filter(j => j !== jud.id); cj.tiebreak = (cj.tiebreak || []).filter(j => j !== jud.id); }
      await put(ns, 'judging', 'main', D.J); return { removed: true };
    }
    const wasPending = jud.status !== 'approved';
    if (x.status) jud.status = ['approved', 'pending'].includes(x.status) ? x.status : jud.status;
    if (wasPending && jud.status === 'approved' && D.J.autoMail) await autoMail(rec, 'approved', jud).catch(() => {});
    if (Array.isArray(x.affil)) jud.affil = x.affil.filter(id => D.regs[id]);
    if (Array.isArray(x.areas)) jud.areas = x.areas.filter(a => L.AREAS[a]);
    await put(ns, 'judges', jud.id, jud); return jud;
  },
  async assignSet(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), cat = D.cfg.cats.find(c => c.id === p.cat); if (!cat) throw new Error('Pick a contest.');
    const cj = catJ(D.J, cat.id), ok = id => D.judges[id] && D.judges[id].status === 'approved';
    if (Array.isArray(p.judges)) cj.judges = [...new Set(p.judges)].filter(ok);
    if (Array.isArray(p.tiebreak)) cj.tiebreak = [...new Set(p.tiebreak)].filter(id => ok(id) && !cj.judges.includes(id));
    if ('deadline' in p) cj.deadline = /^\d{4}-\d{2}-\d{2}$/.test(p.deadline || '') ? p.deadline : '';
    if ('need' in p) cj.need = Math.max(0, Math.min(9, Math.round(+p.need || 0)));
    await put(NS(rec.id), 'judging', 'main', D.J); return cj;
  },
  async autoAssign(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), aw = awardsOf(D.cfg);
    const pool = Object.values(D.judges).filter(j => j.status === 'approved'), load = {}; for (const j of pool) load[j.id] = 0;
    for (const cat of D.cfg.cats) { const cj = catJ(D.J, cat.id), es = entriesOf(D, cat.id).filter(e => !e.held); for (const id of cj.judges) if (load[id] != null) load[id] += es.filter(e => !conflicted(D.judges[id], e)).length; }
    const short = [], cats = D.cfg.cats.map(c => ({ c, es: entriesOf(D, c.id).filter(e => !e.held) })).filter(x => x.es.length).sort((a, b) => b.es.length - a.es.length);
    let added = 0;
    for (const { c, es } of cats) {
      const cj = catJ(D.J, c.id), need = L.judgesNeeded(aw.method, cj);
      if (cj.final || cj.round > 1) continue;
      const cover = e => cj.judges.filter(id => D.judges[id] && !conflicted(D.judges[id], e)).length;
      for (;;) {
        const open = es.filter(e => cover(e) < need); if (!open.length) break;
        const cand = pool.filter(j => !cj.judges.includes(j.id) && !cj.tiebreak.includes(j.id) && (!(j.areas || []).length || j.areas.includes(c.area)))
          .map(j => ({ j, helps: open.filter(e => !conflicted(j, e)).length })).filter(x => x.helps > 0)
          .sort((a, b) => b.helps - a.helps || load[a.j.id] - load[b.j.id]);
        if (!cand.length) { short.push(c.name + ' (' + plural(open.length, 'entry', 'entries') + ' still need a judge)'); break; }
        const pick = cand.sort((a, b) => load[a.j.id] - load[b.j.id] || b.helps - a.helps)[0];
        cj.judges.push(pick.j.id); load[pick.j.id] += es.filter(e => !conflicted(pick.j, e)).length; added++;
      }
    }
    await put(NS(rec.id), 'judging', 'main', D.J);
    return { added, short };
  },
  /* Assigning says who judges what; releasing is the moment judges can see the entries. */
  async releaseToJudges(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), on = p.on !== false;
    const ids = p.cats === 'all' ? D.cfg.cats.filter(c => { const cj = catJ(D.J, c.id); return on ? cj.judges.length && !cj.toJudges : cj.toJudges; }).map(c => c.id) : (Array.isArray(p.cats) ? p.cats : []).filter(id => D.cfg.cats.some(c => c.id === id));
    const told = new Set();
    for (const id of ids) { const cj = catJ(D.J, id); if (on && !cj.toJudges) { cj.toJudges = clock(); for (const j of cj.judges.concat(cj.tiebreak)) told.add(j); } if (!on) cj.toJudges = 0; }
    await put(NS(rec.id), 'judging', 'main', D.J);
    let mailed = 0; if (on && told.size && D.J.autoMail && mailReady()) { const js = [...told].map(id => D.judges[id]).filter(Boolean); await autoMail(rec, 'toJudges', js).catch(() => {}); mailed = js.length; }
    return { changed: ids.length, judges: told.size, mailed };
  },
  /* A judge who won't finish: hand their contests to someone else. Their decisions can carry over as a head start. */
  async reassignJudge(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), aw = awardsOf(D.cfg), from = D.judges[p.from];
    if (!from) throw new Error('That judge is gone.');
    const ns = NS(rec.id), out = [], writes = [], newJ = new Set();
    for (const mv of (Array.isArray(p.moves) ? p.moves : []).slice(0, 200)) {
      const cat = D.cfg.cats.find(c => c.id === mv.cat), to = D.judges[mv.to]; if (!cat) continue;
      if (mv.to === 'none') { const cj = catJ(D.J, cat.id); if (!cj.judges.concat(cj.tiebreak).includes(from.id)) throw new Error(from.name + ' isn\'t judging ' + cat.name + '.'); cj.judges = cj.judges.filter(x => x !== from.id); cj.tiebreak = cj.tiebreak.filter(x => x !== from.id); out.push({ cat: cat.id, name: cat.name, off: true, entries: 0, carried: 0, blocked: 0, released: !!cj.toJudges }); continue; }
      if (!to || to.status !== 'approved') throw new Error('Pick an approved judge for ' + cat.name + '.');
      if (to.id === from.id) throw new Error('Pick someone other than ' + from.name + '.');
      const cj = catJ(D.J, cat.id), role = cj.judges.includes(from.id) ? 'judges' : cj.tiebreak.includes(from.id) ? 'tiebreak' : '';
      if (!role) throw new Error(from.name + ' isn\'t judging ' + cat.name + '.');
      const already = cj.judges.includes(to.id) || cj.tiebreak.includes(to.id);
      cj[role] = already ? cj[role].filter(x => x !== from.id) : cj[role].map(x => x === from.id ? to.id : x);
      if (role === 'judges') cj.tiebreak = cj.tiebreak.filter(x => x !== to.id);
      if (/^\d{4}-\d{2}-\d{2}$/.test(p.deadline || '')) cj.deadline = p.deadline;
      let carried = 0;
      const mode = L.modeFor(aw.method, cj.round, aw.levels), es = entriesOf(D, cat.id).filter(e => !e.held), mine = es.filter(e => !conflicted(to, e));
      if (p.carry) for (const e of mine) {
        const m = D.marks[mkey(from.id, e.row, cj.round)], have = D.marks[mkey(to.id, e.row, cj.round)];
        if (!m || have || !markDone(mode, m)) continue;
        writes.push([mkey(to.id, e.row, cj.round), Object.assign({}, m, { judge: to.id, at: clock(), carriedFrom: from.id })]); carried++;
      }
      const sk = mkey(to.id, cat.id, cj.round); if ((D.jsub[sk] || {}).submittedAt) await put(ns, 'jsub', sk, Object.assign({}, D.jsub[sk], { submittedAt: 0 }));
      out.push({ cat: cat.id, name: cat.name, to: to.name, entries: mine.length, carried, blocked: es.length - mine.length, released: !!cj.toJudges });
      if (cj.toJudges) newJ.add(to.id);
    }
    if (!out.length) throw new Error('Pick at least one contest to move.');
    for (const [k, v] of writes) await put(ns, 'marks', k, v);
    await put(ns, 'judging', 'main', D.J);
    if (newJ.size && D.J.autoMail && mailReady()) await autoMail(rec, 'toJudges', [...newJ].map(id => D.judges[id])).catch(() => {});
    return { moved: out };
  },
  async reopenJudge(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const J = await judgingDoc(rec), cj = catJ(J, p.cat), k = mkey(p.judge, p.cat, cj.round), sub = await doc(NS(rec.id), 'jsub', k);
    if (sub) { sub.submittedAt = 0; await put(NS(rec.id), 'jsub', k, sub); } return { ok: true };
  },

  /* ----- results ----- */
  async resultsLoad(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), aw = awardsOf(D.cfg), cat = D.cfg.cats.find(c => c.id === p.cat) || D.cfg.cats[0]; if (!cat) throw new Error('No contests yet.');
    const cj = catJ(D.J, cat.id), es = entriesOf(D, cat.id), live = es.filter(e => !e.held), letters = judgeLetters(D, cat);
    const two = L.twoRounds(aw.method), out = { cat: { id: cat.id, name: cat.name, kind: cat.kind, area: cat.area }, method: aw.method, levels: aw.levels, points: aw.points || [], round: cj.round, final: cj.final, held: es.length - live.length, letters, judges: cj.judges, tiebreak: cj.tiebreak };
    const judgesFor = {}; for (const e of live) judgesFor[e.row] = cj.judges.filter(id => D.judges[id] && !conflicted(D.judges[id], e)).length;
    const ms = r => Object.values(D.marks).filter(m => m.cat === cat.id && m.round === r && letters[m.judge]);
    const view = (t, round) => t.map(o => { const e = live.find(x => x.row === o.row); return Object.assign(o, { num: e.num, name: e.name, school: e.school, div: e.div, marks: ms(round).filter(m => m.row === o.row).map(m => ({ who: letters[m.judge], thumb: m.thumb, level: m.level, rank: m.rank, score: m.score, comment: m.comment, pins: (m.pins || []).length })) }); });
    if (two) out.screen = view(L.tally('thumb', aw.levels, live.map(e => e.row), ms(1), aw), 1);
    if (!two || cj.round > 1) { const rows = two ? live.filter(e => cj.finals.includes(e.row)).map(e => e.row) : live.map(e => e.row), r = two ? 2 : 1, mode = L.modeFor(aw.method, r, aw.levels); out.mode = mode; out.results = view(L.tally(mode, aw.levels, rows, ms(r), Object.assign({}, aw, { judgesFor })), r); }
    out.sweeps = aw.points && aw.points.length ? L.sweeps(aw.points, allFinals(D)) : [];
    out.cats = D.cfg.cats.map(c => ({ id: c.id, name: c.name, final: !!catJ(D.J, c.id).final, round: catJ(D.J, c.id).round }));
    out.released = !!D.J.released; out.feedback = D.J.feedback; out.cert = D.J.cert || null;
    return out;
  },
  async startFinals(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const J = await judgingDoc(rec), cj = catJ(J, p.cat);
    cj.finals = (Array.isArray(p.rows) ? p.rows : []).slice(0, 2000); cj.round = cj.finals.length ? 2 : 1; cj.final = null;
    await put(NS(rec.id), 'judging', 'main', J); return cj;
  },
  async finalize(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), aw = awardsOf(D.cfg), cj = catJ(D.J, p.cat);
    if (p.undo) cj.final = null;
    else cj.final = { at: clock(), list: (Array.isArray(p.list) ? p.list : []).map(x => ({ row: clip(x.row, 60), level: Math.max(-1, Math.min(aw.levels.length - 1, Math.round(+x.level))) })).filter(x => x.level >= 0) };
    await put(NS(rec.id), 'judging', 'main', D.J); return { final: cj.final };
  },
  async results(p, ctx) {
    const rec = await needContest(p), D = await loadAll(rec), aw = awardsOf(D.cfg);
    if (!D.J.released && !(p.preview && await isHost(p, ctx, rec))) return { released: false, name: D.cfg.name };
    const cats = [], want = [];
    for (const cat of D.cfg.cats) {
      const cj = D.J.cats[cat.id]; if (!cj || !cj.final) continue;
      const es = entriesOf(D, cat.id), wins = cj.final.list.map(f => { const e = es.find(x => x.row === f.row); if (!e) return null; const w = D.work[e.base] || {}, pic = ['photo', 'design'].includes(cat.area) ? (w.uploads || []).find(u => /^image\//.test(u.type) && (!e.item || u.path === e.item.file)) : null; if (pic) want.push(pic.path); return { level: f.level, award: aw.levels[f.level], num: e.num, name: e.name, school: e.school, div: e.div, pic: pic ? pic.path : '' }; }).filter(Boolean).sort((a, b) => a.level - b.level);
      cats.push({ id: cat.id, name: cat.name, area: cat.area, winners: wins });
    }
    const sig = await db().files.signMany(want.slice(0, 1500)); for (const c of cats) for (const w of c.winners) { w.pic = w.pic ? sig[w.pic] || '' : ''; }
    const host = p.preview && await isHost(p, ctx, rec);
    const everyone = host && p.all ? D.cfg.cats.flatMap(cat => entriesOf(D, cat.id).map(e => ({ cat: cat.name, num: e.num, name: e.name, school: e.school }))) : undefined;
    return { released: !!D.J.released, name: D.cfg.name, cert: D.J.cert || null, host: D.rec.hostName || '', everyone, levels: aw.levels, cats, sweeps: aw.points && aw.points.length ? L.sweeps(aw.points, allFinals(D)) : [], sweepsName: aw.sweeps || '' };
  }
});
function allFinals(D) {
  const out = [];
  for (const cat of D.cfg.cats) { const cj = D.J.cats[cat.id]; if (!cj || !cj.final) continue; const es = entriesOf(D, cat.id); for (const f of cj.final.list) { const e = es.find(x => x.row === f.row); if (e) out.push({ level: f.level, school: e.school }); } }
  return out;
}
async function adviserResults(rec, cfg, J, reg) {
  const D = await loadAll(rec), aw = awardsOf(cfg), out = [];
  const ents = {};
  for (const r of reg.roster || []) {
    const cat = cfg.cats.find(c => c.id === r.cat), cj = cat && D.J.cats[cat.id]; if (!cat) continue;
    const letters = judgeLetters(D, cat), list = (ents[cat.id] = ents[cat.id] || entriesOf(D, cat.id)).filter(e => e.base === r.id);
    for (const e of list.length ? list : [{ row: r.id, num: r.num }]) {
      const f = cj && cj.final ? cj.final.list.find(x => x.row === e.row) : null;
      const fb = J.feedback === 'with-results' ? Object.values(D.marks).filter(m => m.row === e.row && (m.comment || (m.pins || []).length)).map(m => ({ who: letters[m.judge] || 'Judge', round: m.round, comment: m.comment, pins: m.pins || [] })) : [];
      out.push({ row: e.row, cat: cat.id, catName: cat.name, num: e.num, name: r.name, final: !!(cj && cj.final), award: f ? aw.levels[f.level] : '', feedback: fb });
    }
  }
  return out;
}

/* ===================== the school library: folders of student work kept all year ===================== */
const crypto2 = require('crypto');
const LIBNS = email => 'lib:' + lc(email);
const libDir = email => 'lib/' + crypto2.createHash('sha1').update(lc(email)).digest('hex').slice(0, 16);
async function libUploadUrl(p, ctx) {
  const m = await needMe(p, ctx), rule = FILE_RULES.lib, type = String(p.type || ''), size = +p.size || 0;
  if (!rule.types.test(type)) throw new Error('Use photos (JPG, PNG), PDFs or Word files. Videos and podcasts go in as links.');
  if (size / 1048576 > rule.mb) throw new Error('Files can be up to ' + rule.mb + ' MB.');
  const folders = await col(LIBNS(m.email), 'folders'); if (p.target && !folders[p.target]) throw new Error('That folder is gone.');
  const ext = (String(p.name || '').match(/\.([a-z0-9]{1,5})$/i) || [, ''])[1].toLowerCase(), path = libDir(m.email) + '/' + uid(16) + (ext ? '.' + ext : '');      // no names in the path, so judges' links say nothing
  await put(LIBNS(m.email), 'pending', path.replace(/\//g, '~'), { path, by: m.email, at: clock(), target: clip(p.target, 40) });
  return Object.assign({ path }, await db().files.signUpload(path, type));
}
async function libAttach(p, ctx) {
  const m = await needMe(p, ctx), ns = LIBNS(m.email), pend = await doc(ns, 'pending', String(p.path || '').replace(/\//g, '~'));
  if (!pend) throw new Error('Upload the file again.');
  const meta = p.meta || {}, it = { id: uid(10), folder: pend.target || '', type: 'file', path: pend.path, name: clip(p.name, 160), mime: clip(p.type, 80), size: +p.size || 0, at: clock(),
    w: +meta.w || 0, h: +meta.h || 0, taken: /^\d{4}-\d{2}-\d{2}$/.test(meta.taken || '') ? meta.taken : '', gray: !!meta.gray, caption: clip(meta.caption, 3000), pages: Math.max(0, Math.round(+meta.pages || 0)), from: clip(meta.from, 20), fromPages: clip(meta.fromPages, 40) };
  await put(ns, 'items', it.id, it); await drop(ns, 'pending', pend.path.replace(/\//g, '~'));
  return it;
}
const libFolder = (x, old) => ({ id: (old && old.id) || uid(10), name: clip(x.name || (old || {}).name || 'Folder', 120), kind: ['student', 'publication', 'general', 'self'].includes(x.kind) ? x.kind : (old || {}).kind || 'general', div: clip(x.div != null ? x.div : (old || {}).div, 40), at: (old && old.at) || clock() });
/* Each portfolio piece remembers which contest entries use it, so it can't be deleted out from under them. */
async function libUnmark(email, itemId, cid, row) {
  if (!email) return; const ns = LIBNS(email), it = await doc(ns, 'items', itemId); if (!it) return;
  it.entered = (it.entered || []).filter(e => !(e.c === cid && e.row === row)); await put(ns, 'items', it.id, it);
}
async function liveEntries(it) {      // drop marks whose entry is gone (an entry removed from the roster, a deleted contest)
  const keep = [], recs = await col(CL, 'contests');
  for (const e of it.entered || []) {
    const w = await doc(NS(e.c), 'work', e.row).catch(() => null), reg = w && await doc(NS(e.c), 'regs', w.reg).catch(() => null);
    if (recs[e.c] && w && reg && (reg.roster || []).some(r => r.id === e.row && !r.dropped) && [].concat(w.uploads || [], w.links || []).some(u => u.lib === it.id)) keep.push(e);
  }
  return keep;
}
async function libPutFolder(email, x) {
  const ns = LIBNS(email), all = await col(ns, 'folders'), dup = Object.values(all).find(f => lc(f.name) === lc(x.name) && f.kind === (x.kind || 'general'));
  if (dup) return dup; const f = libFolder(x); await put(ns, 'folders', f.id, f); return f;
}
Object.assign(API, {
  async libLoad(p, ctx) {
    const m = await needMe(p, ctx), ns = LIBNS(m.email), all = await rows(ns), by = c => all.filter(r => r.col === c && !r.deleted && r.data).map(r => r.data);
    const items = by('items').sort((a, b) => b.at - a.at), sig = await db().files.signMany(items.filter(i => i.type === 'file' && /^image\//.test(i.mime)).slice(0, 600).map(i => i.path));
    for (const i of items) if (sig[i.path]) i.thumb = sig[i.path];
    return { folders: by('folders').sort((a, b) => a.name.localeCompare(b.name)), items, profile: by('profile')[0] || null };
  },
  async libFolderSave(p, ctx) {
    const m = await needMe(p, ctx), ns = LIBNS(m.email), x = p.folder || {};
    if (!x.id) return libPutFolder(m.email, x);
    const old = await doc(ns, 'folders', x.id); if (!old) throw new Error('That folder is gone.');
    const f = libFolder(x, old); await put(ns, 'folders', f.id, f); return f;
  },
  async libFolderDelete(p, ctx) {
    const m = await needMe(p, ctx), ns = LIBNS(m.email), items = Object.values(await col(ns, 'items')).filter(i => i.folder === p.id);
    if (items.length && !p.withItems) throw new Error('Move or delete the ' + plural(items.length, 'item') + ' in this folder first.');
    for (const i of items) if ((i.entered || []).length && (await liveEntries(i)).length) throw new Error('Some of this work is entered in a contest. Remove those entries first.');
    for (const i of items) { await drop(ns, 'items', i.id); if (i.path) await db().files.remove([i.path]).catch(() => {}); }
    await drop(ns, 'folders', p.id); return { ok: true };
  },
  async libItemLink(p, ctx) {
    const m = await needMe(p, ctx), url = String(p.url || '').trim(); if (!okUrl(url)) throw new Error('Paste the full link, starting with https://');
    const it = { id: uid(10), folder: clip(p.folder, 40), type: 'link', url: clip(url, 600), title: clip(p.title, 160), name: clip(p.title || url, 160), caption: clip(p.caption, 3000), at: clock() };
    await put(LIBNS(m.email), 'items', it.id, it); return it;
  },
  async libItemSave(p, ctx) {
    const m = await needMe(p, ctx), ns = LIBNS(m.email), it = await doc(ns, 'items', p.id); if (!it) throw new Error('That item is gone.');
    const x = p.patch || {}; if ('folder' in x) it.folder = clip(x.folder, 40); if ('caption' in x) it.caption = clip(x.caption, 3000); if ('name' in x && x.name) it.name = clip(x.name, 160); if ('title' in x) it.title = clip(x.title, 160);
    await put(ns, 'items', it.id, it); return it;
  },
  async libItemDelete(p, ctx) {
    const m = await needMe(p, ctx), ns = LIBNS(m.email), it = await doc(ns, 'items', p.id); if (!it) return { ok: true };
    if ((it.entered || []).length) { const live = await liveEntries(it); if (live.length) throw new Error('This is entered in ' + live.map(e => e.catName + ' (' + e.cname + ')').join(', ') + '. Remove it from ' + (live.length === 1 ? 'that entry' : 'those entries') + ' first.'); }
    await drop(ns, 'items', it.id); if (it.path) await db().files.remove([it.path]).catch(() => {}); return { ok: true };
  },
  async libUrl(p, ctx) {
    const m = await needMe(p, ctx), it = await doc(LIBNS(m.email), 'items', p.id); if (!it || !it.path) throw new Error('That file is gone.');
    return { url: await db().files.signDownload(it.path, p.download ? it.name : '') };
  },

  /* ----- entering: portfolio pieces into contests, by student or by category. Entries link to the portfolio's file; nothing is copied. ----- */
  async enterItems(p, ctx) {
    const rec = await needContest(p), m = await needMe(p, ctx), cfg = await config(rec); let reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register your school first.');
    const divs = cfg.divisions || [], libNs = LIBNS(m.email), lib = await col(libNs, 'items'), now = clock();
    const want = (Array.isArray(p.items) ? p.items : []).slice(0, 300).map(x => ({ x, it: x.lib ? lib[x.lib] : null, cat: cfg.cats.find(c => c.id === x.cat), name: clip(String(x.name || p.name || '').trim(), 160), div: divs.includes(x.div) ? x.div : divs.includes(p.div) ? p.div : (divs[0] || '') }));
    const out = want.map(() => ({ ok: false })), roster = (reg.roster || []).map(r => Object.assign({}, r)), students = (reg.students || []).slice();
    want.forEach((w, i) => {
      try {
        if (!w.name) throw new Error('Pick a student.'); if (!w.cat) throw new Error('Pick a contest.');
        if (w.x.lib && !w.it) throw new Error('That portfolio piece is gone.');
        if (w.it) {
          if (w.cat.kind !== 'upload') throw new Error(w.cat.name + ' doesn\'t take files or links.');
          if (w.it.type === 'link' && w.cat.accept === 'file') throw new Error(w.cat.name + ' takes files, not links.');
          if (w.it.type === 'file' && w.cat.accept === 'link') throw new Error(w.cat.name + ' takes links, not files.');
          if (w.it.type === 'file' && w.cat.area === 'photo' && !/^image\//.test(w.it.mime)) throw new Error(w.cat.name + ' takes photos.');
          checkCatOpen(cfg, w.cat, now);
        } else if (w.cat.kind === 'upload' && !L.regOpen(cfg, now)) throw new Error('Add a piece of work for ' + w.cat.name + '.');      // while registration is open, a student can be entered now and send work later
        let row = roster.find(r => r.cat === w.cat.id && lc(r.name) === lc(w.name) && !r.dropped);
        if (!row) {
          if (!L.regOpen(cfg, now)) throw new Error(`${w.name} isn't entered in ${w.cat.name}, and registration closed ${L.niceDate(cfg.dates.regDeadline)}.`);
          const n = roster.filter(r => r.cat === w.cat.id && !r.dropped).length; if (w.cat.perSchool && n >= w.cat.perSchool) throw new Error(`${w.cat.name} allows ${w.cat.perSchool} per school.`);
          row = { id: uid(10), cat: w.cat.id, name: w.name, div: w.div }; roster.push(row);
        } else if (w.x.div && divs.includes(w.x.div) && row.div !== w.x.div && L.regOpen(cfg, now)) row.div = w.x.div;
        if (!students.some(s2 => lc(s2.name) === lc(w.name))) students.push({ name: w.name, div: w.div, self: !!w.x.self });
        w.row = row.id; out[i].ok = true;
      } catch (e) { out[i].error = e.message; }
    });
    const changed = JSON.stringify(roster) !== JSON.stringify(reg.roster || []) || students.length !== (reg.students || []).length;
    if (changed) reg = await saveReg(rec, { roster, students }, reg, false, m.email);
    const ns = NS(rec.id), works = {}, marks = {};
    for (let i = 0; i < want.length; i++) {
      const w = want[i]; if (!out[i].ok) continue;
      const row = reg.roster.find(r => r.id === w.row); out[i].num = row.num; out[i].cat = w.cat.name; out[i].row = row.id;
      if (!w.it) continue;
      try {
        const cat = w.cat, it = w.it;
        const wk = works[row.id] = works[row.id] || (await doc(ns, 'work', row.id)) || { row: row.id, reg: reg.id, cat: row.cat, num: row.num, data: {} };
        if ([].concat(wk.uploads || [], wk.links || []).some(u => u.lib === it.id)) throw new Error('That piece is already in this entry.');
        checkRoom(cat, wk);
        const caption = clip(w.x.caption != null ? w.x.caption : it.caption, 3000);
        if (it.type === 'link') wk.links = (wk.links || []).concat({ id: uid(8), url: it.url, title: it.title || '', caption, at: clock(), lib: it.id, owner: m.email });
        else {
          const meta = { w: it.w || 0, h: it.h || 0, taken: it.taken || '', gray: !!it.gray, caption };
          wk.uploads = (wk.uploads || []).concat(Object.assign({ path: it.path, name: it.name, type: it.mime, size: it.size, at: clock(), lib: it.id, owner: m.email, pages: it.fromPages || '' }, meta, { k: (wk.uploads || []).length + 1, checks: L.photoChecks(cfg, cat, meta) }));
        }
        (marks[it.id] = marks[it.id] || []).push({ c: rec.id, cname: cfg.name, slug: rec.slug, row: row.id, cat: cat.id, catName: cat.name, num: row.num });
      } catch (e) { out[i].ok = false; out[i].error = e.message; }
    }
    for (const wk of Object.values(works)) await put(ns, 'work', wk.row, wk);
    for (const [id, list] of Object.entries(marks)) { const it = lib[id]; it.entered = (it.entered || []).filter(e => !list.some(x => x.c === e.c && x.row === e.row)).concat(list); await put(libNs, 'items', id, it); }
    return { results: out, entered: out.filter(x => x.ok).length };
  },

  /* ----- a contest manager downloads entries: copies to their computer; the school's portfolio keeps the originals ----- */
  async entryFiles(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), list = [];
    for (const cat of D.cfg.cats) {
      if (p.cat && p.cat !== cat.id) continue;
      for (const reg of Object.values(D.regs)) for (const r of reg.roster || []) {
        if (r.cat !== cat.id || r.dropped) continue; const w = D.work[r.id] || {}, fs = [].concat(w.uploads || [], w.scans || []);
        fs.forEach((f, k) => list.push({ cat: cat.name, num: r.num + (fs.length > 1 ? '-' + (k + 1) : ''), name: r.name, school: reg.school, div: r.div || '', path: f.path, file: f.name || '', type: f.type || '', caption: f.caption || '' }));
        for (const l of w.links || []) list.push({ cat: cat.name, num: r.num, name: r.name, school: reg.school, div: r.div || '', link: l.url, title: l.title || '' });
      }
    }
    const sig = await db().files.signMany(list.filter(x => x.path).map(x => x.path).slice(0, 3000));
    for (const x of list) if (x.path) { x.url = sig[x.path] || ''; delete x.path; }
    return { contest: D.cfg.name, files: list };
  },

  /* ----- a test meet: fake schools, students, files and judges to try every part of the site ----- */
  async seedTestMeet(p, ctx) {
    const m = await needMe(p, ctx); await needCanHost(p, ctx); await throttle('seed:' + m.email, 8, 3600);
    return seedTest(m, String(p.template || 'virtual'));
  },
  /* ----- the site manager's area ----- */
  async siteLoad(p, ctx) {
    await needSite(p, ctx); const sc = await siteCfg(ctx), all = Object.values(await col(CL, 'contests'));
    const contests = await Promise.all(all.map(async r => {
      const rs = await rows(NS(r.id)), live = c => rs.filter(x => x.col === c && !x.deleted && x.data).map(x => x.data), cfg = (live('config')[0]) || null, regs = live('regs');
      return { id: r.id, slug: r.slug, name: cfg ? cfg.name : r.name, owner: r.owner, hosts: r.hosts || [], hostName: r.hostName || '', test: !!r.test, hidden: !!r.hidden, draft: !!r.draft, created: r.created || 0,
        status: cfg ? publicContest(r, cfg).status : 'closed', windowStart: cfg ? cfg.dates.windowStart : '', schools: regs.length, entries: regs.reduce((n, x) => n + (x.roster || []).filter(y => !y.dropped).length, 0), judges: live('judges').length };
    }));
    contests.sort((a, b) => (a.test - b.test) || String(b.windowStart).localeCompare(String(a.windowStart)) || a.name.localeCompare(b.name));
    const people = {}; for (const c of contests) for (const e of [c.owner].concat(c.hosts).map(lc).filter(Boolean)) (people[e] = people[e] || []).push({ slug: c.slug, name: c.name, test: c.test });
    return { owners: siteAdmins(), managers: sc.managers, settings: { name: sc.name, notice: sc.notice, hostMode: sc.hostMode, hostList: sc.hostList, starter: sc.starter }, defaultName: SITE_NAME,
      contests, hosts: Object.entries(people).map(([email, list]) => ({ email, contests: list, approved: sc.hostList.includes(email) })).sort((a, b) => a.email.localeCompare(b.email)) };
  },
  async siteSave(p, ctx) {
    const m = await needSite(p, ctx), sc = Object.assign(SDEF(), (await doc(CL, 'site', 'main')) || {}), x = p.settings || {}, emails = v => [...new Set((Array.isArray(v) ? v : emailList(v)).map(lc).filter(isEmail))].slice(0, 500);
    if ('name' in x) sc.name = clip(String(x.name || '').trim(), 60);
    if ('notice' in x) sc.notice = clip(String(x.notice || '').trim(), 600);
    if ('hostMode' in x) sc.hostMode = x.hostMode === 'approved' ? 'approved' : 'open';
    if ('hostList' in x) sc.hostList = emails(x.hostList);
    if ('starter' in x) sc.starter = (Array.isArray(x.starter) ? x.starter : String(x.starter || '').split('\n')).map(t => clip(String(t).trim(), 300)).filter(Boolean).slice(0, 200);
    if (p.addManager) { const e = lc(p.addManager); if (!isEmail(e)) throw new Error('Type the new site manager\'s email.'); if (!sc.managers.includes(e) && !siteAdmins().includes(e)) sc.managers.push(e); }
    if (p.removeManager) { const e = lc(p.removeManager); if (siteAdmins().includes(e)) throw new Error('That\'s a site owner, set in Vercel\'s ADMIN_EMAILS setting. Change it there.'); if (e === m.email && !siteAdmins().includes(m.email)) throw new Error('You can\'t remove yourself. Ask another site manager.'); sc.managers = sc.managers.filter(x2 => x2 !== e); }
    if (p.approveHost) { const e = lc(p.approveHost); if (isEmail(e) && !sc.hostList.includes(e)) sc.hostList.push(e); }
    if (p.unapproveHost) sc.hostList = sc.hostList.filter(x2 => x2 !== lc(p.unapproveHost));
    sc.updatedBy = m.email; sc.at = clock();
    await put(CL, 'site', 'main', sc); return { ok: true };
  },
  async siteContest(p, ctx) {
    await needSite(p, ctx); const rec = await needContest(p);
    if (p.remove) { if (lc(p.confirm) !== lc(rec.name) && lc(p.confirm) !== lc(rec.slug)) throw new Error('Type the contest\'s name to delete it.'); await drop(CL, 'contests', rec.id); return { removed: true }; }
    if ('hidden' in p) rec.hidden = !!p.hidden;
    if (p.owner) { const e = lc(p.owner); if (!isEmail(e)) throw new Error('Type the new manager\'s email.'); if (rec.owner && rec.owner !== e) rec.hosts = [...new Set((rec.hosts || []).concat(rec.owner))].filter(x => x !== e); rec.owner = e; }
    if (Array.isArray(p.hosts)) rec.hosts = [...new Set(p.hosts.map(lc).filter(isEmail))].filter(x => x !== rec.owner).slice(0, 20);
    await put(CL, 'contests', rec.id, rec); return { ok: true };
  },
  async deleteTest(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); if (!rec.test) throw new Error('Only test meets can be deleted here.');
    await drop(CL, 'contests', rec.id); return { ok: true };
  },

  /* ----- email ----- */
  async mailLoad(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); const D = await loadAll(rec), g = mailGroups(D);
    const log = Object.values((await col(NS(rec.id), 'mail')) || {}).sort((a, b) => b.at - a.at).slice(0, 30);
    return { configured: mailReady(), from: process.env.EMAIL_FROM || '', groups: Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { label: v.label, count: v.list.length, emails: v.list.map(x => x.email) }])), log, autoMail: !!D.J.autoMail, links: mailLinks(D), deadline: D.J.deadline || '', hostName: rec.hostName || '' };
  },
  async mailSend(p, ctx) {
    const rec = await needContest(p); await needHost(p, ctx, rec); await throttle('mail:' + rec.id, 30, 3600);
    const D = await loadAll(rec), g = mailGroups(D);
    g.custom = { label: 'Addresses typed in', list: [...new Set(String(p.to || '').toLowerCase().split(/[\s,;]+/).filter(isEmail))].slice(0, 300).map(email => ({ email, name: '' })) };
    const grp = g[p.group]; if (!grp) throw new Error('Pick who gets this.');
    const subject = clip(p.subject, 200).trim(), body = clip(p.body, 20000).trim(); if (!subject || !body) throw new Error('Add a subject and a message.');
    const msgs = grp.list.map(x => ({ to: x.email, subject: fill(subject, x, D), text: fill(body, x, D) }));
    if (!msgs.length) throw new Error('Nobody is in that group yet.');
    if (!mailReady()) return { configured: false, to: msgs.map(x => x.to), subject: msgs[0].subject, text: fill(body, { name: '' }, D) };
    const r = await sendMail(msgs);
    await put(NS(rec.id), 'mail', uid(10), { at: clock(), group: grp.label, subject, count: r.sent, failed: r.failed });
    return { configured: true, sent: r.sent, failed: r.failed };
  }
});

/* ----- email helpers: sent through Resend when RESEND_API_KEY and EMAIL_FROM are set ----- */
const mailReady = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
async function sendMail(msgs) {
  let sent = 0, failed = 0;
  for (let i = 0; i < msgs.length; i += 100) {
    const chunk = msgs.slice(i, i + 100).map(x => Object.assign({ from: process.env.EMAIL_FROM, to: [x.to], subject: x.subject, text: x.text }, process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}));
    const r = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(chunk) }).catch(() => null);
    if (r && r.ok) sent += chunk.length; else failed += chunk.length;
  }
  return { sent, failed };
}
function mailLinks(D) {
  const base = (process.env.SITE_URL || 'https://journalism-contests.vercel.app').replace(/\/$/, ''), s = D.rec.slug;
  return { contest: `${base}/#/c/${s}`, school: `${base}/#/c/${s}/school`, judge: `${base}/#/c/${s}/judge`, results: `${base}/#/c/${s}/results` };
}
function fill(t, x, D) {
  const lk = mailLinks(D);
  return String(t).replace(/\{name\}/g, x.name || 'there').replace(/\{school\}/g, x.school || '').replace(/\{contest\}/g, D.cfg.name).replace(/\{deadline\}/g, D.J.deadline ? L.niceDate(D.J.deadline) : 'the deadline')
    .replace(/\{judgeLink\}/g, lk.judge).replace(/\{schoolLink\}/g, lk.school).replace(/\{resultsLink\}/g, lk.results).replace(/\{contestLink\}/g, lk.contest).replace(/\{host\}/g, D.rec.hostName || 'The host');
}
function mailGroups(D) {
  const regs = Object.values(D.regs), judges = Object.values(D.judges);
  const uniq = list => { const seen = new Set(); return list.filter(x => x.email && isEmail(x.email) && !seen.has(x.email) && seen.add(x.email)); };
  const adv = rs => uniq(rs.map(r => ({ email: lc(r.email), name: r.adviser || '', school: r.school })));
  const jud = js => uniq(js.map(j => ({ email: lc(j.email), name: j.name || '' })));
  const workLeft = j => D.cfg.cats.some(cat => { const cj = D.J.cats[cat.id]; if (!cj || !(cj.judges || []).concat(cj.tiebreak || []).includes(j.id) || cj.final) return false; return !(D.jsub[mkey(j.id, cat.id, cj.round || 1)] || {}).submittedAt; });
  return {
    advisers: { label: 'Every school', list: adv(regs) },
    unpaid: { label: 'Schools that haven\'t paid', list: adv(regs.filter(r => ((r.pay || {}).status || 'unpaid') === 'unpaid')) },
    judges: { label: 'Every approved judge', list: jud(judges.filter(j => j.status === 'approved')) },
    judgesLeft: { label: 'Judges with work left', list: jud(judges.filter(j => j.status === 'approved' && workLeft(j))) },
    unsigned: { label: 'Judges who haven\'t signed the agreement', list: (D.J.agreement || []).length ? jud(judges.filter(j => !j.signed)) : [] },
    pendingJudges: { label: 'Judges waiting for approval', list: jud(judges.filter(j => j.status !== 'approved')) }
  };
}
async function autoMail(rec, what, jud) {
  if (!mailReady()) return;
  const D = await loadAll(rec), lk = mailLinks(D);
  if (what === 'approved' && jud) await sendMail([{ to: jud.email, subject: `You're approved to judge ${D.cfg.name}`, text: `Hi ${jud.name || ''},\n\nThanks for judging ${D.cfg.name}. Your contests and deadlines are here:\n${lk.judge}\n\n${D.rec.hostName || ''}` }]);
  if (what === 'toJudges' && Array.isArray(jud)) await sendMail(jud.filter(Boolean).map(j => ({ to: j.email, subject: `Entries are ready to judge: ${D.cfg.name}`, text: `Hi ${j.name || ''},\n\nEntries for ${D.cfg.name} are ready for you. Your contests and due dates are here:\n${lk.judge}\n\n${D.rec.hostName || ''}` })));
  if (what === 'results') await sendMail(mailGroups(D).advisers.list.map(x => ({ to: x.email, subject: `Results are posted: ${D.cfg.name}`, text: `Hi ${x.name || ''},\n\nResults for ${D.cfg.name} are posted. Your students' awards and the judges' comments are on your school page:\n${lk.school}\n\nAll winners: ${lk.results}\n\n${D.rec.hostName || ''}` })));
}

/* ===================== test meet generator ===================== */
const zlib = require('zlib');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
/* A made-up sports photo: sky, field, players and a ball, different for every seed. */
function samplePng(w, h, seed) {
  const r = rng(seed), hue = () => [40 + r() * 200, 40 + r() * 200, 40 + r() * 200].map(Math.round);
  const sky1 = hue(), sky2 = [235, 240, 250], grass = [30 + r() * 60, 110 + r() * 80, 40 + r() * 40], sun = { x: r() * w, y: r() * h * 0.3, r: 20 + r() * 30 };
  const people = Array.from({ length: 2 + Math.floor(r() * 3) }, () => ({ x: r() * w * 0.8 + w * 0.1, y: h * (0.45 + r() * 0.2), s: 0.6 + r() * 0.8, c: hue() }));
  const ball = { x: r() * w, y: h * (0.2 + r() * 0.4), r: 8 + r() * 8 }, raw = Buffer.alloc((w * 3 + 1) * h), horizon = h * 0.62;
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      let c;
      if (y < horizon) { const t = y / horizon; c = sky1.map((v, i) => v * (1 - t) + sky2[i] * t); } else c = grass.map(v => v * (0.85 + 0.15 * Math.sin(x / 9)));
      if ((x - sun.x) ** 2 + (y - sun.y) ** 2 < sun.r ** 2) c = [255, 220, 120];
      for (const p of people) { const bw = 18 * p.s, bh = 70 * p.s; if (Math.abs(x - p.x) < bw / 2 && y > p.y && y < p.y + bh) c = p.c; if ((x - p.x) ** 2 + (y - p.y + 10 * p.s) ** 2 < (11 * p.s) ** 2) c = [230, 190, 160]; }
      if ((x - ball.x) ** 2 + (y - ball.y) ** 2 < ball.r ** 2) c = [250, 250, 250];
      const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
async function samplePdf(pages, label, seed) {
  const PDFLib = require('../lib/pdf-lib.min.js'), r = rng(seed), d = await PDFLib.PDFDocument.create(), f = await d.embedFont(PDFLib.StandardFonts.HelveticaBold), g = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const pg = d.addPage([612, 792]), col = () => PDFLib.rgb(0.2 + r() * 0.7, 0.2 + r() * 0.7, 0.2 + r() * 0.7);
    pg.drawRectangle({ x: 36, y: 430, width: 540, height: 300, color: col() });
    pg.drawRectangle({ x: 36, y: 220, width: 260, height: 190, color: col() }); pg.drawRectangle({ x: 316, y: 220, width: 260, height: 190, color: col() });
    pg.drawText(label, { x: 48, y: 690, size: 26, font: f, color: PDFLib.rgb(1, 1, 1) });
    for (let k = 0; k < 6; k++) pg.drawText('Sample copy for testing. This text stands in for a story, captions and a headline.', { x: 36, y: 190 - k * 16, size: 11, font: g });
    if (pages > 1) pg.drawText(String(i + 1), { x: 296, y: 30, size: 14, font: f });
  }
  return Buffer.from(await d.save());
}
const STORY = 'Students at Cedar Ridge High School will have an extra 30 minutes for lunch starting in January after the school board approved a new bell schedule Tuesday night.\n\nThe change follows a semester-long survey in which 71 percent of students said lunch lines left them less than 10 minutes to eat.\n\n"We heard them," Principal Dana Ortiz said. "Tutorials move to the end of the day, and lunch gets the time it needs."\n\nNot everyone agrees. Math teacher Sam Patel said the later dismissal will cut into practice time for athletes.\n\nThe schedule takes effect Jan. 6.';
const HEADS = [['Board adds 30 minutes to lunch', 'Students say longer break overdue', 'Teachers worry about later end'], ['New schedule starts Jan. 6', 'Tutorials move to end of day']];
async function seedTest(m, key) {
  const t = T.makeTemplate(key), today = L.centralDay(clock()), day = d => { const x = new Date(today + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
  t.name = 'Test meet: ' + t.name; t.payGate = false;
  t.dates = { regDeadline: day(14), windowStart: day(-1), windowEnd: day(14), photoStart: day(-90), photoEnd: day(14), payDeadline: day(30) };
  for (const c of t.cats) { c.opens = ''; c.closes = ''; }
  const all = await col(CL, 'contests'), used = new Set(Object.values(all).map(x => x.slug)); let slug = slugify('test ' + t.name), n = 2; while (used.has(slug)) slug = slugify('test ' + t.name) + '-' + n++;
  const rec = { id: uid(10), slug, name: t.name, owner: m.email, hosts: [], hostName: 'Test host', created: clock(), test: true }, ns = NS(rec.id), cfg = cleanConfig({}, Object.assign(t, { name: t.name }));
  const rowsOut = [], doc2 = (meet, c, id, data) => rowsOut.push({ meet, col: c, id, data, deleted: false, updated_at: clock() });
  doc2(CL, 'contests', rec.id, rec); doc2(ns, 'config', 'main', cfg);
  // what gets entries: every timed contest, one sent-in contest per area, a portfolio and an in-person contest
  const timed = cfg.cats.filter(c => ['writing', 'headline', 'copyedit'].includes(c.kind)).slice(0, 6), ups = [];
  for (const a of Object.keys(L.AREAS)) { const c = cfg.cats.find(x => x.kind === 'upload' && x.area === a && !(x.pieces > 1)); if (c) ups.push(c); }
  const port = cfg.cats.find(c => c.kind === 'upload' && c.pieces > 1), live = cfg.cats.find(c => c.kind === 'inperson'), seeded = timed.concat(ups, port ? [port] : [], live ? [live] : []);
  for (const c of timed) {
    if (c.kind === 'writing') doc2(ns, 'prompts', c.id, { text: 'FACT SHEET (sample for testing)\n\nThe Cedar Ridge ISD board voted 5-2 Tuesday to add 30 minutes to lunch starting Jan. 6. Tutorials move to 3:45 p.m.\n\nPrincipal Dana Ortiz: "We heard them."\n\nMath teacher Sam Patel: "Athletes lose practice time."', notes: 'Look for a strong lead and both sides.' });
    if (c.kind === 'headline') doc2(ns, 'prompts', c.id, { stories: [{ spec: 'Write a 1-line main headline counting 26-34 and a 2-line secondary headline with each line counting 26-34', text: STORY, lines: L.parseHeadSpec('Write a 1-line main headline counting 26-34 and a 2-line secondary headline with each line counting 26-34') }, { spec: 'Write a 2-line headline with each line counting 22-28', text: 'The new schedule begins Jan. 6, with tutorials moved to the end of the day.', lines: L.parseHeadSpec('Write a 2-line headline with each line counting 22-28') }] });
    if (c.kind === 'copyedit') doc2(ns, 'prompts', c.id, { parts: { p1: 'There are {less|fewer*} students this year.\nThe team {has*|have} won {its*|their} third title.\nShe {laid*|lay} the papers on the desk.', p2: 'The principle said that alot of students was late to class on monday.', key2: 'principal; a lot; were; Monday', p3: 'Their going to the game at 7 pm friday, the coach said.', key3: "They're; 7 p.m. Friday" } });
  }
  // files: a small pool, shared across the test entries
  const pool = [], pdfs = [], put2 = async (name, buf, type) => { const path = rec.id + '/photo/' + uid(12) + '-' + name; await db().files.put(path, buf, type); return { path, name, type, size: buf.length }; };
  for (let i = 0; i < 8; i++) pool.push(await put2('sample-photo-' + (i + 1) + '.png', samplePng(480, 320, 1000 + i), 'image/png'));
  for (let i = 0; i < 3; i++) pdfs.push(await put2('sample-entry-' + (i + 1) + '.pdf', await samplePdf(1, 'Sample entry ' + (i + 1), 77 + i), 'application/pdf'));
  const LINKS = { video: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', audio: 'https://www.youtube.com/watch?v=YE7VzlLtp-4', online: 'https://example.com/sample-story' };
  const schools = [{ school: 'Your Test High School', adviser: m.name || 'You', email: m.email, pay: 'unpaid' }, { school: 'Lakeview High (sample)', adviser: 'Pat Lakeview', email: 'pat.lakeview@example.test', pay: 'paid' },
    { school: 'Riverside High (sample)', adviser: 'Rae Riverside', email: 'rae.riverside@example.test', pay: 'proof' }, { school: 'Cedar Ridge High (sample)', adviser: 'Cy Cedar', email: 'cy.cedar@example.test', pay: 'paid' }];
  const first = ['Ava', 'Ben', 'Cam', 'Dee', 'Eli', 'Fay', 'Gus', 'Hana', 'Ira', 'Jo', 'Kai', 'Lia'], divs = cfg.divisions || [], regs = [], works = {};
  let pi = 0;
  schools.forEach((s, si) => {
    const reg = { id: uid(10), owner: s.email, email: s.email, school: s.school, adviser: s.adviser, conf: cfg.conferences[si % cfg.conferences.length], created: clock(), pay: { status: s.pay }, roster: [], bill: {} };
    for (const c of seeded) {
      const k = c === port ? (si < 2 ? 1 : 0) : c.kind === 'upload' ? 1 + (si % 2) : 2;
      for (let j = 0; j < Math.min(k, c.perSchool || 9); j++) reg.roster.push({ id: uid(10), cat: c.id, name: first[(si * 3 + j + seeded.indexOf(c)) % first.length] + ' ' + s.school.split(' ')[0], div: divs.length ? divs[(si + j) % Math.min(2, divs.length)] : '' });
    }
    L.assignNumbers(cfg, regs, reg); regs.push(reg); doc2(ns, 'regs', reg.id, reg);
    for (const r of reg.roster) {
      const c = cfg.cats.find(x => x.id === r.cat), w = { row: r.id, reg: reg.id, cat: c.id, num: r.num, data: {} };
      if (c.kind === 'writing') { w.data = { text: STORY.replace('Cedar Ridge', s.school.split(' ')[0]) }; w.started = w.savedAt = w.submittedAt = clock(); }
      else if (c.kind === 'headline') { w.data = { heads: HEADS }; w.started = w.savedAt = w.submittedAt = clock(); }
      else if (c.kind === 'copyedit') { w.data = { p1: [1, 0, si % 2], p2: { strokes: [{ pts: [[40, 30], [80, 34]], n: 1 }], texts: [{ x: 60, y: 20, t: 'principal', n: 2 }], stamps: [{ s: 'caps', x: 300, y: 30, n: 3 }], seq: 3 }, p3: { strokes: [], texts: [{ x: 20, y: 14, t: "They're", n: 1 }], stamps: [], seq: 1 } }; w.started = w.savedAt = w.submittedAt = clock(); }
      else if (c.kind === 'upload') {
        const howMany = c.pieces > 1 ? c.pieces : (c.maxPer && c.maxPer < 2 ? 1 : 2);
        for (let q = 0; q < howMany; q++) {
          if (c.accept === 'link') { w.links = (w.links || []).concat({ id: uid(8), url: LINKS[c.area] || LINKS.online + '-' + q, title: 'Sample ' + (c.area === 'video' ? 'video' : c.area === 'audio' ? 'episode' : 'page') + ' ' + (q + 1), caption: '', at: clock() + q }); continue; }
          const f = c.area === 'photo' || (c.area === 'design' && q % 2) ? pool[(pi++) % pool.length] : pdfs[(pi++) % pdfs.length];
          if ((w.uploads || []).some(u => u.path === f.path)) continue;
          const meta = /^image/.test(f.type) ? { w: 480, h: 320, taken: day(-3 - q), gray: false, caption: c.caption === 'none' ? '' : 'Sample caption: a player reaches for the ball during the second half Friday. "We never quit," the coach said.' } : { w: 0, h: 0, taken: '', gray: false, caption: '' };
          w.uploads = (w.uploads || []).concat(Object.assign({ path: f.path, name: f.name, type: f.type, size: f.size, at: clock() + q, k: (w.uploads || []).length + 1 }, meta, { checks: L.photoChecks(cfg, c, meta) }));
        }
      }
      works[r.id] = w; doc2(ns, 'work', r.id, w);
    }
  });
  // judges: three made-up judges plus you (tied to your own test school, so you never see its entries)
  const judges = [{ name: 'Sample Judge One', email: 'judge.one@example.test' }, { name: 'Sample Judge Two', email: 'judge.two@example.test' }, { name: 'Sample Judge Three', email: 'judge.three@example.test' }]
    .map((j, i) => Object.assign({ id: uid(10), status: 'approved', affil: i === 2 ? [regs[1].id] : [], areas: [], agree: true, created: clock(), bio: 'Made up for testing.' }, j));
  judges.push({ id: uid(10), name: (m.name || 'You') + ' (you)', email: m.email, status: 'approved', affil: [regs[0].id], areas: [], agree: true, created: clock() });
  for (const j of judges) doc2(ns, 'judges', j.id, j);
  const J = Object.assign(JDEF(), { deadline: day(21), library: ['Strong lead', 'Watch the background', 'Tighten the crop', 'Great quote', 'Check AP style'], feedback: 'with-results', cats: {} });
  for (const c of seeded) J.cats[c.id] = { judges: judges.map(j => j.id), tiebreak: [], deadline: '', round: 1, finals: [], final: null, need: 0 };
  doc2(ns, 'judging', 'main', J);
  // the made-up judges have already judged, so results have something to add up; your marks are left for you
  const D = { rec, cfg, regs: Object.fromEntries(regs.map(r => [r.id, r])), work: works, judges: {}, marks: {}, jsub: {}, J }, aw = awardsOf(cfg), mode = L.modeFor(aw.method, 1, aw.levels), lv = aw.levels.length;
  judges.slice(0, 3).forEach((j, ji) => {
    const r = rng(500 + ji);
    for (const c of seeded) {
      const es = entriesOf(D, c.id).filter(e => !conflicted(j, e)), order = es.map(e => e.row).sort(() => r() - 0.5);
      es.forEach(e => {
        const mk = { judge: j.id, row: e.row, cat: c.id, round: 1, at: clock(), thumb: 0, level: null, rank: null, score: null, comment: ['Strong work. The lead pulls me in.', 'Good start; tighten the crop.', 'Nice moment. Watch the background.'][Math.floor(r() * 3)], pins: [] };
        const pos = order.indexOf(e.row);
        if (mode === 'thumb') mk.thumb = r() < 0.7 ? 1 : -1;
        else if (mode === 'rate') mk.level = r() < 0.85 ? Math.floor(r() * lv) : -1;
        else if (mode === 'place') mk.level = pos < lv ? pos : -1;
        else if (mode === 'rank') mk.rank = pos < lv ? pos + 1 : 0;
        else if (mode === 'score') mk.score = Math.round((0.55 + r() * 0.45) * (+aw.max || 100));
        doc2(ns, 'marks', mkey(j.id, e.row, 1), mk);
      });
      doc2(ns, 'jsub', mkey(j.id, c.id, 1), { judge: j.id, cat: c.id, round: 1, submittedAt: clock() });
    }
  });
  // a sample library for you: two students' photos, a yearbook PDF to pick pages from, and a website link
  const lns = LIBNS(m.email), lroot = libDir(m.email), haveSample = Object.values(await col(lns, 'folders')).some(f => f.name === 'Sample: 2027 Yearbook');
  if (!haveSample) {
  const f1 = libFolder({ name: 'Sample: Ava Test', kind: 'student', div: divs[0] || '' }), f2 = libFolder({ name: 'Sample: Ben Test', kind: 'student', div: divs[1] || divs[0] || '' }), f3 = libFolder({ name: 'Sample: 2027 Yearbook', kind: 'publication' });
  for (const f of [f1, f2, f3]) doc2(lns, 'folders', f.id, f);
  for (let i = 0; i < 6; i++) {
    const path = lroot + '/' + uid(12) + '-sample-' + (i + 1) + '.png', buf = samplePng(480, 320, 2000 + i); await db().files.put(path, buf, 'image/png');
    doc2(lns, 'items', uid(10), { id: undefined, folder: i < 3 ? f1.id : f2.id, type: 'file', path, name: 'sample-' + (i + 1) + '.png', mime: 'image/png', size: buf.length, at: clock() + i, w: 480, h: 320, taken: day(-2 - i), gray: false, caption: 'Sample caption ' + (i + 1) + ': a player celebrates a goal Friday. "It felt amazing," she said.' });
  }
  const yb = await samplePdf(12, 'Sample yearbook', 99), ypath = lroot + '/' + uid(12) + '-sample-yearbook.pdf'; await db().files.put(ypath, yb, 'application/pdf');
  doc2(lns, 'items', uid(10), { folder: f3.id, type: 'file', path: ypath, name: 'Sample 2027 Yearbook.pdf', mime: 'application/pdf', size: yb.length, pages: 12, at: clock() });
  doc2(lns, 'items', uid(10), { folder: f3.id, type: 'link', url: 'https://example.com/', title: 'Sample news site', name: 'Sample news site', caption: '', at: clock() });
  }
  for (const r of rowsOut) if (r.col === 'items' && r.data && !r.data.id) r.data.id = r.id;
  for (let i = 0; i < rowsOut.length; i += 250) await db().upsert(rowsOut.slice(i, i + 250));
  return { id: rec.id, slug, schools: regs.length, entries: regs.reduce((t, r) => t + r.roster.length, 0) };
}
