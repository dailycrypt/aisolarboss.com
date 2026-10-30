/* AI SOLAR BOSS · PPA homepage behaviour.
   Hero roof scrub, Bill Splitter (signature), roofs rail, deal draw, mobile dock. */

(function () {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const peso = (n) => '₱' + Math.round(n).toLocaleString('en-PH');
  const pesoShort = (n) => {
    if (n >= 1e6) return '₱' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
    if (n >= 1e3) return '₱' + Math.round(n / 1e3) + 'K';
    return '₱' + Math.round(n);
  };

  /* Progress of a tall section through a sticky viewport, 0..1 */
  function progressOf(el) {
    const r = el.getBoundingClientRect();
    const run = r.height - window.innerHeight;
    return run <= 0 ? 0 : clamp(-r.top / run, 0, 1);
  }

  /* ================= ACT 1 · Roof scrub ================= */
  const heroEl = document.querySelector('.roof-hero');
  const heroCanvas = document.getElementById('roofHero');
  const hudKwp = document.getElementById('hudKwp');
  const lines = [...document.querySelectorAll('.roof-line')].map(el => {
    const [a, b] = el.dataset.win.split(',').map(Number);
    return { el, a, b };
  });
  let hero = null;
  if (heroCanvas && window.RoofScene) {
    hero = window.RoofScene(heroCanvas, { framing: 'hero' });
    const KW = window.RoofScene.PANEL_KW;
    const applyHero = (p) => {
      const fill = clamp((p - 0.06) / 0.8, 0, 1);
      hero.set({ fill, sun: clamp(0.15 + p * 0.85, 0, 1), cam: p });
      if (hudKwp) hudKwp.textContent = Math.round(fill * hero.total * KW).toLocaleString('en-PH');
      lines.forEach(({ el, a, b }) => {
        const on = p >= a && p < b;
        el.classList.toggle('off', !on);
        el.classList.toggle('below', p < a);
      });
    };
    if (reduced) {
      applyHero(1);
      lines.forEach(({ el }, i) => el.classList.toggle('off', i !== 0));
    } else {
      let last = -1;
      (function loop() {
        const p = Math.round(progressOf(heroEl) * 1000) / 1000;
        if (p !== last) { last = p; applyHero(p); }
        requestAnimationFrame(loop);
      })();
    }
  }

  /* ================= ACT 3 · Bill splitter ================= */
  const YIELD = 1330;          /* kWh per kWp per year, Philippine rooftop */
  const GROWTH = 1.02 * 0.995; /* +2%/yr price escalator, 0.5%/yr degradation */
  const SEG = {
    home:       { ppa: 10.23, disc: 0.15, term: 15, cov: 0.6,  maxKwp: 15,   bill: [3000, 60000, 12000],         drawMax: 15,   round: 0.5 },
    commercial: { ppa: 9.29,  disc: 0.25, term: 10, cov: 0.35, maxKwp: 1000, bill: [150000, 10000000, 1200000], drawMax: 1000, round: 5 },
    industrial: { ppa: 7.85,  disc: 0.25, term: 10, cov: 0.30, maxKwp: 3000, bill: [1000000, 40000000, 3500000], drawMax: 1400, round: 5 },
  };
  const $ = (id) => document.getElementById(id);
  const range = $('billRange');
  const segBtns = [...document.querySelectorAll('.seg [data-seg]')];
  let seg = 'commercial';
  let bill = SEG[seg].bill[2];
  let mini = null, miniFill = 0, miniTarget = 0, miniRaf = 0;

  const toPos = (b, s) => { const [lo, hi] = SEG[s].bill; return Math.round(1000 * Math.log(b / lo) / Math.log(hi / lo)); };
  const toBill = (pos, s) => {
    const [lo, hi] = SEG[s].bill;
    const raw = lo * Math.pow(hi / lo, pos / 1000);
    const step = raw < 20000 ? 500 : raw < 200000 ? 5000 : raw < 2e6 ? 25000 : 100000;
    return Math.round(raw / step) * step;
  };

  function model(s, b) {
    const S = SEG[s];
    const util = S.ppa / (1 - S.disc);
    const save = util - S.ppa;
    const kwhMo = b / util;
    let kwp = (S.cov * kwhMo * 12) / YIELD;
    const capped = kwp > S.maxKwp;
    kwp = Math.min(kwp, S.maxKwp);
    kwp = Math.max(S.round, Math.round(kwp / S.round) * S.round);
    const solarMo = (kwp * YIELD) / 12;
    const keep = solarMo * save;
    const us = solarMo * S.ppa;
    const grid = Math.max(0, b - solarMo * util);
    const termSave = solarMo * 12 * save * (Math.pow(GROWTH, S.term) - 1) / (GROWTH - 1);
    return { kwp, keep, us, grid, termSave, capped, total: grid + us, util };
  }

  function animateMini() {
    cancelAnimationFrame(miniRaf);
    const step = () => {
      miniFill += (miniTarget - miniFill) * (reduced ? 1 : 0.14);
      if (Math.abs(miniTarget - miniFill) < 0.001) miniFill = miniTarget;
      mini && mini.set({ fill: miniFill });
      if (miniFill !== miniTarget) miniRaf = requestAnimationFrame(step);
    };
    step();
  }

  let tearTimer = 0;
  function render() {
    if (!range) return;
    const S = SEG[seg];
    const m = model(seg, bill);
    $('billOut').textContent = peso(bill);
    range.style.setProperty('--pct', (range.value / 10) + '%');
    range.setAttribute('aria-valuetext', peso(bill) + ' per month');
    $('billMin').textContent = pesoShort(S.bill[0]);
    $('billMax').textContent = pesoShort(S.bill[1]);

    $('rTotal').textContent = peso(m.total);
    $('rGrid').textContent = peso(m.grid);
    $('rUs').textContent = peso(m.us);
    $('rKeep').textContent = peso(m.keep);
    $('rRate').textContent = `at ₱${S.ppa.toFixed(2)}/kWh incl. VAT, ${Math.round(S.disc * 100)}% below the grid`;
    $('rbGrid').style.flexBasis = (m.grid / bill * 100) + '%';
    $('rbUs').style.flexBasis = (m.us / bill * 100) + '%';
    $('rbKeep').style.flexBasis = (m.keep / bill * 100) + '%';

    const kwpTxt = m.kwp >= 1000 ? (m.kwp / 1000).toFixed(2).replace(/0$/, '') + ' MWp' : (S.round < 1 ? m.kwp.toFixed(1) : Math.round(m.kwp)) + ' kWp';
    $('mKwp').parentElement.innerHTML = `<span id="mKwp">${kwpTxt.replace(/ (kWp|MWp)$/, '')}</span> ${kwpTxt.endsWith('MWp') ? 'MWp' : 'kWp'} on your roof`;
    $('sYear').textContent = pesoShort(m.keep * 12);
    $('sTermLabel').textContent = `Saved over the ${S.term}-year term`;
    $('sTerm').textContent = pesoShort(m.termSave);
    $('sThen').textContent = `From year ${S.term + 1} the plant is yours, and so is every kWh it makes.`;

    const note = $('sNote');
    let msg = '';
    if (seg === 'commercial' && m.kwp < 100) msg = 'Below our 100 kWp core. We\'ll still look at it, though an audit may save you more first.';
    if (m.capped) msg = 'Sized at our single-roof ceiling. Larger loads usually mean multiple roofs or ground-mount; we\'ll model the portfolio.';
    note.hidden = !msg; note.textContent = msg;

    const cta = $('splitCta');
    const q = new URLSearchParams({ tier: 'ppa', seg, bill: String(bill), kwp: String(Math.round(m.kwp)) });
    cta.href = '/contact/?' + q.toString();

    miniTarget = clamp(m.kwp / S.drawMax, 0.02, 1);
    animateMini();

    /* The tear re-rips whenever the number changes */
    const tear = $('tear');
    if (tear && !reduced) {
      tear.classList.remove('torn');
      clearTimeout(tearTimer);
      tearTimer = setTimeout(() => tear.classList.add('torn'), 260);
    } else if (tear) tear.classList.add('torn');
  }

  function setSeg(s, keepBill) {
    seg = s;
    segBtns.forEach(b => b.setAttribute('aria-checked', String(b.dataset.seg === s)));
    if (!keepBill) bill = SEG[s].bill[2];
    range.value = toPos(bill, s);
    render();
  }

  if (range) {
    const miniCanvas = $('roofMini');
    if (miniCanvas && window.RoofScene) {
      mini = window.RoofScene(miniCanvas, { framing: 'mini' });
      mini.set({ sun: 0.85, cam: 0.6, fill: 0 });
    }
    range.addEventListener('input', () => { bill = toBill(+range.value, seg); render(); });
    segBtns.forEach(b => b.addEventListener('click', () => setSeg(b.dataset.seg)));
    /* Arrow keys across the radiogroup */
    document.querySelector('.seg').addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const i = segBtns.findIndex(b => b.dataset.seg === seg);
      const n = segBtns[(i + (e.key === 'ArrowRight' ? 1 : segBtns.length - 1)) % segBtns.length];
      n.focus(); setSeg(n.dataset.seg);
    });
    segBtns.forEach(b => b.tabIndex = b.dataset.seg === seg ? 0 : -1);
    const fixTabs = () => segBtns.forEach(b => b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1);
    segBtns.forEach(b => b.addEventListener('click', fixTabs));

    setSeg('commercial');

    /* Sample-roof cards feed the splitter */
    document.querySelectorAll('[data-try]').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.try, kwp = +btn.dataset.kwp, S = SEG[s];
        const util = S.ppa / (1 - S.disc);
        bill = Math.round(((kwp * YIELD / 12) / S.cov) * util / 500) * 500;
        setSeg(s, true);
        fixTabs();
        const target = document.getElementById('split');
        if (window.__lenis) window.__lenis.scrollTo(target, { offset: -20 });
        else target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      });
    });
  }

  /* ================= ACT 4 · Deal draw ================= */
  const flow = document.getElementById('dealFlow');
  if (flow) {
    const svg = flow.querySelector('svg');
    if (reduced) { flow.classList.add('in'); svg && svg.pauseAnimations && svg.pauseAnimations(); }
    else {
      const io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { flow.classList.add('in'); io.disconnect(); } }), { threshold: 0.35 });
      io.observe(flow);
    }
  }

  /* ================= ACT 5 · Roofs rail (desktop scroll-pan) ================= */
  const roofs = document.getElementById('roofs');
  const track = document.getElementById('roofsTrack');
  const wide = window.matchMedia('(min-width: 961px)');
  if (roofs && track && !reduced) {
    let dist = 0;
    const measure = () => {
      if (!wide.matches) { roofs.style.removeProperty('--rail-h'); track.style.transform = ''; dist = 0; return; }
      dist = Math.max(0, track.scrollWidth - window.innerWidth);
      roofs.style.setProperty('--rail-h', `calc(100vh + ${dist}px)`);
    };
    measure();
    addEventListener('resize', measure);
    wide.addEventListener ? wide.addEventListener('change', measure) : wide.addListener(measure);
    let last = -1;
    (function loop() {
      if (dist > 0) {
        const p = progressOf(roofs);
        if (p !== last) { last = p; track.style.transform = `translate3d(${-p * dist}px,0,0)`; }
      }
      requestAnimationFrame(loop);
    })();
  }

  /* ================= Mobile dock CTA ================= */
  const dock = document.getElementById('dockCta');
  if (dock) {
    const splitEl = document.getElementById('split');
    const closeEl = document.querySelector('.cta-kinetic');
    const update = () => {
      const y = window.scrollY;
      const sr = splitEl ? splitEl.getBoundingClientRect() : null;
      const cr = closeEl ? closeEl.getBoundingClientRect() : null;
      const inSplit = sr && sr.top < innerHeight * 0.6 && sr.bottom > innerHeight * 0.4;
      const inClose = cr && cr.top < innerHeight;
      dock.classList.toggle('show', y > innerHeight * 0.9 && !inSplit && !inClose);
    };
    addEventListener('scroll', update, { passive: true });
    update();
  }
})();
