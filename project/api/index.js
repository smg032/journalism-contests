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
    points: (Array.isArray(a.points) ? a.points : []).map(n => Math.max(0, Math.min(100, +n || 0))).slice(0, 12), sweeps: clip(a.sweeps, 80), rounds: clip(a.rounds, 600) };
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
const FILE_RULES = { prompt: { mb: 40, types: /^(application\/pdf|image\/(png|jpeg))$/ }, scan: { mb: 40, types: /^(application\/pdf|image\/(png|jpeg|heic|heif))$/ }, photo: { mb: 200, types: /^(application\/pdf|image\/(png|jpeg|gif|tiff|heic|heif)|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/ }, proof: { mb: 15, types: /^(application\/pdf|image\/(png|jpeg))$/ } };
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
  async contest(p) { const rec = await needContest(p); return publicContest(rec, await config(rec)); },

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
    if (!ok && path.includes('/prompt/')) {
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
