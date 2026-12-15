/* ---------- Base: state, helpers, sign-in, server calls, uploads ---------- */
const S = { me: null, site: 'Deadline', route: [], data: {}, ui: {}, busy: false };
const LS = 'deadline.v1';
function lsGet(k, d) { try { const v = localStorage.getItem(LS + '.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function lsSet(k, v) { try { if (v == null) localStorage.removeItem(LS + '.' + k); else localStorage.setItem(LS + '.' + k, JSON.stringify(v)); } catch (e) { /* storage off */ } }
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;
const rid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const clone = o => JSON.parse(JSON.stringify(o));
function fmtTime(ms) { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
function fmtStamp(ts) { return ts ? new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
function ago(ts, now) { const s = Math.max(0, Math.round(((now || Date.now()) - ts) / 1000)); return s < 5 ? 'just now' : s < 60 ? s + ' seconds ago' : s < 3600 ? Math.round(s / 60) + ' min ago' : fmtStamp(ts); }

/* ----- server ----- */
const Api = {
  skew: 0,
  async call(action, p) {
    const q = Object.assign({}, p || {}); const jwt = await Auth.token(); if (jwt) q.jwt = jwt;
    let r; try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, p: q }) }); }
    catch (e) { throw new Error('Can\'t reach the site. Check your internet connection.'); }
    let j; try { j = await r.json(); } catch (e) { throw new Error('The site had a problem (' + r.status + '). Try again in a moment.'); }
    if (j.now) this.skew = j.now - Date.now();
    if (!j.ok) throw new Error(j.error || 'Something went wrong.');
    return j.data;
  },
  now() { return Date.now() + this.skew; }
};
const Auth = {
  cfg: null,
  async conf() { if (!this.cfg) { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'config', p: {} }) }); const j = await r.json(); if (!j.ok) throw new Error(j.error); this.cfg = j.data; } return this.cfg; },
  get() { return lsGet('auth', null); },
  save(j) { lsSet('auth', { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || '' }); },
  async token() {
    const a = this.get(); if (!a) return null;
    if (Date.now() < a.exp - 60000) return a.access;
    try {
      const c = await this.conf();
      const r = await fetch(c.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: c.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: a.refresh }) });
      if (!r.ok) throw new Error('expired'); const j = await r.json(); this.save(j); return j.access_token;
    } catch (e) { lsSet('auth', null); return null; }
  },
  async signIn(email, pw) {
    const c = await this.conf(); if (!c.supabaseUrl || !c.anonKey) throw new Error('Sign-in isn\'t set up yet. Add the Supabase settings in Vercel.');
    const r = await fetch(c.supabaseUrl + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: c.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error_description || j.msg || 'That email and password didn\'t work.');
    this.save(j);
  },
  async signUp(email, pw, data) {
    const c = await this.conf();
    const r = await fetch(c.supabaseUrl + '/auth/v1/signup?redirect_to=' + encodeURIComponent(location.origin + '/'), { method: 'POST', headers: { apikey: c.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw, data }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(/already/i.test(j.msg || j.error_description || '') ? 'That email already has an account. Sign in instead. (Meet Manager accounts work here too.)' : (j.msg || j.error_description || 'The account could not be created.'));
    const sess = j.access_token ? j : j.session; if (sess && sess.access_token) { this.save(sess); return true; }
    return false;
  },
  async recover(email) {
    const c = await this.conf();
    const r = await fetch(c.supabaseUrl + '/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + '/'), { method: 'POST', headers: { apikey: c.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    if (!r.ok && r.status !== 429) { const j = await r.json().catch(() => ({})); throw new Error(j.msg || j.error_description || 'The reset email could not be sent.'); }
  },
  async setPassword(pw) {
    const c = await this.conf(), t = await this.token(); if (!t) throw new Error('That reset link has expired. Ask for a new one.');
    const r = await fetch(c.supabaseUrl + '/auth/v1/user', { method: 'PUT', headers: { apikey: c.anonKey, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.msg || j.error_description || 'The password could not be saved.'); }
  },
  fromHash() {      // links in confirmation and password-reset emails land here with #access_token=...
    const h = location.hash || ''; if (!/access_token=|error_description=/.test(h)) return null;
    const q = new URLSearchParams(h.replace(/^#\/?/, ''));
    if (q.get('error_description')) { history.replaceState(null, '', location.pathname + location.search + '#/signin'); return { error: q.get('error_description') }; }
    this.save({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: +q.get('expires_in') || 3600 });
    const type = q.get('type');
    history.replaceState(null, '', location.pathname + location.search + (type === 'recovery' ? '#/newpw' : '#/'));
    return { type };
  },
  signOut() { lsSet('auth', null); S.me = null; }
};

/* ----- files: the browser sends bytes straight to storage with a short-lived link ----- */
async function uploadFile(file, p, onProgress) {
  const u = await Api.call('uploadUrl', Object.assign({ name: file.name, type: file.type || 'application/octet-stream', size: file.size }, p));
  await new Promise((ok, bad) => {
    const x = new XMLHttpRequest(); x.open(u.method || 'PUT', u.url);
    for (const [k, v] of Object.entries(u.headers || {})) x.setRequestHeader(k, v);
    x.upload.onprogress = e => { if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : bad(new Error('The upload failed (' + x.status + '). Try again.')));
    x.onerror = () => bad(new Error('The upload stopped. Check your connection and try again.'));
    x.send(file);
  });
  return Api.call('attachFile', Object.assign({ path: u.path, name: file.name, type: file.type, size: file.size }, p));
}
async function openFile(c, path, extra) { const r = await Api.call('fileUrl', Object.assign({ c, path }, extra || {})); window.open(r.url, '_blank', 'noopener'); }

/* Photo facts the rules care about: capture date, size and whether it is black and white. */
async function readPhoto(file) {
  const out = { w: 0, h: 0, taken: '', gray: false };
  try { out.taken = exifDate(await file.slice(0, 256 * 1024).arrayBuffer()); } catch (e) { /* no EXIF */ }
  if (!/^image\/(jpeg|png)$/.test(file.type)) return out;
  try {
    const url = URL.createObjectURL(file), img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    out.w = img.naturalWidth; out.h = img.naturalHeight;
    const cv = document.createElement('canvas'), k = Math.min(1, 96 / Math.max(out.w, out.h)); cv.width = Math.max(1, Math.round(out.w * k)); cv.height = Math.max(1, Math.round(out.h * k));
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height); const d = g.getImageData(0, 0, cv.width, cv.height).data;
    let spread = 0; for (let i = 0; i < d.length; i += 4) spread = Math.max(spread, Math.abs(d[i] - d[i + 1]), Math.abs(d[i + 1] - d[i + 2]), Math.abs(d[i] - d[i + 2]));
    out.gray = spread < 12; URL.revokeObjectURL(url);
  } catch (e) { /* not an image the browser can draw */ }
  return out;
}
function exifDate(buf) {
  const v = new DataView(buf); if (v.getUint16(0) !== 0xFFD8) return '';
  let o = 2;
  while (o + 4 < v.byteLength) {
    const mk = v.getUint16(o), len = v.getUint16(o + 2);
    if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
      const t = o + 10, le = v.getUint16(t) === 0x4949, u16 = x => v.getUint16(x, le), u32 = x => v.getUint32(x, le);
      const str = (x, n) => { let s = ''; for (let i = 0; i < n; i++) { const ch = v.getUint8(x + i); if (!ch) break; s += String.fromCharCode(ch); } return s; };
      const scan = (ifd, want) => { const n = u16(t + ifd); for (let i = 0; i < n; i++) { const e = t + ifd + 2 + i * 12, tag = u16(e); if (want.includes(tag)) return { tag, val: u32(e + 8), cnt: u32(e + 4) }; } return null; };
      const sub = scan(u32(t + 4), [0x8769]); let hit = sub && scan(sub.val, [0x9003]);
      if (!hit) hit = scan(u32(t + 4), [0x0132]);
      if (hit) { const s = str(t + hit.val, 19); const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(s); if (m) return m[1] + '-' + m[2] + '-' + m[3]; }
      return '';
    }
    o += 2 + len;
  }
  return '';
}

/* ----- small UI pieces ----- */
function toast(msg, kind, ms) {
  const box = $('#toasts'); if (!box) return; const t = document.createElement('div');
  t.className = 'toast ' + (kind || ''); t.textContent = msg; box.querySelectorAll('.toast.wait').forEach(x => x.remove()); box.appendChild(t); setTimeout(() => t.remove(), ms || 4200);
}
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="mbox${/^<div class="wide"/.test(html) ? ' big' : ''}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; const f = m.querySelector('input,textarea,select,button'); if (f) f.focus(); }
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
function ask(text, yes) { return new Promise(ok => { modal(`<p>${esc(text)}</p><div class="row end"><button class="btn" data-act="askNo">Cancel</button><button class="btn primary" data-act="askYes">${esc(yes || 'OK')}</button></div>`); S._ask = ok; }); }
const field = (label, inner, hint) => `<label class="fld"><span>${esc(label)}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const inp = (name, val, attrs) => `<input name="${name}" value="${esc(val == null ? '' : val)}" ${attrs || ''}>`;
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
function formData(form) { const o = {}; for (const el of form.elements) if (el.name) o[el.name] = el.type === 'checkbox' ? el.checked : el.value; return o; }
function mdLite(s) { return esc(s).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join(''); }
