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
const siteAdmins = () => [...new Set(emailList(process.env.ADMIN_EMAILS).concat(emailList(process.env.OWNER_EMAILS)))];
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
    const data = await fn(p || {}, ctx);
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
  try { await db().all(CL); out.db = true; } catch (e) { out.dbError = why(e); }
  try { await db().files.signUpload('_health/check.txt'); out.files = true; } catch (e) { out.filesError = why(e); }
  try { const b = await db().files.probeBatch(); out.judgeFiles = b === true; if (b !== true) out.judgeFilesError = why(b); } catch (e) { out.judgeFiles = false; out.judgeFilesError = why(e); }
  out.ok = out.db && out.files;
  return out;
}
function readJson(req) { return new Promise((ok, bad) => { let s = ''; req.on('data', c => { s += c; if (s.length > 5e6) bad(new Error('too big')); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { bad(e); } }); req.on('error', bad); }); }

/* ---------- storage ---------- */
async function rows(ns) { return db().all(ns); }
async function col(ns, c) { const m = {}; for (const r of await rows(ns)) if (r.col === c && !r.deleted && r.data) m[r.id] = r.data; return m; }
async function doc(ns, c, id) { const r = (await rows(ns)).find(x => x.col === c && x.id === id); return r && !r.deleted ? r.data : null; }
async function put(ns, c, id, data) { await db().upsert([{ meet: ns, col: c, id, data, deleted: false, updated_at: clock() }]); }
async function drop(ns, c, id) { await db().upsert([{ meet: ns, col: c, id, data: null, deleted: true, updated_at: clock() }]); }
async function throttle(key, max, secs) { if (!(await db().bump(key, max, secs))) throw new Error('Too many tries. Wait a few minutes and try again.'); }
const NS = id => 'c:' + id;

/* ---------- people ---------- */
async function me(p, ctx) {
  if (ctx.me !== undefined) return ctx.me;
  ctx.me = null; if (!p.jwt) return null;
  const u = await db().authUser(p.jwt), email = lc(u && u.email);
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
async function isHost(p, ctx, rec) { const m = await me(p, ctx); return !!m && (siteAdmins().includes(m.email) || hostsOf(rec).includes(m.email)); }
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
  jresult: { mb: 100, types: /^(application\/pdf|image\/(png|jpeg|heic|heif)|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/msword|text\/plain)$/ } };
const safeName = s => String(s || 'file').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);

const API = {
  async config() {
    const ready = !!process.env.MOCK_STORE || !!(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY));
    return { site: SITE_NAME, ready, supabaseUrl: process.env.MOCK_STORE ? '/__mockauth' : (process.env.SUPABASE_URL || ''), anonKey: process.env.SUPABASE_ANON_KEY || '' };
  },
  async whoami(p, ctx) {
    const m = await me(p, ctx); if (!m) return null;
    const all = await col(CL, 'contests'), admin = siteAdmins().includes(m.email);
    const hosting = Object.values(all).filter(r => admin || hostsOf(r).includes(m.email)).map(r => ({ id: r.id, slug: r.slug, name: r.name }));
    const entered = [];
    for (const r of Object.values(all)) { const regs = await regsAll(r); if (Object.values(regs).some(x => ownsReg(x, m.email))) entered.push({ id: r.id, slug: r.slug, name: r.name }); }
    return { email: m.email, name: m.name, admin, hosting, entered };
  },
  async contests() {
    const all = await col(CL, 'contests'), out = [];
    for (const r of Object.values(all)) { if (r.test || r.hidden) continue; const c = await doc(NS(r.id), 'config', 'main'); if (c) out.push(publicContest(r, c)); }
    return out.sort((a, b) => String(a.dates.windowStart).localeCompare(String(b.dates.windowStart)));
  },
  async contest(p) { const rec = await needContest(p); return Object.assign(publicContest(rec, await config(rec)), { released: !!(await judgingDoc(rec)).released }); },

  /* ----- hosts ----- */
  async createContest(p, ctx) {
    const m = await needMe(p, ctx); await throttle('newc:' + m.email, 10, 3600);
    const t = T.makeTemplate(p.template || 'virtual');
    const name = clip(p.name || t.name, 120), all = await col(CL, 'contests');
    let slug = slugify(p.slug || name), n = 2; const used = new Set(Object.values(all).map(x => x.slug)); while (used.has(slug)) slug = slugify(p.slug || name) + '-' + n++;
    const rec = { id: uid(10), slug, name, owner: m.email, hosts: [], hostName: clip(p.hostName, 120), created: clock(), test: !!p.test };
    await put(CL, 'contests', rec.id, rec);
    await put(NS(rec.id), 'config', 'main', cleanConfig({}, Object.assign(t, { name })));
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
    if (J.released) out.results = await adviserResults(rec, cfg, J, reg);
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
    const cur = await myReg(p, ctx, rec);
    return saveReg(rec, p.reg, cur, false, m.email);
  },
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
    const rec = await needContest(p), kind = p.kind, rule = FILE_RULES[kind]; if (!rule) throw new Error('Unknown upload.');
    const type = String(p.type || ''), size = +p.size || 0;
    if (!rule.types.test(type)) throw new Error('That kind of file can\'t be uploaded here. Use PDF, JPG or PNG' + (kind === 'photo' ? ', or a Word file for writing. Videos and podcasts go in as links.' : '.'));
    await allowUpload(p, ctx, rec, kind, size, rule);
    const path = rec.id + '/' + kind + '/' + uid(12) + '-' + safeName(p.name);
    await put(NS(rec.id), 'pending', path.replace(/\//g, '~'), { path, kind, by: (ctx.me && ctx.me.email) || '', at: clock(), target: clip(p.target, 40) });
    return Object.assign({ path }, await db().files.signUpload(path, type));
  },
  async attachFile(p, ctx) {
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
    w.links = (w.links || []).filter(l => l.id !== p.id); await put(ns, 'work', w.row, w); return { ok: true };
  },
  async removeUpload(p, ctx) {
    const rec = await needContest(p), cfg = await config(rec), reg = await myReg(p, ctx, rec); if (!reg) throw new Error('Register first.');
    const ns = NS(rec.id), w = await doc(ns, 'work', p.row); if (!w || w.reg !== reg.id) throw new Error('Not found.');
    const cat = cfg.cats.find(c => c.id === w.cat); if (cat && cat.kind === 'upload') checkCatOpen(cfg, cat, clock()); else if (L.windowOver(cfg, clock())) throw new Error('The contest window has closed.');
    for (const k of ['uploads', 'scans']) w[k] = (w[k] || []).filter(f => f.path !== p.path);
    (w.uploads || []).forEach((u, i) => { u.k = i + 1; });
    await put(ns, 'work', w.row, w); await db().files.remove([p.path]); return { ok: true };
  },
  async fileUrl(p, ctx) {
    const rec = await needContest(p), path = String(p.path || ''), ns = NS(rec.id);
    if (!path.startsWith(rec.id + '/')) throw new Error('Not found.');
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
  reg.roster = reg.roster || []; reg.updated = now;
  L.assignNumbers(cfg, Object.values(all).filter(r => r.id !== reg.id), reg);
  await put(ns, 'regs', reg.id, reg);
  const work = {}; for (const w of Object.values(await workAll(rec))) if (w.reg === reg.id) work[w.row] = w;
  return Object.assign(regView(cfg, reg, work), { fresh });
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
const catJ = (J, id) => (J.cats[id] = Object.assign({ judges: [], tiebreak: [], deadline: '', round: 1, finals: [], final: null, need: 0 }, J.cats[id] || {}));
const isHeld = (cfg, reg) => !!cfg.payGate && ((reg.pay || {}).status || 'unpaid') === 'unpaid';
const awardsOf = cfg => Object.assign({ method: 'place', levels: ['1st', '2nd', '3rd', 'Honorable mention'], points: [], cutoffs: [], max: 100 }, cfg.awards || {});
const mkey = (jid, row, round) => jid + '~' + row + '~' + round;
/* What judges judge. Timed contests and multi-piece entries: one per student. Single photos, files and links: each one is its own entry (SA001-1, SA001-2). */
function entriesOf(D, catId) {
  const cat = D.cfg.cats.find(c => c.id === catId) || {}, perItem = cat.kind === 'upload' && !(cat.pieces > 1), out = [];
  for (const reg of Object.values(D.regs)) for (const r of reg.roster || []) {
    if (r.cat !== catId || r.dropped) continue;
    const base = { num: r.num, name: r.name, div: r.div || '', reg: reg.id, school: reg.school, held: isHeld(D.cfg, reg), base: r.id };
    if (!perItem) { out.push(Object.assign({ row: r.id }, base)); continue; }
    const w = D.work[r.id] || {}, items = [].concat((w.uploads || []).map(f => ({ key: f.path.split('/').pop().slice(0, 12), file: f.path, at: f.at || 0 })), (w.links || []).map(l => ({ key: l.id, link: l.id, at: l.at || 0 }))).sort((a, b) => a.at - b.at);
    items.forEach((it, k) => out.push(Object.assign({}, base, { row: r.id + '.' + it.key, num: items.length > 1 ? r.num + '-' + (k + 1) : r.num, item: it })));
  }
  return out.sort((a, b) => String(a.num).localeCompare(String(b.num), undefined, { numeric: true }));
}
const conflicted = (jud, e) => (jud.affil || []).includes(e.reg);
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
      const c2 = catJ(D.J, cat.id), q = queueFor(D, jud, cat), mode = L.modeFor(aw.method, c2.round, aw.levels);
      out.cats.push({ id: cat.id, name: cat.name, kind: cat.kind, area: cat.area, round: c2.round, mode, count: q.length, done: q.filter(e => markDone(mode, D.marks[mkey(jud.id, e.row, c2.round)])).length,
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
      return { id: cat.id, name: cat.name, area: cat.area, entries: live.length, held: es.length - live.length, need, uncovered, judges: cj.judges, tiebreak: cj.tiebreak, deadline: cj.deadline, round: cj.round, final: !!cj.final, sub };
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
    await put(NS(rec.id), 'judging', 'main', J); return Object.assign({}, J, { cats: undefined });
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
    if (x.status) jud.status = ['approved', 'pending'].includes(x.status) ? x.status : jud.status;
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
    out.released = !!D.J.released; out.feedback = D.J.feedback;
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
    return { released: true, name: D.cfg.name, levels: aw.levels, cats, sweeps: aw.points && aw.points.length ? L.sweeps(aw.points, allFinals(D)) : [], sweepsName: aw.sweeps || '' };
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
