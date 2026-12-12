/* =========================================================
   LifeLink – shared data & helper functions
   ========================================================= */

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/* recipient group -> donor groups that can safely give to them */
const DONOR_FOR = {
  'A+':  ['A+', 'A-', 'O+', 'O-'],
  'A-':  ['A-', 'O-'],
  'B+':  ['B+', 'B-', 'O+', 'O-'],
  'B-':  ['B-', 'O-'],
  'AB+': ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
  'AB-': ['A-', 'B-', 'AB-', 'O-'],
  'O+':  ['O+', 'O-'],
  'O-':  ['O-']
};

const CITIES = [
  { name: 'Delhi',     lat: 28.6139, lng: 77.2090 },
  { name: 'Patna',     lat: 25.5941, lng: 85.1376 },
  { name: 'Darbhanga', lat: 26.1542, lng: 85.8918 },
  { name: 'Lucknow',   lat: 26.8467, lng: 80.9462 },
  { name: 'Kolkata',   lat: 22.5726, lng: 88.3639 },
  { name: 'Ranchi',    lat: 23.3441, lng: 85.3096 },
  { name: 'Mumbai',    lat: 19.0760, lng: 72.8777 },
  { name: 'Hyderabad', lat: 17.3850, lng: 78.4867 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { name: 'Chennai',   lat: 13.0827, lng: 80.2707 }
];

/* ---------- small helpers ---------- */
function cityCoord(name) {
  return CITIES.find(c => c.name === name) || CITIES[0];
}

function nearestCity(p) {
  return CITIES.slice().sort((a, b) => haversine(p, a) - haversine(p, b))[0];
}

/* distance in km between two {lat,lng} points */
function haversine(a, b) {
  const R = 6371, toRad = x => x * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function fmtDate(d) {
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function timeAgo(ts) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60); if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60); if (h < 24) return h + ' hr ago';
  const d = Math.floor(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
}

function maskPhone(p) {
  p = String(p || '');
  return p.length >= 6 ? p.slice(0, 2) + '•••••' + p.slice(-3) : '•••••';
}

function isoDaysAgo(n) {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

/* ---------- donation eligibility ----------
   Common guideline: 3 months (90 days) gap for men, 4 months (120 days) for women. */
function daysSince(dateStr) {
  if (!dateStr) return Infinity;
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
}

function eligibility(u) {
  const gap = u.gender === 'female' ? 120 : 90;
  const d = daysSince(u.lastDonation);
  if (d === Infinity) return { eligible: true, daysSince: null, gap, daysLeft: 0, next: null, pct: 1 };
  const left = Math.max(0, gap - d);
  return {
    eligible: left === 0,
    daysSince: d,
    gap,
    daysLeft: left,
    next: new Date(new Date(u.lastDonation).getTime() + gap * 86400000),
    pct: Math.min(1, d / gap)
  };
}

/* ---------- smart match score (0-100) ----------
   A transparent, rule-based ranking: compatibility 30 + distance 35 +
   availability 15 + eligibility 10 + donation history 10 */
function matchScore(u, wanted, dist, radius, el) {
  const exact = !wanted || u.bloodGroup === wanted;
  const compat = wanted ? (exact ? 30 : 20) : 25;
  const distance = Math.round(35 * Math.max(0, 1 - dist / Math.max(radius, 1)));
  const availability = u.available ? 15 : 0;
  const elig = el.eligible ? 10 : 0;
  const reliability = Math.min(10, ((u.history && u.history.length) || 0) * 2);
  return {
    score: compat + distance + availability + elig + reliability,
    parts: { compat, distance, availability, eligibility: elig, history: reliability }
  };
}

/* ---------- deterministic random (so demo data is stable) ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------- sample donors (demo data, fake phone numbers) ---------- */
function makeSeedDonors() {
  const rnd = mulberry32(20261212);
  const male = ['Aarav', 'Vivaan', 'Aditya', 'Rohan', 'Karan', 'Arjun', 'Rahul', 'Amit', 'Sandeep', 'Manish', 'Vikash', 'Rajesh', 'Ankit', 'Nitish', 'Saurabh'];
  const female = ['Priya', 'Anita', 'Neha', 'Pooja', 'Kavya', 'Sneha', 'Riya', 'Sunita', 'Meena', 'Shreya', 'Anjali', 'Divya', 'Nisha', 'Kiran', 'Isha'];
  const last = ['Kumar', 'Singh', 'Sharma', 'Verma', 'Jha', 'Yadav', 'Gupta', 'Mishra', 'Das', 'Roy', 'Khan', 'Patel', 'Reddy', 'Iyer', 'Nair', 'Mehta', 'Chaudhary', 'Prasad'];
  const weights = [['O+', 30], ['B+', 26], ['A+', 20], ['AB+', 8], ['O-', 4], ['B-', 4], ['A-', 4], ['AB-', 4]];
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const pickGroup = () => {
    let r = rnd() * 100;
    for (const [g, w] of weights) { if ((r -= w) <= 0) return g; }
    return 'O+';
  };
  const out = [];
  let n = 0;
  CITIES.forEach((c, ci) => {
    const count = ci < 4 ? 14 : 9;
    for (let i = 0; i < count; i++) {
      n++;
      const female_ = rnd() < 0.4;
      const hasDonated = rnd() > 0.25;
      // first 8 donors of every city cover all blood groups and are demo-ready (available, consenting, eligible)
      const guaranteed = i < 8;
      const lastAgo = guaranteed ? 150 + Math.floor(rnd() * 250) : 10 + Math.floor(rnd() * 400);
      const histCount = hasDonated || guaranteed ? 1 + Math.floor(rnd() * 5) : 0;
      const history = [];
      for (let h = 0; h < histCount; h++) {
        history.push({ date: isoDaysAgo(lastAgo + h * (100 + Math.floor(rnd() * 80))), place: 'Community Blood Camp', units: 1 });
      }
      out.push({
        id: 'seed_' + n,
        seed: true,
        role: 'donor',
        name: pick(female_ ? female : male) + ' ' + pick(last),
        phone: '00000' + String(10000 + Math.floor(rnd() * 89999)),
        gender: female_ ? 'female' : 'male',
        bloodGroup: guaranteed ? BLOOD_GROUPS[(i + ci) % 8] : pickGroup(),
        city: c.name,
        lat: c.lat + (rnd() - 0.5) * 0.16,
        lng: c.lng + (rnd() - 0.5) * 0.16,
        available: guaranteed ? true : rnd() > 0.3,
        consent: guaranteed ? true : rnd() > 0.12,
        lastDonation: (hasDonated || guaranteed) ? history[0].date : null,
        history,
        joined: Date.now() - Math.floor(rnd() * 300) * 86400000
      });
    }
  });
  return out;
}

/* ---------- sample blood banks (demo data, in-memory stock) ---------- */
const BANK_NAMES = ['Central Blood Bank', 'Lifeline Blood Centre', 'Red Drop Blood Bank', 'Sanjeevani Blood Centre', 'City Hospital Blood Bank'];

const Banks = (() => {
  const rnd = mulberry32(77);
  const list = [];
  CITIES.forEach((c, i) => {
    const k = i < 5 ? 2 : 1;
    for (let j = 0; j < k; j++) {
      const stock = {};
      BLOOD_GROUPS.forEach(g => {
        stock[g] = Math.floor(rnd() * (g.endsWith('-') ? 9 : 28));
      });
      list.push({
        id: 'bank_' + i + '_' + j,
        name: c.name + ' ' + BANK_NAMES[(i + j) % BANK_NAMES.length],
        city: c.name,
        lat: c.lat + (rnd() - 0.5) * 0.1,
        lng: c.lng + (rnd() - 0.5) * 0.1,
        phone: '00000' + String(10000 + Math.floor(rnd() * 89999)),
        hours: rnd() > 0.4 ? 'Open 24×7' : '8 AM – 8 PM',
        stock
      });
    }
  });
  return list;
})();
