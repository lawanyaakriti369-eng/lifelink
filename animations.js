/* =========================================================
   LifeLink – GSAP animations
   Every function is safe to call even if GSAP failed to load
   (e.g. offline): the site simply works without motion.
   ========================================================= */

const FX = (() => {
  const has = typeof gsap !== 'undefined';
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const anim = has && !reduce;
  const st = has && typeof ScrollTrigger !== 'undefined';
  if (st) gsap.registerPlugin(ScrollTrigger);

  const q = (s, r = document) => Array.from(r.querySelectorAll(s));
  const revealMap = new WeakMap();
  let radarTl = null;

  /* ---------- page-level ---------- */
  function init() {
    if (!anim) return;
    // slow floating background blobs
    gsap.to('.blob', {
      x: 'random(-70, 70)', y: 'random(-50, 50)', duration: 'random(9, 15)',
      ease: 'sine.inOut', repeat: -1, yoyo: true, repeatRefresh: true, stagger: 1.2
    });
    // scroll progress bar
    if (st) {
      gsap.to('#progress', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
    }
    // gentle mouse parallax on the hero artwork
    const hero = document.querySelector('.hero');
    const art = document.querySelector('.hero-art');
    if (hero && art && window.matchMedia('(pointer: fine)').matches) {
      const xTo = gsap.quickTo(art, 'x', { duration: 0.8, ease: 'power3' });
      const yTo = gsap.quickTo(art, 'y', { duration: 0.8, ease: 'power3' });
      hero.addEventListener('mousemove', e => {
        const r = hero.getBoundingClientRect();
        xTo(((e.clientX - r.left) / r.width - 0.5) * 28);
        yTo(((e.clientY - r.top) / r.height - 0.5) * 18);
      });
    }
  }

  /* hero intro: headline words, buttons, stats, drop, rings, heartbeat */
  function heroIntro() {
    if (!anim) return;
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.hero-title .w', { yPercent: 90, opacity: 0, rotate: 3, duration: 0.8, stagger: 0.045 })
      .from('.hero .pill', { y: -14, opacity: 0, duration: 0.5 }, 0)
      .from('.hero-sub', { y: 20, opacity: 0, duration: 0.6 }, '-=0.5')
      .from('.hero .cta-row .btn', { y: 20, opacity: 0, scale: 0.94, stagger: 0.1, duration: 0.5 }, '-=0.4')
      .from('.hero .stat', { y: 24, opacity: 0, stagger: 0.08, duration: 0.5 }, '-=0.3');

    gsap.from('.hero-art .drop-wrap', { scale: 0.35, opacity: 0, rotate: -14, duration: 1.3, ease: 'elastic.out(1, 0.6)', delay: 0.2 });
    gsap.to('.hero-art .drop-wrap', { y: -14, duration: 2.2, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.4 });
    gsap.fromTo('.hero-art .ring', { scale: 0.55, opacity: 0.6 }, { scale: 1.55, opacity: 0, duration: 3.2, ease: 'power1.out', repeat: -1, stagger: 1.05 });

    const path = document.querySelector('.heartbeat path');
    if (path && path.getTotalLength) {
      const L = path.getTotalLength();
      gsap.set(path, { strokeDasharray: L, strokeDashoffset: L });
      gsap.to(path, { strokeDashoffset: -L, duration: 3.2, ease: 'none', repeat: -1 });
    }
  }

  /* ---------- views ---------- */
  function viewIn(el) {
    if (!anim || !el) return;
    gsap.fromTo(el, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', clearProps: 'transform,opacity' });
    revealIn(el);
    counters(el);
  }

  /* scroll-triggered reveal for .reveal elements */
  function revealIn(root) {
    if (!anim || !st || !root) return;
    (revealMap.get(root) || []).forEach(t => t.kill());
    const els = q('.reveal', root);
    if (!els.length) return;
    gsap.set(els, { opacity: 0, y: 34 });
    const trig = ScrollTrigger.batch(els, {
      start: 'top 92%', once: true,
      onEnter: b => gsap.to(b, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: 'power3.out', overwrite: true })
    });
    revealMap.set(root, trig);
    ScrollTrigger.refresh();
  }

  /* animated number counters: <b data-count="42"> */
  function counters(root) {
    q('[data-count]', root).forEach(el => {
      const target = +el.dataset.count || 0;
      if (!anim) { el.textContent = target.toLocaleString('en-IN'); return; }
      const o = { v: 0 };
      gsap.to(o, {
        v: target, duration: 1.6, ease: 'power2.out', delay: 0.15,
        onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-IN'); }
      });
    });
  }

  /* generic stagger for lists of cards */
  function staggerIn(nodes) {
    if (!anim || !nodes || !nodes.length) return;
    gsap.from(nodes, { opacity: 0, y: 22, scale: 0.97, duration: 0.45, stagger: { each: 0.045, amount: 0.7 }, ease: 'power2.out', clearProps: 'transform,opacity' });
  }

  /* ---------- toasts / modal / drawer ---------- */
  function toastIn(el) {
    if (!anim) return;
    gsap.from(el, { x: 70, opacity: 0, scale: 0.95, duration: 0.5, ease: 'back.out(1.6)' });
  }
  function toastOut(el, done) {
    if (!anim) return done && done();
    gsap.to(el, { x: 70, opacity: 0, duration: 0.3, ease: 'power2.in', onComplete: done });
  }

  function modalIn(m) {
    if (!anim) return;
    const p = m.querySelector('.modal-panel');
    gsap.killTweensOf([m, p]);
    gsap.fromTo(m, { opacity: 0 }, { opacity: 1, duration: 0.25 });
    gsap.fromTo(p, { y: 50, scale: 0.94, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.5)' });
  }
  function modalOut(m, done) {
    stopRadar();
    if (!anim) return done && done();
    const p = m.querySelector('.modal-panel');
    gsap.to(p, { y: 30, scale: 0.96, opacity: 0, duration: 0.22, ease: 'power2.in' });
    gsap.to(m, { opacity: 0, duration: 0.25, onComplete: done });
  }

  function drawerIn(d) {
    if (!anim) return;
    const p = d.querySelector('.drawer-panel');
    gsap.fromTo(d, { opacity: 0 }, { opacity: 1, duration: 0.25 });
    gsap.fromTo(p, { xPercent: 100 }, { xPercent: 0, duration: 0.45, ease: 'power3.out' });
    gsap.from(d.querySelectorAll('.notif'), { x: 30, opacity: 0, stagger: 0.05, duration: 0.4, delay: 0.15, ease: 'power2.out' });
  }
  function drawerOut(d, done) {
    if (!anim) return done && done();
    gsap.to(d.querySelector('.drawer-panel'), { xPercent: 100, duration: 0.3, ease: 'power2.in' });
    gsap.to(d, { opacity: 0, duration: 0.3, onComplete: done });
  }

  /* ---------- special effects ---------- */
  /* radar ripple + counter for the "alert sent" modal */
  function radar(root, count) {
    const num = root.querySelector('.big-num');
    if (!anim) { if (num) num.textContent = count; return; }
    stopRadar();
    radarTl = gsap.timeline();
    radarTl.fromTo(root.querySelectorAll('.radar .r'), { scale: 0.3, opacity: 0.9 }, { scale: 1.25, opacity: 0, duration: 1.8, ease: 'power1.out', repeat: -1, stagger: 0.6 }, 0);
    radarTl.from(root.querySelector('.radar .core'), { scale: 0, duration: 0.6, ease: 'elastic.out(1, .5)' }, 0);
    if (num) {
      const o = { v: 0 };
      gsap.to(o, { v: count, duration: 1.2, delay: 0.3, ease: 'power2.out', onUpdate: () => { num.textContent = Math.round(o.v); } });
    }
  }
  function stopRadar() { if (radarTl) { radarTl.kill(); radarTl = null; } }

  /* circular progress (eligibility ring) */
  function ring(circle, pct) {
    if (!circle) return;
    const C = 2 * Math.PI * (+circle.getAttribute('r'));
    circle.style.strokeDasharray = C;
    if (!anim) { circle.style.strokeDashoffset = C * (1 - pct); return; }
    gsap.fromTo(circle, { strokeDashoffset: C }, { strokeDashoffset: C * (1 - pct), duration: 1.3, ease: 'power2.out', delay: 0.2 });
  }

  /* highlight an element (e.g. a request just opened from an alert) */
  function flash(el) {
    if (!anim || !el) return;
    gsap.fromTo(el, { boxShadow: '0 0 0 3px rgba(255,59,92,.95), 0 0 40px rgba(255,59,92,.5)' },
      { boxShadow: '0 0 0 0 rgba(255,59,92,0), 0 0 0 rgba(255,59,92,0)', duration: 1.8, ease: 'power2.out', clearProps: 'boxShadow' });
  }

  /* bell shake + badge pop */
  function shake(el) {
    if (!anim || !el) return;
    gsap.fromTo(el, { rotate: 0 }, { keyframes: [{ rotate: 16 }, { rotate: -14 }, { rotate: 10 }, { rotate: -6 }, { rotate: 0 }], duration: 0.7, ease: 'power1.inOut' });
  }
  function pop(el) {
    if (!anim || !el) return;
    gsap.fromTo(el, { scale: 0.4 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' });
  }

  return { init, heroIntro, viewIn, revealIn, counters, staggerIn, toastIn, toastOut, modalIn, modalOut, drawerIn, drawerOut, radar, stopRadar, ring, flash, shake, pop };
})();
