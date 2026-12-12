# LifeLink – Emergency Blood Donor Network (PS03)

A front-end prototype built with **HTML, CSS, JavaScript and GSAP**. No build step and no backend.
Data is stored in the browser (`localStorage`), so it works offline-first for demos.

## Run it

Use a local server (needed for GPS location to work):

```bash
python -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly also works, except the "Use my current location" button.
GSAP loads from a CDN, so you need internet once. Without it the site still works, just without animations.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure, all views |
| `style.css` | Styling, responsive layout |
| `data.js` | Blood compatibility, cities, sample donors and blood banks, helpers, smart-match score |
| `store.js` | localStorage "database": users, requests, contacts, notifications |
| `animations.js` | All GSAP animations (hero, scroll reveals, counters, modal, radar, rings) |
| `app.js` | App logic and rendering |

## Feature map (problem statement → where)

**Expected**
- User and donor registration: *Sign in → Create account* (donor or patient/family)
- Blood group selection during registration: register form
- Search donors by blood group: *Find Donors* → blood group filter (+ compatible groups)
- Location-based donor discovery: city + radius slider, or GPS button
- Create emergency requests: *Emergency* page form
- Contact donors with consent: *Request contact*. Number stays masked until the donor accepts
- Update donor availability: *My Dashboard* → availability switch

**Bonus**
- Emergency notifications to nearby matching donors: creating a request alerts compatible, available, eligible, consenting donors within 30 km (bell icon, toasts, optional device notifications)
- Live donor availability updates: sample donors flip status every ~18 s; changes sync across open tabs
- Donation history and eligibility tracking: dashboard ring + log (90 days men / 120 days women)
- AI-based donor matching: *Smart match* ranks donors with a transparent 0-100 score (compatibility, distance, availability, eligibility, history)
- Blood bank integration: *Blood Banks* page with live-changing stock, call and directions
- Request status tracking: Created → Donors alerted → Donor found → Fulfilled, with timeline

## 2-minute demo script

1. **Home**: show the animated hero and live counters.
2. Create a **donor** account (e.g. O+, any city). Open the dashboard: availability switch, eligibility ring.
3. Open a **second tab** and create a **patient** account.
4. In the patient tab go to *Emergency*, raise a **B-** request in Delhi. The radar shows donors alerted.
5. Click **Smart match**, request contact from a donor. Sample donors accept after a few seconds and the number is revealed.
6. In the donor tab (matching group) the bell rings live; click **I can donate**. The patient tab updates instantly.
7. Mark the request **fulfilled**.

## Honest notes for judges / next steps

- All donors and blood banks are **sample data** with fake phone numbers. Sample donors auto-reply to contact requests for demo purposes.
- The "AI" matching is a rule-based scoring model. It could be extended with a learned model on response history.
- Passwords are only hashed with a simple demo hash. A production version needs a backend, OTP login, encrypted storage and real push notifications (FCM / WhatsApp / SMS).
- Location is city-level for privacy. Real deployments should consider fuzzing coordinates.
