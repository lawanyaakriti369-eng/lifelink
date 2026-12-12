/* =========================================================
   LifeLink – application logic
   ========================================================= */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  const VIEWS = ['home', 'find', 'request', 'banks', 'dashboard'];
  const ACTIVE = ['open', 'notified', 'donor_found'];
  const STEPS = [['open', 'Request created'], ['notified', 'Donors alerted'], ['donor_found', 'Donor found'], ['fulfilled', 'Fulfilled']];
  const ALERT_RADIUS = 30; // km

  const ui = {
    view: 'home',
    filter: { group: '', compat: true, city: 'Delhi', radius: 25, availableOnly: true, eligibleOnly: false, useLoc: false },
    loc: null,
    reqTab: 'active',
    focusReq: null,
    feed: [],
    heroDone: false
  };

  /* ---------- tiny template helpers ---------- */
  const groupOptions = (sel, ph) =>
    (ph !== undefined ? `<option value="">${ph}</option>` : '') +
    BLOOD_GROUPS.map(g => `<option ${g === sel ? 'selected' : ''}>${g}</option>`).join('');
  const cityOptions = sel => CITIES.map(c => `<option ${c.name === sel ? 'selected' : ''}>${c.name}</option>`).join('');

  /* =========================================================
     TOASTS, MODAL, DRAWER
     ========================================================= */
  function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    $('#toasts').appendChild(el);
    FX.toastIn(el);
    setTimeout(() => FX.toastOut(el, () => el.remove()), 4200);
  }

  function openModal(html, opts = {}) {
    const m = $('#modal');
    m.dataset.closing = '';
    $('#modalBody').innerHTML = html;
    $('#modalPanel').classList.toggle('wide', !!opts.wide);
    if (m.hidden) {
      m.hidden = false;
      m.setAttribute('aria-hidden', 'false');
      document.body.classList.add('lock');
      FX.modalIn(m);
    }
    const first = $('#modalBody input:not([type=radio]):not([type=checkbox]), #modalBody textarea');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 380);
  }

  function closeModal() {
    const m = $('#modal');
    if (m.hidden) return;
    m.dataset.closing = '1';
    FX.modalOut(m, () => {
      if (m.dataset.closing !== '1') return; // reopened meanwhile
      m.hidden = true;
      m.setAttribute('aria-hidden', 'true');
      $('#modalBody').innerHTML = '';
      document.body.classList.remove('lock');
    });
  }

  function openDrawer() {
    const d = $('#drawer');
    renderDrawer();
    d.hidden = false;
    d.setAttribute('aria-hidden', 'false');
    FX.drawerIn(d);
  }
  function closeDrawer() {
    const d = $('#drawer');
    if (d.hidden) return;
    const me = Store.me();
    FX.drawerOut(d, () => { d.hidden = true; d.setAttribute('aria-hidden', 'true'); });
    if (me) Store.markAllRead(me.id);
  }

  /* =========================================================
     ROUTER
     ========================================================= */
  function route() {
    const v = (location.hash || '#home').slice(1).split('?')[0];
    show(VIEWS.includes(v) ? v : 'home');
  }

  function show(v) {
    ui.view = v;
    $$('.view').forEach(el => { el.hidden = el.dataset.view !== v; });
    $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === v));
    window.scrollTo(0, 0);
    renderView(v, true);
    FX.viewIn($('#view-' + v));
    if (v === 'home' && !ui.heroDone) { ui.heroDone = true; FX.heroIntro(); }
  }

  function renderView(v, animate) {
    if (v === 'home') renderHome();
    else if (v === 'find') { syncFilterForm(); renderDonorResults(animate); renderFeed(); }
    else if (v === 'request') renderRequests(animate);
    else if (v === 'banks') renderBanks(animate);
    else if (v === 'dashboard') renderDashboard(animate);
  }

  /* =========================================================
     HOME
     ========================================================= */
  function networkStats() {
    const donors = Store.users().filter(u => u.role === 'donor');
    const avail = donors.filter(u => u.available && eligibility(u).eligible).length;
    const active = Store.requests().filter(r => ACTIVE.includes(r.status)).length;
    const cities = new Set(Store.users().map(u => u.city)).size;
    return { donors: donors.length, avail, active, cities };
  }

  function renderHome() {
    const s = networkStats();
    $('#statDonors').dataset.count = s.donors;
    $('#statAvail').dataset.count = s.avail;
    $('#statReq').dataset.count = s.active;
    $('#statCities').dataset.count = s.cities;
    $('#liveCount').textContent = s.avail;
    if (!$('#compatChart').children.length) {
      $('#compatChart').innerHTML = BLOOD_GROUPS.map(g => `
        <div class="compat-card" data-action="compat" data-g="${g}">
          <div class="gg">${g}</div><small>can receive from</small>
          ${DONOR_FOR[g].map(d => `<span class="mini">${d}</span>`).join('')}
        </div>`).join('');
    }
  }

  /* =========================================================
     FIND DONORS
     ========================================================= */
  function syncFilterForm() {
    const f = $('#filterForm'), t = ui.filter;
    f.elements.group.value = t.group;
    f.elements.city.value = t.city;
    f.elements.radius.value = t.radius;
    f.elements.compat.checked = t.compat;
    f.elements.availableOnly.checked = t.availableOnly;
    f.elements.eligibleOnly.checked = t.eligibleOnly;
    $('#radiusOut').textContent = t.radius + ' km';
    updateLocStatus();
  }

  function readFilter() {
    const f = $('#filterForm').elements, t = ui.filter;
    t.group = f.group.value;
    t.city = f.city.value;
    t.radius = +f.radius.value;
    t.compat = f.compat.checked;
    t.availableOnly = f.availableOnly.checked;
    t.eligibleOnly = f.eligibleOnly.checked;
    $('#radiusOut').textContent = t.radius + ' km';
  }

  function updateLocStatus() {
    const el = $('#locStatus');
    if (ui.filter.useLoc && ui.loc) {
      el.innerHTML = '✅ Using your GPS location · <button type="button" class="link" data-action="clear-geo">use selected city instead</button>';
    } else {
      el.textContent = 'Searching around ' + ui.filter.city;
    }
  }

  function searchCenter(f) {
    return f.useLoc && ui.loc ? ui.loc : cityCoord(f.city);
  }

  function searchDonors(f) {
    const center = searchCenter(f);
    const groups = f.group ? (f.compat ? DONOR_FOR[f.group] : [f.group]) : BLOOD_GROUPS;
    const me = Store.me();
    return Store.users()
      .filter(u => u.role === 'donor' && groups.includes(u.bloodGroup) && (!me || me.id !== u.id))
      .map(u => ({ u, d: haversine(center, u), el: eligibility(u) }))
      .filter(x => x.d <= f.radius)
      .filter(x => !f.availableOnly || (x.u.available && x.el.eligible))
      .filter(x => !f.eligibleOnly || x.el.eligible)
      .map(x => Object.assign(x, matchScore(x.u, f.group, x.d, f.radius, x.el)))
      .sort((a, b) => b.score - a.score);
  }

  function contactBlock(u, me, reqId) {
    if (me && me.id === u.id) return '<span class="muted">This is your profile</span>';
    const c = me ? Store.contactBetween(me.id, u.id) : null;
    if (c && c.status === 'accepted') {
      return `<div class="revealed">📞 <b>${esc(u.phone)}</b>
        <a class="btn btn-sm btn-ghost" href="tel:${esc(u.phone)}">Call</a>
        <a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" href="https://wa.me/91${esc(u.phone)}">WhatsApp</a></div>`;
    }
    if (c && c.status === 'pending') return `<span class="chip-pending">⏳ Request sent · waiting for donor's consent</span>`;
    if (c && c.status === 'declined') return '<span class="muted">Donor declined your request</span>';
    if (!u.consent) return '<span class="muted">🔒 Donor is not accepting contact requests</span>';
    return `<span class="phone-mask">${maskPhone(u.phone)}</span>
      <button class="btn btn-sm btn-primary" data-action="contact" data-id="${u.id}" ${reqId ? `data-req="${reqId}"` : ''}>Request contact</button>`;
  }

  function donorCard(x) {
    const { u, d, el, score } = x, me = Store.me();
    const st = !el.eligible ? { c: 'warn', t: 'Eligible from ' + fmtDate(el.next) }
      : u.available ? { c: 'ok', t: 'Available now' } : { c: 'off', t: 'Currently unavailable' };
    const compatTag = ui.filter.group && u.bloodGroup !== ui.filter.group ? '<span class="tag">Compatible group</span>' : '';
    const hist = (u.history || []).length;
    return `<article class="card donor-card">
      <div class="dc-top">
        <div class="bg-badge">${u.bloodGroup}</div>
        <div class="dc-info"><h3>${esc(u.name)}</h3><p>${esc(u.city)} · ${d.toFixed(1)} km away</p></div>
        <div class="match" style="--p:${score}" title="Smart match score ${score}/100"><span>${score}</span></div>
      </div>
      <div class="dc-meta">
        <span class="status ${st.c}"><i></i>${esc(st.t)}</span>${compatTag}
        <span class="tag">${plural(hist, 'donation')}</span>
      </div>
      <div class="dc-contact">${contactBlock(u, me)}</div>
    </article>`;
  }

  function renderDonorResults(animate) {
    readFilter();
    updateLocStatus();
    const res = searchDonors(ui.filter);
    const f = ui.filter;
    const where = f.useLoc && ui.loc ? 'your location' : f.city;
    const what = f.group ? (f.compat ? `${f.group} (and compatible groups)` : f.group) : 'all groups';
    $('#resultsMeta').innerHTML = `<b>${plural(res.length, 'donor')}</b> found for ${esc(what)} within ${f.radius} km of ${esc(where)}`;
    $('#donorGrid').innerHTML = res.length
      ? res.slice(0, 60).map(donorCard).join('')
      : `<div class="empty"><b>No donors match these filters</b>Try a bigger radius, include compatible groups, or turn off “Available donors only”.</div>`;
    if (animate) FX.staggerIn($$('#donorGrid .donor-card'));
  }

  function renderFeed() {
    $('#liveFeed').innerHTML = ui.feed.slice(0, 3).map(x => `<span>${x}</span>`).join('');
  }

  /* =========================================================
     CONTACT (consent flow)
     ========================================================= */
  function openContactModal(donorId, reqId) {
    const me = Store.me();
    if (!me) { openAuth('login', 'Sign in to contact donors'); return; }
    const d = Store.user(donorId);
    if (!d) return;
    const r = (reqId && Store.request(reqId)) ||
      Store.requests().find(x => x.createdBy === me.id && ACTIVE.includes(x.status));
    const msg = r
      ? `Hi ${d.name.split(' ')[0]}, I'm ${me.name}. We urgently need ${r.bloodGroup} blood for ${r.patient} at ${r.hospital}, ${r.city}. Could you please help?`
      : `Hi ${d.name.split(' ')[0]}, I'm ${me.name}. We are looking for a blood donor. Could you please help?`;
    openModal(`
      <h3>Request contact</h3>
      <p class="muted">${esc(d.name)} (${d.bloodGroup}) will see your message and decide whether to share their number with you.</p>
      <form class="stack" data-form="contact" data-to="${d.id}" data-req="${r ? r.id : ''}">
        <label class="field"><span>Message</span><textarea name="message" rows="4" maxlength="300" required>${esc(msg)}</textarea></label>
        <button class="btn btn-primary" type="submit">Send request</button>
      </form>`);
  }

  function autoRespond(contactId) {
    // demo helper: sample donors reply after a few seconds so the flow is visible
    setTimeout(() => {
      const c = Store.contacts().find(x => x.id === contactId);
      if (!c || c.status !== 'pending') return;
      respondContact(contactId, Math.random() < 0.85 ? 'accepted' : 'declined');
    }, 5000 + Math.random() * 4000);
  }

  function respondContact(id, status) {
    const c = Store.contacts().find(x => x.id === id);
    if (!c || c.status !== 'pending') return;
    const donor = Store.user(c.toId);
    Store.batch(() => {
      Store.setContactStatus(id, status);
      Store.notify(c.fromId, {
        type: 'contact-reply',
        text: status === 'accepted'
          ? `✅ ${donor.name} accepted your request. Their number is now visible.`
          : `${donor.name} is unable to help right now.`
      });
    });
  }

  /* =========================================================
     EMERGENCY REQUESTS
     ========================================================= */
  function compatibleDonorsFor(r, radius) {
    const groups = DONOR_FOR[r.bloodGroup];
    return Store.users()
      .filter(u => u.role === 'donor' && groups.includes(u.bloodGroup) && u.id !== r.createdBy)
      .map(u => ({ u, d: haversine(r, u), el: eligibility(u) }))
      .filter(x => x.d <= radius);
  }

  function alertDonors(r) {
    const targets = compatibleDonorsFor(r, ALERT_RADIUS)
      .filter(x => x.u.consent && x.u.available && x.el.eligible);
    targets.forEach(x => Store.notify(x.u.id, {
      type: 'request', requestId: r.id,
      text: `🚨 ${r.urgency === 'critical' ? 'CRITICAL · ' : ''}${r.bloodGroup} blood needed at ${r.hospital}, ${r.city} (${Math.round(x.d)} km from you)`
    }));
    return targets.length;
  }

  function rankDonorsForRequest(r, limit) {
    return compatibleDonorsFor(r, 50)
      .map(x => Object.assign(x, matchScore(x.u, r.bloodGroup, x.d, 50, x.el)))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit || 6);
  }

  function stepper(r) {
    if (r.status === 'cancelled') return '<div class="cancelled-note">This request was cancelled</div>';
    const idx = STEPS.findIndex(s => s[0] === r.status);
    return `<ol class="stepper">${STEPS.map((s, i) =>
      `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><i></i>${s[1]}</li>`).join('')}</ol>`;
  }

  function requestCard(r) {
    const me = Store.me();
    const mine = me && r.createdBy === me.id;
    const active = ACTIVE.includes(r.status);
    const responded = me && r.responders.some(x => x.donorId === me.id);
    const showPhone = mine || responded;
    let actions = '';

    if (mine && active) {
      actions += `<button class="btn btn-sm btn-primary" data-action="smart" data-id="${r.id}">🎯 Smart match</button>
        <button class="btn btn-sm btn-ok" data-action="req-status" data-id="${r.id}" data-status="fulfilled">Mark fulfilled</button>
        <button class="btn btn-sm btn-danger" data-action="req-status" data-id="${r.id}" data-status="cancelled">Cancel</button>`;
    } else if (active && !mine) {
      if (!me) actions += `<button class="btn btn-sm btn-primary" data-action="open-auth" data-tab="login">Sign in to help</button>`;
      else if (responded) actions += `<span class="status ok"><i></i>You offered to donate</span>`;
      else if (me.role === 'donor') actions += `<button class="btn btn-sm btn-primary" data-action="help" data-id="${r.id}">🩸 I can donate</button>`;
    }
    actions += `<button class="btn btn-sm btn-ghost" data-action="share" data-id="${r.id}">Share</button>`;

    let responders = '';
    if (mine && r.responders.length) {
      responders = `<div class="responders"><h4>✅ ${plural(r.responders.length, 'donor')} offered to help</h4>` +
        r.responders.map(x => {
          const u = Store.user(x.donorId); if (!u) return '';
          return `<div class="resp-row"><b>${esc(u.name)} · ${u.bloodGroup}</b><span class="muted">${esc(u.phone)}</span>
            <a class="btn btn-sm btn-ghost" href="tel:${esc(u.phone)}">Call</a>
            <a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" href="https://wa.me/91${esc(u.phone)}">WhatsApp</a></div>`;
        }).join('') + '</div>';
    }

    const tl = mine ? `<ul class="tl">${r.timeline.slice().reverse().map(t =>
      `<li>• ${esc(t.note || t.status)} · ${timeAgo(t.at)}</li>`).join('')}</ul>` : '';

    return `<article class="card req-card" id="req-${r.id}" data-id="${r.id}">
      <div class="req-top">
        <div class="bg-badge sm">${r.bloodGroup}</div>
        <div><h3>${esc(r.patient)} · ${plural(r.units, 'unit')}</h3>
          <p>${esc(r.hospital)}, ${esc(r.city)} · ${timeAgo(r.createdAt)}</p></div>
        <span class="urg ${r.urgency}">${r.urgency}</span>
      </div>
      ${r.note ? `<p class="req-note">${esc(r.note)}</p>` : ''}
      <p class="hint" style="margin:0">${esc(r.contactName)} · ${showPhone ? '<b>' + esc(r.contactPhone) + '</b>' : maskPhone(r.contactPhone)} · ${plural(r.notified, 'donor')} alerted</p>
      ${stepper(r)}
      ${responders}
      <div class="req-actions">${actions}</div>
      ${tl}
    </article>`;
  }

  function renderRequests(animate) {
    const me = Store.me();
    $$('#reqTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === ui.reqTab));
    let list = Store.requests();
    if (ui.reqTab === 'active') list = list.filter(r => ACTIVE.includes(r.status));
    else if (ui.reqTab === 'mine') list = me ? list.filter(r => r.createdBy === me.id) : [];
    else list = list.filter(r => !ACTIVE.includes(r.status));
    const emptyMsg = ui.reqTab === 'mine' && !me
      ? '<b>Sign in to see your requests</b>Your emergency requests and their live status appear here.'
      : '<b>Nothing here yet</b>Requests will show up in this list.';
    $('#requestList').innerHTML = list.length ? list.map(requestCard).join('') : `<div class="card empty">${emptyMsg}</div>`;
    if (animate) FX.staggerIn($$('#requestList .req-card'));
    if (ui.focusReq) {
      const el = $('#req-' + ui.focusReq);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); FX.flash(el); }
      ui.focusReq = null;
    }
  }

  /* =========================================================
     BLOOD BANKS
     ========================================================= */
  function bankCard(b, g) {
    const chips = BLOOD_GROUPS.map(x => {
      const n = b.stock[x];
      const cls = n <= 3 ? 'low' : n <= 9 ? 'mid' : 'ok';
      return `<div class="chip ${cls} ${x === g ? 'sel' : ''}" data-bank="${b.id}" data-g="${x}"><b>${x}</b><span>${n}</span></div>`;
    }).join('');
    return `<article class="card bank">
      <div><h3>🏥 ${esc(b.name)}</h3><p class="sub">${esc(b.city)} · ${esc(b.hours)}</p></div>
      <div class="stock">${chips}</div>
      <div class="bank-actions">
        <a class="btn btn-sm btn-ghost" href="tel:${esc(b.phone)}">📞 Call</a>
        <a class="btn btn-sm btn-ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${b.lat},${b.lng}">🧭 Directions</a>
        <button class="btn btn-sm btn-primary" data-action="bank-request" data-g="${g || ''}" data-city="${esc(b.city)}">Need this blood?</button>
      </div>
    </article>`;
  }

  function renderBanks(animate) {
    const g = $('#bankGroup').value, city = $('#bankCity').value;
    let list = Banks.filter(b => !city || b.city === city);
    if (g) list = list.slice().sort((a, b) => b.stock[g] - a.stock[g]);
    $('#bankGrid').innerHTML = list.length ? list.map(b => bankCard(b, g)).join('') : '<div class="empty"><b>No blood banks listed</b></div>';
    if (animate) FX.staggerIn($$('#bankGrid .bank'));
  }

  /* =========================================================
     DASHBOARD
     ========================================================= */
  function renderDashboard(animate) {
    const root = $('#dashboardRoot'), me = Store.me();
    if (!me) {
      root.innerHTML = `<div class="card empty" style="margin-top:40px"><b>Sign in to open your dashboard</b>
        Manage your availability, donation history and requests.<br><br>
        <button class="btn btn-primary" data-action="open-auth" data-tab="login">Sign in</button>
        <button class="btn btn-ghost" data-action="open-auth" data-tab="register">Create account</button></div>`;
      return;
    }
    // don't wipe a form the user is typing in
    const ae = document.activeElement;
    if (!animate && ae && root.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && ae.type !== 'checkbox') return;

    const el = eligibility(me), isDonor = me.role === 'donor';
    const myReqs = Store.requests().filter(r => r.createdBy === me.id);
    const sent = Store.contactsFrom(me.id);

    let html = `<div class="card dash-head">
      <div class="bg-badge">${me.bloodGroup}</div>
      <div class="grow"><h2>${esc(me.name)}</h2>
        <p class="muted" style="margin:0">${isDonor ? 'Blood donor' : 'Patient / family account'} · ${esc(me.city)} · ${esc(me.phone)}</p></div>
      <button class="btn btn-ghost btn-sm" data-action="logout">Sign out</button></div><div class="dash-grid">`;

    if (isDonor) {
      const incoming = Store.contactsTo(me.id);
      const nearby = Store.requests().filter(r => ACTIVE.includes(r.status) && r.createdBy !== me.id &&
        DONOR_FOR[r.bloodGroup].includes(me.bloodGroup) && haversine(r, me) <= ALERT_RADIUS &&
        !r.responders.some(x => x.donorId === me.id)).slice(0, 5);
      const circ = 2 * Math.PI * 46;

      html += `
      <div class="card"><h3>Availability & privacy</h3>
        <div class="switch-row"><div><b>Available to donate</b><p>Shown live to people searching for donors.</p></div>
          <label class="switch"><input type="checkbox" data-change="toggle-available" ${me.available ? 'checked' : ''}><span></span></label></div>
        <div class="switch-row"><div><b>Allow contact requests</b><p>Your number is shared only when you accept a request.</p></div>
          <label class="switch"><input type="checkbox" data-change="toggle-consent" ${me.consent ? 'checked' : ''}><span></span></label></div>
        ${'Notification' in window && Notification.permission === 'default'
          ? '<div style="margin-top:10px"><button class="btn btn-sm btn-ghost" data-action="enable-notify">🔔 Enable device alerts</button></div>' : ''}
      </div>

      <div class="card"><h3>Donation eligibility</h3>
        <div class="elig ${el.eligible ? '' : 'wait'}">
          <svg width="110" height="110" viewBox="0 0 110 110"><circle class="track" cx="55" cy="55" r="46" fill="none" stroke-width="9"/>
            <circle class="bar" id="eligBar" data-pct="${el.pct}" cx="55" cy="55" r="46" fill="none" stroke-width="9" style="stroke-dasharray:${circ};stroke-dashoffset:${circ}"/></svg>
          <div>${el.eligible
            ? '<b>You can donate ✅</b><p>' + (el.daysSince === null ? 'No previous donation recorded.' : `Last donated ${el.daysSince} days ago.`) + '</p>'
            : `<b>${plural(el.daysLeft, 'day')} to go</b><p>Eligible again on ${fmtDate(el.next)}.</p>`}
            <p>Minimum gap: ${el.gap} days.</p></div>
        </div></div>

      <div class="card"><h3>Contact requests for you</h3><div class="list">
        ${incoming.length ? incoming.map(c => {
          const f = Store.user(c.fromId); if (!f) return '';
          return `<div class="row"><div class="grow"><b>${esc(f.name)}</b><small>${esc(c.message)}</small><small>${timeAgo(c.at)}</small></div>
            ${c.status === 'pending'
              ? `<button class="btn btn-sm btn-ok" data-action="accept-contact" data-id="${c.id}">Accept</button>
                 <button class="btn btn-sm btn-danger" data-action="decline-contact" data-id="${c.id}">Decline</button>`
              : `<span class="status ${c.status === 'accepted' ? 'ok' : 'off'}"><i></i>${c.status}</span>`}</div>`;
        }).join('') : '<p class="muted" style="margin:0">No requests yet. When someone wants to reach you, it appears here.</p>'}
      </div></div>

      <div class="card"><h3>Emergencies near you</h3><div class="list">
        ${nearby.length ? nearby.map(r => `<div class="row"><div class="bg-badge sm">${r.bloodGroup}</div>
            <div class="grow"><b>${esc(r.patient)}</b><small>${esc(r.hospital)}, ${esc(r.city)} · ${Math.round(haversine(r, me))} km</small></div>
            <button class="btn btn-sm btn-primary" data-action="help" data-id="${r.id}">I can donate</button></div>`).join('')
          : '<p class="muted" style="margin:0">No open requests match your blood group nearby right now.</p>'}
      </div></div>

      <div class="card full"><h3>Donation history</h3><div class="list">
        ${(me.history || []).length ? me.history.map(h => `<div class="row"><span>🩸</span><div class="grow"><b>${fmtDate(h.date)}</b><small>${esc(h.place)} · ${plural(h.units, 'unit')}</small></div></div>`).join('')
          : '<p class="muted" style="margin:0">No donations logged yet.</p>'}</div>
        <form class="mini-form" data-form="donation">
          <label class="field"><span>Date</span><input type="date" name="date" max="${new Date().toISOString().slice(0, 10)}" required></label>
          <label class="field"><span>Place</span><input name="place" maxlength="60" placeholder="Hospital / camp" required></label>
          <label class="field"><span>Units</span><input type="number" name="units" min="1" max="2" value="1" style="width:80px"></label>
          <button class="btn btn-primary" type="submit">Log donation</button>
        </form></div>`;
    }

    html += `<div class="card ${isDonor ? '' : 'full'}"><h3>My emergency requests</h3><div class="list">
      ${myReqs.length ? myReqs.map(r => `<div class="row"><div class="bg-badge sm">${r.bloodGroup}</div>
        <div class="grow"><b>${esc(r.patient)}</b><small>${esc(r.hospital)} · ${timeAgo(r.createdAt)} · ${plural(r.responders.length, 'donor')} offered</small></div>
        <span class="status ${r.status === 'fulfilled' ? 'ok' : r.status === 'cancelled' ? 'off' : 'warn'}"><i></i>${r.status.replace('_', ' ')}</span>
        <button class="btn btn-sm btn-ghost" data-action="notif-view" data-req="${r.id}">Track</button></div>`).join('')
        : '<p class="muted" style="margin:0">You have not raised any request.</p>'}
      </div>${!isDonor || true ? '<div style="margin-top:12px"><a class="btn btn-primary btn-sm" href="#request">🚨 New request</a></div>' : ''}</div>

    <div class="card ${isDonor ? '' : 'full'}"><h3>Contact requests I sent</h3><div class="list">
      ${sent.length ? sent.map(c => {
        const d = Store.user(c.toId); if (!d) return '';
        return `<div class="row"><div class="bg-badge sm">${d.bloodGroup}</div>
          <div class="grow"><b>${esc(d.name)}</b><small>${c.status === 'accepted' ? '📞 ' + esc(d.phone) : timeAgo(c.at)}</small></div>
          ${c.status === 'pending'
            ? `<span class="chip-pending"><i class="pending-dot"></i>pending</span>${d.seed ? `<button class="btn btn-sm btn-ghost" data-action="sim-accept" data-id="${c.id}">Demo: donor accepts</button>` : ''}`
            : c.status === 'accepted'
              ? `<a class="btn btn-sm btn-ghost" href="tel:${esc(d.phone)}">Call</a>`
              : '<span class="status off"><i></i>declined</span>'}</div>`;
      }).join('') : '<p class="muted" style="margin:0">Find donors and request contact to see them here.</p>'}
    </div></div></div>`;

    root.innerHTML = html;
    FX.ring($('#eligBar'), el.pct);
    if (animate) FX.staggerIn($$('#dashboardRoot .card'));
  }

  /* =========================================================
     AUTH
     ========================================================= */
  function updateAuthUI() {
    const me = Store.me();
    const b = $('#authBtn');
    b.textContent = me ? me.name.split(' ')[0] : 'Sign in';
    b.dataset.action = me ? 'go-dashboard' : 'auth-btn';
    setBadge(me ? Store.unread(me.id) : 0);
  }

  function setBadge(n) {
    const b = $('#bellBadge');
    const was = b.hidden ? 0 : +b.textContent;
    b.hidden = n === 0;
    b.textContent = n > 99 ? '99+' : n;
    if (n > was) FX.pop(b);
  }

  function authHtml(tab, msg) {
    const seg = `<div class="seg"><button class="${tab === 'login' ? 'on' : ''}" data-action="auth-tab" data-tab="login">Sign in</button>
      <button class="${tab === 'register' ? 'on' : ''}" data-action="auth-tab" data-tab="register">Create account</button></div>`;
    if (tab === 'login') {
      return `<h3>Welcome back</h3><p class="muted">${esc(msg || 'Sign in to continue.')}</p>${seg}
        <form class="stack" data-form="login">
          <label class="field"><span>Mobile number</span><input name="phone" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required placeholder="10-digit number"></label>
          <label class="field"><span>Password</span><input type="password" name="password" required></label>
          <div class="err" id="authErr"></div>
          <button class="btn btn-primary" type="submit">Sign in</button>
        </form>`;
    }
    return `<h3>Join LifeLink</h3><p class="muted">${esc(msg || 'It takes less than a minute.')}</p>${seg}
      <form class="stack" data-form="register">
        <div class="roles">
          <label class="role"><input type="radio" name="role" value="donor" checked><span>🩸 I want to donate<small>Donor</small></span></label>
          <label class="role"><input type="radio" name="role" value="seeker"><span>🏥 I need blood<small>Patient / family</small></span></label>
        </div>
        <label class="field"><span>Full name</span><input name="fullName" required maxlength="60"></label>
        <label class="field"><span>Mobile number</span><input name="phone" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required placeholder="10-digit number"></label>
        <label class="field"><span>Password (min 6 characters)</span><input type="password" name="password" minlength="6" required></label>
        <div class="form-grid" style="margin:0">
          <label class="field"><span>Blood group</span><select name="bloodGroup" required>${groupOptions('', 'Select')}</select></label>
          <label class="field"><span>Gender</span><select name="gender"><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
          <label class="field span2"><span>City</span><select name="city">${cityOptions(ui.filter.city)}</select></label>
          <label class="field span2 donor-only"><span>Last donation date (optional)</span><input type="date" name="lastDonation" max="${new Date().toISOString().slice(0, 10)}"></label>
        </div>
        <label class="check donor-only"><input type="checkbox" name="consent" checked><span>I agree to be contacted for emergencies. My number stays hidden until I accept a request.</span></label>
        <p class="hint">Only your city-level location is stored.</p>
        <div class="err" id="authErr"></div>
        <button class="btn btn-primary" type="submit">Create account</button>
      </form>`;
  }

  function openAuth(tab, msg) { openModal(authHtml(tab || 'login', msg)); }

  /* =========================================================
     NOTIFICATIONS DRAWER
     ========================================================= */
  function renderDrawer() {
    const me = Store.me(), body = $('#drawerBody');
    if (!me) {
      body.innerHTML = `<p class="muted">Sign in to receive emergency alerts for your blood group.</p>
        <button class="btn btn-primary" data-action="open-auth" data-tab="login">Sign in</button>`;
      return;
    }
    const list = Store.notificationsFor(me.id).slice(0, 40);
    body.innerHTML = (list.length ? '<div class="drawer-tools"><button class="link" data-action="mark-read">Mark all read</button></div>' : '') +
      (list.map(n => `<div class="notif ${n.read ? '' : 'unread'}">${esc(n.text)}<small>${timeAgo(n.at)}</small>
        ${n.type === 'request' ? `<button class="btn btn-sm btn-primary" data-action="notif-view" data-req="${n.requestId}">View request</button>`
          : n.type === 'contact' ? '<button class="btn btn-sm btn-primary" data-action="go-dashboard">Open dashboard</button>' : ''}</div>`).join('') ||
        '<p class="muted">No alerts yet. Donors with a matching blood group nearby are alerted when a request is created.</p>');
  }

  let lastUnread = 0, lastUser = null;
  function checkAlerts() {
    const me = Store.me();
    const n = me ? Store.unread(me.id) : 0;
    if (me && me.id === lastUser && n > lastUnread) {
      const latest = Store.notificationsFor(me.id)[0];
      if (latest) {
        toast(latest.text, 'alert');
        FX.shake($('#bellBtn'));
        if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
          try { new Notification('LifeLink', { body: latest.text }); } catch (_) { /* ignore */ }
        }
      }
      if (!$('#drawer').hidden) renderDrawer();
    }
    lastUnread = n;
    lastUser = me ? me.id : null;
    setBadge(n);
  }

  /* =========================================================
     ACTIONS (data-action)
     ========================================================= */
  const actions = {
    'auth-btn': () => openAuth('login'),
    'open-auth': t => { closeDrawer(); openAuth(t.dataset.tab || 'login'); },
    'auth-tab': t => openModal(authHtml(t.dataset.tab)),
    'go-dashboard': () => { closeDrawer(); location.hash = '#dashboard'; },
    'close-modal': closeModal,
    'open-drawer': openDrawer,
    'close-drawer': closeDrawer,
    'mark-read': () => { const me = Store.me(); if (me) { Store.markAllRead(me.id); renderDrawer(); } },
    logout: () => { Store.logout(); toast('Signed out'); },

    compat: t => {
      $$('.compat-card').forEach(c => c.classList.toggle('on', c === t));
      ui.filter.group = t.dataset.g; ui.filter.compat = true;
      toast(`Showing donors who can give to ${t.dataset.g}`);
      location.hash = '#find';
    },

    geo: () => {
      if (!navigator.geolocation) return toast('Geolocation is not supported on this device', 'warn');
      toast('Getting your location…');
      navigator.geolocation.getCurrentPosition(p => {
        ui.loc = { lat: p.coords.latitude, lng: p.coords.longitude };
        ui.filter.useLoc = true;
        renderDonorResults(true);
        toast('Using your current location', 'ok');
      }, () => toast('Could not get your location. Pick a city instead.', 'warn'), { enableHighAccuracy: true, timeout: 10000 });
    },
    'clear-geo': () => { ui.filter.useLoc = false; renderDonorResults(true); },

    contact: t => openContactModal(t.dataset.id, t.dataset.req),
    'accept-contact': t => { respondContact(t.dataset.id, 'accepted'); toast('Number shared with the requester', 'ok'); },
    'decline-contact': t => respondContact(t.dataset.id, 'declined'),
    'sim-accept': t => respondContact(t.dataset.id, 'accepted'),

    'req-tab': t => { ui.reqTab = t.dataset.tab; renderRequests(true); },
    'req-status': t => {
      const r = Store.request(t.dataset.id);
      if (!r) return;
      if (t.dataset.status === 'fulfilled') { Store.setRequestStatus(r.id, 'fulfilled', 'Marked fulfilled by requester'); toast('Great news! Request marked fulfilled 🎉', 'ok'); }
      else { Store.setRequestStatus(r.id, 'cancelled', 'Cancelled by requester'); toast('Request cancelled'); }
    },
    help: t => {
      const me = Store.me();
      if (!me) return openAuth('login', 'Sign in as a donor to help');
      if (me.role !== 'donor') return toast('Register as a donor to respond to requests', 'warn');
      const r = Store.request(t.dataset.id);
      if (!r) return;
      if (!DONOR_FOR[r.bloodGroup].includes(me.bloodGroup)) return toast(`${me.bloodGroup} is not compatible with ${r.bloodGroup}`, 'warn');
      const el = eligibility(me);
      if (!el.eligible) return toast('You become eligible on ' + fmtDate(el.next), 'warn');
      Store.batch(() => {
        if (Store.addResponder(r.id, me.id)) {
          Store.notify(r.createdBy, { type: 'request', requestId: r.id, text: `✅ ${me.name} (${me.bloodGroup}) offered to donate for ${r.patient}. Open the request to see their number.` });
          if (['open', 'notified'].includes(r.status)) Store.setRequestStatus(r.id, 'donor_found', me.name + ' offered to donate');
        }
      });
      toast('Thank you! The requester can now see your number.', 'ok');
    },
    share: t => {
      const r = Store.request(t.dataset.id);
      if (!r) return;
      const text = `🚨 URGENT: ${r.bloodGroup} blood needed for ${r.patient} (${plural(r.units, 'unit')}) at ${r.hospital}, ${r.city}. Contact: ${r.contactName} ${r.contactPhone}. Shared via LifeLink`;
      if (navigator.share) navigator.share({ title: 'Blood needed', text }).catch(() => {});
      else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    },
    smart: t => {
      const r = Store.request(t.dataset.id);
      if (!r) return;
      const me = Store.me();
      const list = rankDonorsForRequest(r, 6);
      const label = { compat: 'Compatibility', distance: 'Distance', availability: 'Availability', eligibility: 'Eligible', history: 'History' };
      openModal(`<h3>🎯 Smart donor match</h3>
        <p class="muted">Top donors for <b>${r.bloodGroup}</b> at ${esc(r.hospital)}, ranked by compatibility, distance, availability, eligibility and donation history.</p>
        <div class="rank-list">${list.length ? list.map(x => `
          <div class="rank-row">
            <div class="bg-badge sm">${x.u.bloodGroup}</div>
            <div><b>${esc(x.u.name)}</b><div class="muted" style="font-size:.82rem">${esc(x.u.city)} · ${x.d.toFixed(1)} km · ${x.u.available && x.el.eligible ? 'available' : x.el.eligible ? 'unavailable' : 'not yet eligible'}</div></div>
            <div class="match" style="--p:${x.score}"><span>${x.score}</span></div>
            <div class="meters">${Object.keys(x.parts).map(k => `<span class="m">${label[k]} ${x.parts[k]}</span>`).join('')}</div>
            <div class="act">${contactBlock(x.u, me, r.id)}</div>
          </div>`).join('') : '<p class="muted">No compatible donors found within 50 km.</p>'}</div>`, { wide: true });
      FX.staggerIn($$('.rank-row'));
    },

    'notif-view': t => {
      closeDrawer();
      ui.focusReq = t.dataset.req;
      const r = Store.request(t.dataset.req);
      const me = Store.me();
      ui.reqTab = r && me && r.createdBy === me.id ? 'mine' : r && !ACTIVE.includes(r.status) ? 'closed' : 'active';
      if (location.hash === '#request') renderRequests(false); else location.hash = '#request';
    },

    'bank-request': t => {
      if (t.dataset.g) $('#rBloodGroup').value = t.dataset.g;
      if (t.dataset.city) $('#rCity').value = t.dataset.city;
      location.hash = '#request';
      toast('Fill in the patient details to alert donors');
    },

    'enable-notify': () => {
      if (!('Notification' in window)) return;
      Notification.requestPermission().then(p => { toast(p === 'granted' ? 'Device alerts enabled' : 'Alerts not enabled', p === 'granted' ? 'ok' : 'warn'); renderDashboard(false); });
    }
  };

  document.addEventListener('click', e => {
    if (e.target.id === 'modal') return closeModal();
    if (e.target.id === 'drawer') return closeDrawer();
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const fn = actions[t.dataset.action];
    if (fn) { e.preventDefault(); fn(t, e); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeModal(); closeDrawer(); }
  });

  /* switches on the dashboard */
  document.addEventListener('change', e => {
    const t = e.target, me = Store.me();
    if (t.name === 'role') {
      $$('.donor-only').forEach(el => { el.hidden = t.value !== 'donor'; });
      return;
    }
    if (!t.dataset.change || !me) return;
    if (t.dataset.change === 'toggle-available') {
      Store.updateUser(me.id, { available: t.checked });
      toast(t.checked ? 'You are now visible as available' : 'You are now marked unavailable', t.checked ? 'ok' : 'info');
    } else if (t.dataset.change === 'toggle-consent') {
      Store.updateUser(me.id, { consent: t.checked });
      toast(t.checked ? 'Contact requests enabled' : 'Contact requests disabled');
    }
  });

  /* live filtering on the Find page */
  $('#filterForm').addEventListener('input', e => renderDonorResults(e.target.name !== 'radius'));
  $('#filterForm').addEventListener('submit', e => e.preventDefault());
  $('#bankFilter').addEventListener('change', () => renderBanks(true));
  $('#bankFilter').addEventListener('submit', e => e.preventDefault());

  /* =========================================================
     FORMS (data-form)
     ========================================================= */
  const forms = {
    login: f => {
      const fd = new FormData(f);
      const res = Store.login(String(fd.get('phone')).trim(), String(fd.get('password')));
      if (!res.ok) { $('#authErr').textContent = res.error; return; }
      closeModal();
      toast(`Welcome back, ${res.user.name.split(' ')[0]}!`, 'ok');
    },

    register: f => {
      const fd = new FormData(f), g = k => String(fd.get(k) || '').trim();
      const role = g('role') || 'donor';
      if (!/^\d{10}$/.test(g('phone'))) { $('#authErr').textContent = 'Enter a valid 10-digit mobile number.'; return; }
      if (!g('bloodGroup')) { $('#authErr').textContent = 'Please select your blood group.'; return; }
      if (role === 'donor' && !fd.get('consent')) { $('#authErr').textContent = 'Donors must agree to be contacted for emergencies.'; return; }
      const res = Store.register({
        role, name: g('fullName'), phone: g('phone'), password: g('password'), bloodGroup: g('bloodGroup'),
        gender: g('gender'), city: g('city'), lastDonation: role === 'donor' ? g('lastDonation') : '', consent: role === 'donor'
      });
      if (!res.ok) { $('#authErr').textContent = res.error; return; }
      closeModal();
      toast(role === 'donor' ? 'Thank you for registering as a donor! 🩸' : 'Account created. You can now raise requests.', 'ok');
    },

    contact: f => {
      const me = Store.me(); if (!me) return;
      const donor = Store.user(f.dataset.to);
      const msg = new FormData(f).get('message').toString().trim();
      let c;
      Store.batch(() => {
        c = Store.addContact({ fromId: me.id, toId: donor.id, requestId: f.dataset.req || null, message: msg });
        Store.notify(donor.id, { type: 'contact', text: `📩 ${me.name} wants to contact you about a blood donation.` });
      });
      closeModal();
      toast('Request sent. The donor will decide whether to share their number.', 'ok');
      if (donor.seed) autoRespond(c.id);
    },

    request: f => {
      const me = Store.me();
      if (!me) { openAuth('login', 'Sign in to create an emergency request'); return; }
      const fd = new FormData(f), g = k => String(fd.get(k) || '').trim();
      if (!/^\d{10}$/.test(g('contactPhone'))) { toast('Enter a valid 10-digit contact number', 'warn'); return; }
      const c = cityCoord(g('city'));
      let r, count = 0;
      Store.batch(() => {
        r = Store.addRequest({
          patient: g('patient'), bloodGroup: g('bloodGroup'), units: Math.max(1, Math.min(10, +g('units') || 1)),
          hospital: g('hospital'), city: c.name, lat: c.lat, lng: c.lng, urgency: g('urgency'),
          contactName: g('contactName'), contactPhone: g('contactPhone'), note: g('note'), createdBy: me.id
        });
        count = alertDonors(r);
        Store.updateRequest(r.id, { notified: count });
        if (count) Store.setRequestStatus(r.id, 'notified', plural(count, 'compatible donor') + ' alerted within ' + ALERT_RADIUS + ' km');
      });
      f.reset();
      prefillRequestForm();
      ui.reqTab = 'mine';
      renderRequests(true);
      openModal(`<div class="center">
        <div class="radar"><i class="r"></i><i class="r"></i><i class="r"></i><div class="core">🚨</div></div>
        <div class="big-num">0</div>
        <h3 style="padding:0;margin-top:6px">${count ? 'donors alerted nearby' : 'Request is live'}</h3>
        <p class="muted">${count
          ? `Compatible, available and eligible donors within ${ALERT_RADIUS} km have been notified. You'll get an alert the moment someone offers to help.`
          : 'No available donors were found within 30 km right now. Your request stays visible to every donor, and you can try Smart match or the blood banks page.'}</p>
        <button class="btn btn-primary" data-action="close-modal">Track my request</button></div>`);
      FX.radar($('#modalBody'), count);
    },

    donation: f => {
      const me = Store.me(); if (!me) return;
      const fd = new FormData(f);
      Store.batch(() => {
        Store.addDonation(me.id, { date: String(fd.get('date')), place: String(fd.get('place')).trim(), units: +fd.get('units') || 1 });
        Store.updateUser(me.id, { available: false });
      });
      toast('Donation logged. Thank you! You are marked unavailable until eligible again.', 'ok');
    }
  };

  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fn = forms[f.dataset.form];
    if (fn) fn(f);
  });

  /* =========================================================
     STORE SUBSCRIPTION (keeps UI live)
     ========================================================= */
  function prefillRequestForm() {
    const me = Store.me(), f = $('#requestForm').elements;
    if (me) {
      if (!f.contactName.value) f.contactName.value = me.name;
      if (!f.contactPhone.value) f.contactPhone.value = me.phone;
      f.city.value = me.city;
    }
  }

  Store.on(src => {
    updateAuthUI();
    checkAlerts();
    if (src === 'sim') {
      if (ui.view === 'find') { renderDonorResults(false); renderFeed(); }
      if (ui.view === 'home') renderHome();
      return;
    }
    if (ui.view === 'home') renderHome();
    if (ui.view === 'find') renderDonorResults(false);
    if (ui.view === 'request') { renderRequests(false); prefillRequestForm(); }
    if (ui.view === 'dashboard') renderDashboard(false);
    if (ui.view === 'banks') renderBanks(false);
    if (!$('#drawer').hidden) renderDrawer();
  });

  /* =========================================================
     LIVE SIMULATION (demo)
     - sample donors toggle availability
     - blood bank stock moves
     ========================================================= */
  function startSimulation() {
    setInterval(() => {
      const seeds = Store.users().filter(u => u.seed && u.role === 'donor');
      const u = seeds[Math.floor(Math.random() * seeds.length)];
      if (!u) return;
      const val = !u.available;
      Store.simToggle(u.id, val);
      ui.feed.unshift(`${val ? '🟢' : '⚪'} ${u.bloodGroup} donor in ${u.city} is now ${val ? 'available' : 'offline'}`);
      ui.feed.length = Math.min(ui.feed.length, 5);
      if (ui.view === 'find') renderFeed();
    }, 18000);

    setInterval(() => {
      const b = Banks[Math.floor(Math.random() * Banks.length)];
      const g = BLOOD_GROUPS[Math.floor(Math.random() * BLOOD_GROUPS.length)];
      b.stock[g] = Math.max(0, Math.min(40, b.stock[g] + (Math.random() < 0.5 ? -1 : 2)));
      const chip = document.querySelector(`.chip[data-bank="${b.id}"][data-g="${g}"]`);
      if (chip) {
        const n = b.stock[g];
        chip.className = 'chip ' + (n <= 3 ? 'low' : n <= 9 ? 'mid' : 'ok') + (chip.classList.contains('sel') ? ' sel' : '');
        chip.querySelector('span').textContent = n;
        FX.flash(chip);
      }
    }, 9000);
  }

  /* =========================================================
     INIT
     ========================================================= */
  function init() {
    $('#fGroup').innerHTML = groupOptions('', 'Any blood group');
    $('#fCity').innerHTML = cityOptions(ui.filter.city);
    $('#rBloodGroup').innerHTML = groupOptions('', 'Select');
    $('#rCity').innerHTML = cityOptions(ui.filter.city);
    $('#bankGroup').innerHTML = groupOptions('', 'All groups');
    $('#bankCity').innerHTML = '<option value="">All cities</option>' + cityOptions('');

    FX.init();
    updateAuthUI();
    lastUser = Store.me() ? Store.me().id : null;
    lastUnread = Store.me() ? Store.unread(Store.me().id) : 0;
    prefillRequestForm();
    window.addEventListener('hashchange', route);
    route();
    startSimulation();
  }

  init();
})();
