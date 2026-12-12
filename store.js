/* =========================================================
   LifeLink – tiny data store (localStorage)
   - Shared state lives in localStorage so several tabs stay in sync
     (open two tabs: one donor, one patient, and watch live updates).
   - Session (who is logged in) lives in sessionStorage, per tab.
   - DEMO ONLY: a real product needs a backend, OTP login and real push.
   ========================================================= */

const Store = (() => {
  const KEY = 'lifelink_state_v1';
  const SES = 'lifelink_session_v1';
  let S = null, depth = 0, dirty = false;
  const subs = new Set();

  const uid = p => p + '_' + Math.random().toString(36).slice(2, 9);
  const hashPw = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

  /* ----- seed ----- */
  function seed() {
    const now = Date.now();
    const mk = (patient, g, units, hospital, city, urgency, ago, status, notified, note) => {
      const c = cityCoord(city);
      return {
        id: uid('req'), patient, bloodGroup: g, units, hospital, city, lat: c.lat, lng: c.lng,
        urgency, contactName: 'Hospital desk', contactPhone: '0000011111', note,
        createdBy: null, createdAt: now - ago, status, notified, responders: [],
        timeline: [{ status: 'open', at: now - ago, note: 'Request created' }]
          .concat(status !== 'open' ? [{ status, at: now - ago + 120000, note: notified + ' compatible donors alerted' }] : [])
      };
    };
    return {
      v: 1,
      users: makeSeedDonors(),
      requests: [
        mk('Ramesh Kumar', 'B-', 2, 'District Hospital', 'Patna', 'critical', 25 * 60000, 'notified', 6, 'Surgery scheduled this evening.'),
        mk('Sita Devi', 'O+', 1, 'Medical College Hospital', 'Delhi', 'urgent', 3 * 3600000, 'notified', 9, 'Post-delivery complication.')
      ],
      contacts: [],
      notifications: []
    };
  }

  function persist() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* storage full / blocked */ } }
  function emit(src) { subs.forEach(f => { try { f(src); } catch (e) { console.error(e); } }); }
  function commit(src) { if (depth) { dirty = true; return; } persist(); emit(src); }
  function batch(fn) {
    depth++;
    try { fn(); } finally {
      depth--;
      if (!depth && dirty) { dirty = false; persist(); emit(); }
    }
  }
  function load() {
    try { const r = localStorage.getItem(KEY); S = r ? JSON.parse(r) : null; } catch (_) { S = null; }
    if (!S || !Array.isArray(S.users)) { S = seed(); persist(); }
  }
  window.addEventListener('storage', e => { if (e.key === KEY) { load(); emit('external'); } });
  load();

  /* ----- session ----- */
  const sid = () => { try { return sessionStorage.getItem(SES); } catch (_) { return null; } };
  const setSid = v => { try { v ? sessionStorage.setItem(SES, v) : sessionStorage.removeItem(SES); } catch (_) { /* ignore */ } };

  /* ----- users ----- */
  const users = () => S.users;
  const user = id => S.users.find(u => u.id === id);
  const me = () => { const id = sid(); return id ? user(id) || null : null; };

  function register(d) {
    if (S.users.some(u => !u.seed && u.phone === d.phone)) return { ok: false, error: 'This phone number is already registered. Please sign in.' };
    const c = cityCoord(d.city);
    const u = {
      id: uid('usr'), role: d.role, name: d.name, phone: d.phone, pw: hashPw(d.password),
      gender: d.gender, bloodGroup: d.bloodGroup, city: d.city,
      lat: c.lat + (Math.random() - 0.5) * 0.04, lng: c.lng + (Math.random() - 0.5) * 0.04,
      available: d.role === 'donor', consent: !!d.consent,
      lastDonation: d.lastDonation || null,
      history: d.lastDonation ? [{ date: d.lastDonation, place: 'Previous donation', units: 1 }] : [],
      joined: Date.now()
    };
    S.users.push(u);
    setSid(u.id);
    commit();
    return { ok: true, user: u };
  }

  function login(phone, password) {
    const u = S.users.find(x => !x.seed && x.phone === phone && x.pw === hashPw(password));
    if (!u) return { ok: false, error: 'Phone number or password is incorrect.' };
    setSid(u.id);
    commit();
    return { ok: true, user: u };
  }

  function logout() { setSid(null); commit(); }

  function updateUser(id, patch) {
    const u = user(id); if (!u) return;
    Object.assign(u, patch);
    commit();
  }

  function addDonation(id, rec) {
    const u = user(id); if (!u) return;
    u.history = u.history || [];
    u.history.push(rec);
    u.history.sort((a, b) => b.date.localeCompare(a.date));
    u.lastDonation = u.history[0].date;
    commit();
  }

  /* demo: live availability changes for sample donors */
  function simToggle(id, val) {
    const u = user(id); if (!u) return;
    u.available = val;
    persist(); emit('sim');
  }

  /* ----- requests ----- */
  const requests = () => S.requests;
  const request = id => S.requests.find(r => r.id === id);

  function addRequest(d) {
    const r = Object.assign({
      id: uid('req'), createdAt: Date.now(), status: 'open', notified: 0, responders: [],
      timeline: [{ status: 'open', at: Date.now(), note: 'Request created' }]
    }, d);
    S.requests.unshift(r);
    commit();
    return r;
  }
  function updateRequest(id, patch) { const r = request(id); if (r) { Object.assign(r, patch); commit(); } }
  function setRequestStatus(id, status, note) {
    const r = request(id); if (!r) return;
    r.status = status;
    r.timeline.push({ status, at: Date.now(), note: note || '' });
    commit();
  }
  function addResponder(reqId, donorId) {
    const r = request(reqId); if (!r) return false;
    if (r.responders.some(x => x.donorId === donorId)) return false;
    r.responders.push({ donorId, at: Date.now() });
    commit();
    return true;
  }

  /* ----- contact requests (consent flow) ----- */
  const contacts = () => S.contacts;
  const contactBetween = (from, to) => S.contacts.filter(c => c.fromId === from && c.toId === to).sort((a, b) => b.at - a.at)[0] || null;
  const contactsTo = id => S.contacts.filter(c => c.toId === id).sort((a, b) => b.at - a.at);
  const contactsFrom = id => S.contacts.filter(c => c.fromId === id).sort((a, b) => b.at - a.at);
  function addContact(d) {
    const c = Object.assign({ id: uid('con'), at: Date.now(), status: 'pending' }, d);
    S.contacts.push(c);
    commit();
    return c;
  }
  function setContactStatus(id, status) {
    const c = S.contacts.find(x => x.id === id); if (!c) return null;
    c.status = status; c.respondedAt = Date.now();
    commit();
    return c;
  }

  /* ----- notifications ----- */
  function notify(toId, d) {
    if (!toId) return;
    S.notifications.unshift(Object.assign({ id: uid('n'), toId, at: Date.now(), read: false }, d));
    if (S.notifications.length > 500) S.notifications.length = 500;
    commit();
  }
  const notificationsFor = id => S.notifications.filter(n => n.toId === id);
  const unread = id => S.notifications.filter(n => n.toId === id && !n.read).length;
  function markAllRead(id) {
    let changed = false;
    S.notifications.forEach(n => { if (n.toId === id && !n.read) { n.read = true; changed = true; } });
    if (changed) commit();
  }

  function reset() { S = seed(); setSid(null); persist(); emit(); }

  return {
    on: fn => { subs.add(fn); return () => subs.delete(fn); }, batch,
    users, user, me, register, login, logout, updateUser, addDonation, simToggle,
    requests, request, addRequest, updateRequest, setRequestStatus, addResponder,
    contacts, contactBetween, contactsTo, contactsFrom, addContact, setContactStatus,
    notify, notificationsFor, unread, markAllRead, reset
  };
})();
