/* ---------- Shared contest logic: the browser and the server run this same file ---------- */
const KINDS = { writing: 'Timed writing', headline: 'Headline writing', copyedit: 'Copy editing', upload: 'Sent in (files or links)', inperson: 'In person (host enters results)' };
const AREAS = { writing: 'Writing', design: 'Design', photo: 'Photography', video: 'Video and broadcast', audio: 'Podcast and audio', online: 'Online and social media', publication: 'Whole publication', portfolio: 'Portfolio or application' };
const ACCEPTS = { file: 'File', link: 'Link', both: 'File or link' };
const LINK_AREAS = ['video', 'audio', 'online'];
const CONFERENCES = ['1A', '2A', '3A', '4A', '5A', '6A', 'Private school', 'Middle school'];
const pad3 = n => String(n).padStart(3, '0');
const money = n => '$' + (Math.round((+n || 0) * 100) / 100).toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const catSlug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'contest';

function catDefaults(c) {
  const k = c.kind || 'writing';
  return Object.assign({
    id: catSlug(c.name), name: 'New contest', kind: k, area: k === 'upload' ? 'photo' : 'writing',
    fee: k === 'upload' ? 5 : 10, minutes: k === 'writing' ? 45 : k === 'headline' ? 30 : k === 'copyedit' ? 15 : 0,
    prefix: 'X', start: 1, prompt: k !== 'upload', capture: false, orient: 'any', bw: 'yes', caption: 'none', maxMB: 25, rules: '',
    accept: '', pieces: 1, maxPer: 0, perSchool: 0, team: 1, onsite: false, opens: '', closes: ''  // team 0 = any number of students
  }, c, { accept: c.accept || (LINK_AREAS.includes(c.area) ? 'link' : ['photo', 'design'].includes(c.area || (k === 'upload' ? 'photo' : '')) ? 'file' : 'both') });
}
/* What one entry is, in words: "1 photo", "portfolio of 10 files", "link". */
function entryWord(cat) {
  if (cat.kind === 'inperson') return 'in person';
  if (cat.kind !== 'upload') return (cat.minutes || 0) + ' minutes, timed';
  const what = cat.accept === 'link' ? 'link' : cat.area === 'photo' ? 'photo' : cat.accept === 'both' ? 'file or link' : 'file';
  return cat.pieces > 1 ? `set of ${cat.pieces} ${cat.accept === 'link' ? 'links' : cat.area === 'photo' ? 'photos' : 'files'}` : what;
}
/* Billing: single items are billed as they come in; sets, timed and in-person contests by the entry. */
const billsPerItem = cat => cat.kind === 'upload' && !(cat.pieces > 1);

/* The Caney Creek-style virtual meet: five UIL writing events plus design and photo contests. */
function virtualMeetTemplate(year) {
  const y = +year || new Date().getFullYear() + 1;
  const W = (id, name, minutes, prefix, start) => catDefaults({ id, name, kind: id === 'headline' ? 'headline' : id === 'copy' ? 'copyedit' : 'writing', area: 'writing', minutes, prefix, start, fee: 10 });
  const D = (id, name, prefix, extra) => catDefaults(Object.assign({ id, name, kind: 'upload', area: 'design', prefix, fee: 5, prompt: true }, extra || {}));
  const P = (id, name, prefix, extra) => catDefaults(Object.assign({ id, name, kind: 'upload', area: 'photo', prefix, fee: 5, prompt: false, capture: true, bw: 'no', caption: 'full' }, extra || {}));
  return {
    name: 'Virtual Journalism Meet ' + y,
    intro: 'Compete in UIL-style writing events without the travel, and stretch your staff heading into deadline season. Contest rules, upload instructions and contest windows are strictly followed.',
    dates: { regDeadline: y + '-01-22', windowStart: y + '-01-25', windowEnd: y + '-01-29', photoStart: (y - 1) + '-12-01', photoEnd: y + '-01-29', payDeadline: y + '-02-05' },
    payGate: true,
    pay: { payTo: '', address: '', memo: 'Virtual Journalism Meet', note: 'Entries are judged only once payment or proof that payment is on the way (a PO or a note from your finance office) is in.' },
    conferences: CONFERENCES.slice(),
    cats: [
      W('news', 'News Writing', 45, 'N', 1), W('feature', 'Feature Writing', 60, 'F', 1), W('editorial', 'Editorial Writing', 45, 'E', 1),
      W('headline', 'Headline Writing', 30, 'H', 1), W('copy', 'Copy Editing', 15, 'C', 1),
      D('illustration', 'Editorial Illustration', 'ILL'), D('module', 'Secondary/Module Design', 'SEC'),
      D('spread', 'Yearbook Spread (traditional)', 'YBT'), D('showstopper', 'Yearbook Spread (showstopper)', 'YBS'),
      P('env-portrait', 'Environmental Portrait', 'ENV', { prompt: true, orient: 'horizontal', bw: 'yes', caption: 'name' }),
      P('studio-portrait', 'Studio Portrait', 'STU', { prompt: true, bw: 'yes', caption: 'name' }),
      P('thematic', 'Thematic Photography', 'THM', { prompt: true, bw: 'yes' }),
      P('photo-story', 'Photo Story', 'PST', { prompt: true }),
      P('sports-action', 'Sports Action', 'SPA'), P('sports-reaction', 'Sports Reaction', 'SPR'),
      P('academic', 'Academic', 'ACA'), P('student-life', 'Clubs & Student Life', 'CSL'), P('performance', 'Performance', 'PRF')
    ]
  };
}
function blankTemplate(year) { const t = virtualMeetTemplate(year); t.name = 'New contest'; t.intro = ''; t.cats = []; return t; }

/* ---- dates: contest days are Central time ---- */
function centralDay(t) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); }
function weekday(iso) { if (!iso) return ''; return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }); }
function niceDate(iso) { if (!iso) return 'not set'; return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }); }
const regOpen = (cfg, t) => !cfg.dates.regDeadline || centralDay(t) <= cfg.dates.regDeadline;
const windowOpen = (cfg, t) => { const d = centralDay(t); return !!cfg.dates.windowStart && d >= cfg.dates.windowStart && (!cfg.dates.windowEnd || d <= cfg.dates.windowEnd); };
const promptsOut = (cfg, t) => !!cfg.dates.windowStart && centralDay(t) >= cfg.dates.windowStart;
const windowOver = (cfg, t) => !!cfg.dates.windowEnd && centralDay(t) > cfg.dates.windowEnd;
/* A contest can keep its own dates inside the window (monthly themes, early deadlines). */
function catDates(cfg, cat) {
  const a = [cfg.dates.windowStart, cat.opens].filter(Boolean).sort().pop() || '', b = [cfg.dates.windowEnd, cat.closes].filter(Boolean).sort()[0] || '';
  return { from: a, to: b };
}
const catOpen = (cfg, cat, t) => { const { from, to } = catDates(cfg, cat), d = centralDay(t); return !!from && d >= from && (!to || d <= to); };

/* ---- headlines: UIL counts every letter, number, space, punctuation mark and symbol as 1 ---- */
function headlineCount(s) { return [...String(s || '').trim()].length; }
function lineStatus(text, min, max) {
  const n = headlineCount(text);
  if (!n) return { n, state: 'empty', label: `0 of ${min}–${max}` };
  if (n < min) return { n, state: 'under', label: `${n} · ${min - n} under` };
  if (n > max) return { n, state: 'over', label: `${n} · ${n - max} over` };
  return { n, state: 'ok', label: `${n} · in range` };
}
/* Turn a UIL-style instruction into lines: "1-line main headline counting 14-20 and a 2-line secondary headline with each line counting 18-24". */
function parseHeadSpec(spec) {
  const out = [], s = String(spec || '').replace(/[–—]/g, '-').toLowerCase();
  const parts = s.split(/\band\b/);
  for (const part of parts) {
    const m = /(\d+)\s*-\s*line\s+(main|secondary)?\s*headline[^0-9]*?(\d+)\s*-\s*(\d+)/.exec(part);
    if (!m) continue;
    const n = Math.min(+m[1], 6), kind = m[2] || '', min = +m[3], max = +m[4];
    for (let i = 1; i <= n; i++) out.push({ label: kind === 'main' ? (n > 1 ? `Main, line ${i}` : 'Main headline') : kind === 'secondary' ? (n > 1 ? `Secondary, line ${i}` : 'Secondary headline') : (n > 1 ? `Line ${i}` : 'Headline'), min, max });
  }
  return out;
}

/* ---- copy editing Part 1: "There are {less|fewer*} than 50 students." The star marks the key. ---- */
function parseChoiceLine(line) {
  const m = /^(.*?)\{([^}]+)\}(.*)$/.exec(String(line || '').trim());
  if (!m) return null;
  const opts = m[2].split('|').map(x => x.trim()).filter(Boolean);
  const key = opts.findIndex(o => /\*$/.test(o));
  return { before: m[1], after: m[3], choices: opts.map(o => o.replace(/\*$/, '').trim()), key };
}
function parseChoices(text) { return String(text || '').split(/\n+/).map(parseChoiceLine).filter(Boolean); }
function gradePart1(items, answers) { let right = 0; items.forEach((it, i) => { if (it.key >= 0 && answers && answers[i] === it.key) right++; }); return { right, of: items.filter(it => it.key >= 0).length }; }

/* What students and advisers may see of a prompt: never the answer key or judge notes. */
function publicPrompt(cat, pr) {
  if (!pr) return null;
  const o = { text: pr.text || '', files: (pr.files || []).map(f => ({ path: f.path, name: f.name, type: f.type, size: f.size })) };
  if (cat.kind === 'headline') o.stories = (pr.stories || []).map(st => ({ text: st.text || '', spec: st.spec || '', lines: (st.lines || []).map(l => ({ label: l.label, min: l.min, max: l.max })) }));
  if (cat.kind === 'copyedit') o.parts = { p1: parseChoices((pr.parts || {}).p1).map(it => ({ before: it.before, after: it.after, choices: it.choices })), p2: ((pr.parts || {}).p2 || ''), p3: ((pr.parts || {}).p3 || '') };
  return o;
}

/* ---- contestant numbers: prefix plus a running number per contest, kept for good once given ---- */
function assignNumbers(cfg, allRegs, reg) {
  for (const row of reg.roster || []) {
    if (row.num) continue;
    const cat = (cfg.cats || []).find(c => c.id === row.cat); if (!cat) continue;
    let max = (+cat.start || 1) - 1;
    for (const r of allRegs) for (const x of r.roster || []) if (x.cat === cat.id && x.n > max) max = x.n;
    for (const x of reg.roster) if (x.cat === cat.id && x.n > max) max = x.n;
    row.n = max + 1; row.num = (cat.prefix || '') + pad3(row.n);
  }
  return reg;
}

/* ---- invoices: one price list drives everything ---- */
function invoiceLines(cfg, reg, uploadsByRow) {
  const lines = [];
  for (const cat of cfg.cats || []) {
    const rows = (reg.roster || []).filter(r => r.cat === cat.id && !r.dropped);
    if (!rows.length) continue;
    const qty = billsPerItem(cat) ? rows.reduce((n, r) => n + ((uploadsByRow && uploadsByRow[r.id]) || 0), 0) : rows.length;
    lines.push({ cat: cat.id, name: cat.name, qty, fee: +cat.fee || 0, amount: qty * (+cat.fee || 0), perUpload: billsPerItem(cat), unit: billsPerItem(cat) ? entryWord(cat) : '' });
  }
  if (+cfg.schoolFee > 0 && (reg.roster || []).some(r => !r.dropped)) lines.unshift({ cat: '', name: 'School entry fee', qty: 1, fee: +cfg.schoolFee, amount: +cfg.schoolFee, perUpload: false, unit: '' });
  return { lines, total: lines.reduce((t, l) => t + l.amount, 0) };
}

/* ---- photo rule checks, from what the browser reads out of the file ---- */
function photoChecks(cfg, cat, m) {
  const out = [];
  if (cat.capture && cfg.dates.photoStart) {
    if (!m.taken) out.push('No capture date in the file. Judges may ask for the original.');
    else if (m.taken < cfg.dates.photoStart || (cfg.dates.photoEnd && m.taken > cfg.dates.photoEnd)) out.push(`Taken ${m.taken}, outside the shooting window (${cfg.dates.photoStart} to ${cfg.dates.photoEnd}).`);
  }
  if (m.w && m.h) {
    if (cat.orient === 'horizontal' && m.h > m.w) out.push('This contest asks for a horizontal photo.');
    if (cat.orient === 'vertical' && m.w > m.h) out.push('This contest asks for a vertical photo.');
  }
  if (cat.bw === 'no' && m.gray) out.push('Black and white is not allowed in this contest.');
  const cap = String(m.caption || '').trim();
  if (cat.caption === 'full' && cap.length < 40) out.push('Caption needs the full story: action, background and a quote.');
  if (cat.caption === 'full' && cap && !/["“”]/.test(cap)) out.push('Caption has no direct quote.');
  if (cat.caption === 'name' && !cap) out.push('Caption needs at least the subject\'s name.');
  return out;
}


/* ===================== judging ===================== */
const METHODS = { place: 'Place', rate: 'Rate', rank: 'Rank', screen: 'Screen, then place', select: 'Select finalists, then award', score: 'Score' };
const twoRounds = m => m === 'screen' || m === 'select';
/* Judges each entry needs by default: two for a screen (a third breaks a split), three for a UIL-style ranking. */
const judgesNeeded = (m, cat) => (cat && +cat.need) || (m === 'screen' ? 2 : m === 'rank' ? 3 : 1);
/* The last level repeats when it is an honorable mention or a merit certificate; places above it go to one entry each. */
const repeatLast = levels => /honorable|mention|merit|\bhm\b/i.test(levels[levels.length - 1] || '');
/* After a screen or selection, ordinal levels (1st, Winner, Best of Show) are placed; others (Gold Crown, Pacemaker) are rated. */
const finalsMode = levels => /\b(1st|first|winner|best of show)\b/i.test(levels[0] || '') ? 'place' : 'rate';
const modeFor = (method, round, levels) => twoRounds(method) ? (round > 1 ? finalsMode(levels) : 'thumb') : method;
function levelForScore(avg, cutoffs) { if (avg == null || !cutoffs || !cutoffs.length) return -1; for (let i = 0; i < cutoffs.length; i++) if (avg >= cutoffs[i]) return i; return -1; }
/* Combine every judge's marks into one line per entry with a proposed award (an index into levels, or -1). */
function tally(mode, levels, rows, marks, aw) {
  const L2 = levels.length, by = {}; for (const r of rows) by[r] = [];
  for (const m of marks) if (by[m.row]) by[m.row].push(m);
  const maxN = Math.max(1, ...rows.map(r => by[r].length));
  const out = rows.map(r => {
    const ms = by[r], o = { row: r, n: ms.length, proposed: -1 };
    if (mode === 'thumb') { o.up = ms.filter(m => m.thumb > 0).length; o.down = ms.filter(m => m.thumb < 0).length; o.status = !(o.up + o.down) ? 'waiting' : o.up > o.down ? 'advance' : o.down > o.up ? 'out' : 'split'; o.key = o.up - o.down; }
    else if (mode === 'rate') { const v = ms.map(m => m.level).filter(x => x >= 0).sort((a, b) => a - b), all = ms.filter(m => m.level != null); o.levels = ms.map(m => m.level); o.proposed = v.length && v.length * 2 >= all.length ? v[Math.floor((v.length - 1) / 2)] : -1; o.key = o.proposed < 0 ? -99 : -o.proposed; }
    else if (mode === 'place') { o.levels = ms.map(m => m.level); o.key = ms.reduce((t, m) => t + (m.level >= 0 ? L2 - m.level : 0), 0); o.best = Math.min(99, ...ms.map(m => m.level >= 0 ? m.level : 99)); }
    else if (mode === 'rank') { const n = L2, J = Math.max(ms.length, ((aw || {}).judgesFor || {})[r] || maxN); o.ranks = ms.map(m => m.rank || 0); const ranked = o.ranks.filter(x => x > 0); o.sum = ranked.reduce((t, x) => t + x, 0) + (J - ranked.length) * (n + 1); o.firsts = ranked.filter(x => x === 1).length; o.key = -o.sum; }
    else if (mode === 'score') { const v = ms.map(m => m.score).filter(x => x != null && x !== '' && !isNaN(x)).map(Number); o.scores = v; o.avg = v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null; o.key = o.avg == null ? -1e9 : o.avg; o.proposed = levelForScore(o.avg, (aw || {}).cutoffs); }
    return o;
  });
  if (mode === 'place' || mode === 'rank') {
    out.sort((a, b) => b.key - a.key || (mode === 'place' ? a.best - b.best : b.firsts - a.firsts));
    const rep = mode === 'place' && repeatLast(levels), single = rep ? L2 - 1 : L2; let k = 0;
    if (mode === 'place' && maxN === 1) { for (const o of out) o.proposed = o.levels.length ? o.levels[0] : -1; }      // one judge: their call stands
    else for (const o of out) {
      const marked = mode === 'place' ? o.key > 0 : o.ranks.some(x => x > 0);
      if (!marked) continue;
      if (rep && mode === 'place' && o.best === L2 - 1) { o.proposed = L2 - 1; continue; }
      if (k < single) o.proposed = k++; else if (rep) o.proposed = L2 - 1;
    }
  } else out.sort((a, b) => b.key - a.key);
  return out;
}
/* Sweepstakes: points per award, added up by school. */
function sweeps(points, finals) {
  const t = {}; for (const f of finals) if (f.level >= 0 && points[f.level]) { const k = f.school || '?'; t[k] = (t[k] || 0) + (+points[f.level] || 0); }
  return Object.entries(t).map(([school, pts]) => ({ school, pts })).sort((a, b) => b.pts - a.pts);
}
/* Video links that can play inside the judging screen. */
function embedUrl(u) {
  let m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(u || ''); if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1];
  m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u || ''); if (m) return 'https://player.vimeo.com/video/' + m[1];
  m = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u || ''); if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
  return '';
}

if (typeof module !== 'undefined') module.exports = { METHODS, twoRounds, judgesNeeded, repeatLast, finalsMode, modeFor, levelForScore, tally, sweeps, embedUrl, KINDS, AREAS, ACCEPTS, LINK_AREAS, entryWord, billsPerItem, catDates, catOpen, CONFERENCES, pad3, money, catSlug, catDefaults, virtualMeetTemplate, blankTemplate, centralDay, weekday, niceDate, regOpen, windowOpen, promptsOut, windowOver, headlineCount, lineStatus, parseHeadSpec, parseChoiceLine, parseChoices, gradePart1, publicPrompt, assignNumbers, invoiceLines, photoChecks };
