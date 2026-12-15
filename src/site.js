/* ---------- Site managers: every contest, who can host, site managers, site settings ---------- */
const SITETABS = [['contests', 'Contests'], ['hosts', 'Contest managers'], ['managers', 'Site managers'], ['settings', 'Settings']];
async function siteView() {
  if (!S.me.admin) return page('Site manager', `<section class="card narrow"><h1>Site manager</h1><p>${esc(S.me.email)} isn't a site manager. A site manager can add you from their Site managers page.</p><p><a class="btn" href="#/">Front page</a></p></section>`);
  const D = S.data.site = S.data.site && !S.ui.reload ? S.data.site : await Api.call('siteLoad', {}); S.ui.reload = false;
  const t = S.ui.sitetab || 'contests';
  const body = { contests: siteContests, hosts: siteHosts, managers: siteManagers, settings: siteSettings }[t](D);
  return page('Site manager', `<section class="hero"><h1>Site manager</h1><p class="muted">${plural(D.contests.filter(c => !c.test).length, 'contest')}, ${plural(D.contests.filter(c => c.test).length, 'test meet')}, ${plural(D.hosts.length, 'contest manager')}.</p></section>
    <nav class="tabs">${SITETABS.map(([k, l]) => `<button class="tab${k === t ? ' on' : ''}" data-act="sitetab" data-k="${k}">${l}</button>`).join('')}</nav>
    <label class="tabsel"><span>Section</span><select data-chg="sitetabSel" aria-label="Section">${SITETABS.map(([k, l]) => opt(k, l, t)).join('')}</select></label>${body}`);
}
ACT.sitetab = el => { S.ui.sitetab = el.dataset.k; S.ui.reload = true; render(); };
CHG.sitetabSel = el => ACT.sitetab({ dataset: { k: el.value } });
const sre = async p => { await p; S.ui.reload = true; render(); };

function siteContests(D) {
  const f = S.ui.siteFind || '', show = S.ui.siteShow || 'real', list = D.contests.filter(c => (show === 'all' || (show === 'test') === c.test) && (!f || (c.name + ' ' + c.owner + ' ' + c.hostName).toLowerCase().includes(f.toLowerCase())));
  const row = c => `<li class="sc"><div class="row"><div class="grow"><b>${esc(c.name)}</b>${c.test ? ' <span class="tag">Test meet</span>' : c.draft ? ' <span class="tag draft">Draft</span>' : ''}${c.hidden ? ' <span class="tag">Hidden</span>' : ''} ${c.draft ? '' : `<span class="tag ${c.status}">${statusWord(c.status)}</span>`}<br>
      <span class="muted small">${esc(c.hostName || '')}${c.hostName ? ' · ' : ''}manager ${esc(c.owner)}${c.hosts.length ? ` + ${plural(c.hosts.length, 'co-host')}` : ''} · ${plural(c.schools, 'school')}, ${plural(c.entries, 'entry', 'entries')}, ${plural(c.judges, 'judge')}</span></div>
      ${c.draft ? `<button class="btn small primary" data-act="sitePub" data-id="${c.id}" data-k="1">Publish</button>` : ''}<a class="btn small${c.draft ? '' : ' primary'}" href="#/host/${esc(c.slug)}">Open as manager</a></div>
    <details><summary class="link small">More</summary><div class="row tight wrap">
      <a class="btn small" href="#/c/${esc(c.slug)}">Public page</a>
 ${c.test || c.draft ? '' : `<button class="btn small" data-act="sitePub" data-id="${c.id}" data-k="0">Unpublish</button>`}
      ${c.test ? '' : `<button class="btn small" data-act="siteHide" data-id="${c.id}" data-k="${c.hidden ? 0 : 1}">${c.hidden ? 'Show on the front page' : 'Hide from the front page'}</button>`}
      <form class="row tight" data-form="siteOwner" data-id="${c.id}">${inp('owner', '', 'type="email" placeholder="New manager\'s email" required aria-label="New manager for ' + esc(c.name) + '"')}<button class="btn small">Change manager</button></form>
      <button class="btn small bad" data-act="siteDel" data-id="${c.id}" data-name="${esc(c.name)}">Delete</button></div>
      <p class="muted small">Changing the manager keeps the old one as a co-host, so nothing is lost. Remove co-hosts from the contest's Setup tab.</p></details></li>`;
  return `<section class="card"><div class="row"><input type="search" class="grow" placeholder="Find a contest, manager or host" value="${esc(f)}" data-inp="siteFind" aria-label="Find a contest">
    <select data-chg="siteShow" aria-label="Which contests">${opt('real', 'Contests', show)}${opt('test', 'Test meets', show)}${opt('all', 'Everything', show)}</select></div>
    ${list.length ? `<ul class="plain sclist">${list.map(row).join('')}</ul>` : '<p class="muted">Nothing matches.</p>'}</section>`;
}
let siteFindT = 0;
INP.siteFind = el => { S.ui.siteFind = el.value; clearTimeout(siteFindT); siteFindT = setTimeout(() => { render().then(() => { const i = $('[data-inp=siteFind]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 300); };
CHG.siteShow = el => { S.ui.siteShow = el.value; render(); };
ACT.sitePub = el => sre(Api.call('publishContest', { c: el.dataset.id, on: el.dataset.k === '1' }));
ACT.siteHide = el => sre(Api.call('siteContest', { c: el.dataset.id, hidden: el.dataset.k === '1' }));
FORM.siteOwner = async (f, d) => { await Api.call('siteContest', { c: f.dataset.id, owner: d.owner }); toast('Manager changed.'); S.ui.reload = true; render(); };
ACT.siteDel = el => {
  modal(`<form data-form="siteDelGo" data-id="${el.dataset.id}"><h2>Delete ${esc(el.dataset.name)}?</h2><p>It disappears from the site for everyone: managers, schools and judges. Type its name to confirm.</p>
    ${field('Contest name', inp('confirm', '', 'required autocomplete="off"'))}<div class="row end"><button type="button" class="btn" data-act="askNo">Cancel</button><button class="btn primary bad-bg">Delete</button></div></form>`); S._ask = () => {};
};
FORM.siteDelGo = async (f, d) => { await Api.call('siteContest', { c: f.dataset.id, remove: true, confirm: d.confirm }); closeModal(); toast('Contest deleted.'); S.meChecked = false; S.ui.reload = true; render(); };

function siteHosts(D) {
  const st = D.settings, open = st.hostMode !== 'approved', waiting = st.hostList.filter(e => !D.hosts.some(h => h.email === e));
  return `<section class="card"><h2>Who can start contests</h2>
    <label class="check"><input type="radio" name="hm" data-chg="siteHostMode" value="open"${open ? ' checked' : ''}> Anyone with an account</label>
    <label class="check"><input type="radio" name="hm" data-chg="siteHostMode" value="approved"${open ? '' : ' checked'}> Only approved contest managers (and site managers)</label>
    <p class="muted small">Either way, a contest's manager can add co-hosts, and co-hosts can run that contest.</p>
    ${open ? '' : `<form class="row" data-form="siteApprove">${inp('email', '', 'type="email" placeholder="Email to approve" required aria-label="Email to approve"')}<button class="btn">Approve</button></form>
      ${waiting.length ? `<p class="small">Approved, no contests yet: ${waiting.map(e => `${esc(e)} <button class="link bad small" data-act="siteUnapprove" data-k="${esc(e)}">Remove</button>`).join(' · ')}</p>` : ''}`}</section>
    <section class="card"><h2>${plural(D.hosts.length, 'contest manager')}</h2>
    <div class="scroll"><table class="grid"><thead><tr><th>Email</th><th>Contests</th>${open ? '' : '<th>Can start contests</th>'}</tr></thead><tbody>
    ${D.hosts.map(h => `<tr><td>${esc(h.email)}${D.owners.includes(h.email) || D.managers.includes(h.email) ? ' <span class="tag">Site manager</span>' : ''}</td><td>${h.contests.map(c => `<a href="#/host/${esc(c.slug)}">${esc(c.name)}</a>${c.test ? ' <span class="muted small">(test)</span>' : ''}`).join('<br>')}</td>
      ${open ? '' : `<td>${D.owners.includes(h.email) || D.managers.includes(h.email) ? '<span class="muted">Always</span>' : h.approved ? `<span class="ok">Yes</span> <button class="link bad small" data-act="siteUnapprove" data-k="${esc(h.email)}">Remove</button>` : `<button class="btn small" data-act="siteApproveOne" data-k="${esc(h.email)}">Approve</button>`}</td>`}</tr>`).join('') || `<tr><td colspan="3" class="muted">No contests yet.</td></tr>`}</tbody></table></div></section>`;
}
CHG.siteHostMode = el => sre(Api.call('siteSave', { settings: { hostMode: el.value } }));
FORM.siteApprove = (f, d) => sre(Api.call('siteSave', { approveHost: d.email }));
ACT.siteApproveOne = el => sre(Api.call('siteSave', { approveHost: el.dataset.k }));
ACT.siteUnapprove = el => sre(Api.call('siteSave', { unapproveHost: el.dataset.k }));

function siteManagers(D) {
  return `<section class="card"><h2>Site managers</h2><p class="muted">Site managers sign in at <b>Site manager sign-in</b> on the front page. They can open and run every contest, delete contests, decide who can start contests and change these settings.</p>
    <ul class="biglist">${D.owners.map(e => `<li><div><b>${esc(e)}</b><span class="muted">Owner. Set in Vercel (ADMIN_EMAILS), so it can't be removed here.</span></div></li>`).join('')}
    ${D.managers.map(e => `<li><div><b>${esc(e)}</b>${e === S.me.email ? '<span class="muted">You</span>' : `<button class="link bad" data-act="siteRmMgr" data-k="${esc(e)}">Remove</button>`}</div></li>`).join('')}</ul>
    <form class="row" data-form="siteAddMgr">${inp('email', '', 'type="email" placeholder="New site manager\'s email" required aria-label="New site manager email"')}<button class="btn primary">Add site manager</button></form>
    <p class="muted small">They use their own account. If they don't have one yet, they create it with this email under Site manager sign-in.</p></section>`;
}
FORM.siteAddMgr = async (f, d) => { await Api.call('siteSave', { addManager: d.email }); toast(d.email + ' is a site manager now.'); S.ui.reload = true; render(); };
ACT.siteRmMgr = async el => { if (!(await ask(`Remove ${el.dataset.k} as a site manager?`, 'Remove'))) return; sre(Api.call('siteSave', { removeManager: el.dataset.k })); };

function siteSettings(D) {
  const st = D.settings;
  return `<form class="card" data-form="siteSettings"><h2>Settings</h2>
    ${field('Site name', inp('name', st.name, `placeholder="${esc(D.defaultName)}" maxlength="60"`), 'Shown in the top bar and the browser tab.')}
    ${field('Front-page notice', `<textarea name="notice" rows="2" maxlength="600" placeholder="Optional, like: Judging for the Fall Photo Contest closes Friday.">${esc(st.notice)}</textarea>`, 'Shown at the top of the front page for everyone. Leave empty for none.')}
    ${field('Starter comment library', `<textarea name="starter" rows="8" placeholder="One comment per line">${esc(st.starter.join('\n'))}</textarea>`, 'New contests start with these comments for judges to click or drag. Each contest manager can change their own.')}
    <button class="btn primary">Save settings</button></form>`;
}
FORM.siteSettings = async (f, d) => { await Api.call('siteSave', { settings: { name: d.name, notice: d.notice, starter: d.starter } }); Auth.cfg = null; toast('Settings saved.'); S.ui.reload = true; render(); };
