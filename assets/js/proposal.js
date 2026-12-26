/* AI SOLAR BOSS · proposal form, live preview and lead capture. */
(function () {
  'use strict';
  const APP_ID = '6b2f90d3a4d3bec3a5cb5d25';
  const { SEG, model, kwpText, validRate } = window.PPA;
  const $ = (id) => document.getElementById(id);
  const peso = (n) => '₱' + Math.round(n).toLocaleString('en-PH');
  const form = $('propForm'), bill = $('p-bill'), kwh = $('p-kwh'), area = $('p-area');
  const segBtns = [...document.querySelectorAll('.seg [data-seg]')];
  const roof = window.RoofScene($('roofMini'), { framing: 'mini' });
  roof.set({ sun: 0.85, cam: 0.6 });

  const p = new URLSearchParams(location.search);
  let seg = SEG[p.get('seg')] ? p.get('seg') : 'commercial';
  let billRead = false;
  let last = null; /* what the PDF is drawn from */
  const startBill = Math.round(+p.get('bill'));
  bill.value = startBill >= 1000 ? startBill : SEG[seg].bill[2];
  const startRate = +p.get('rate');
  if (startBill >= 1000 && validRate(startRate)) { /* the splitter only sends a rate it read from a bill */
    kwh.value = Math.round(startBill / startRate); billRead = true;
  }

  /* Today in Manila, as the earliest call date */
  $('p-date').min = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());

  function current() {
    const b = +bill.value || 0;
    const rate = +kwh.value > 0 ? b / +kwh.value : null;
    return { b, rate, m: model(seg, b, { rate, area: +area.value }) };
  }

  function render() {
    const S = SEG[seg], { b, rate, m } = current();
    segBtns.forEach((x) => { const on = x.dataset.seg === seg; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
    if (b < 1000) return;
    $('vTitle').textContent = kwpText(m.kwp, S.round) + ' on your roof, ' + Math.round(m.pct * 100) + '% off the whole bill';
    [['vbGrid', m.grid], ['vbUs', m.us], ['vbKeep', m.keep]].forEach(([id, v]) => { $(id).style.flexBasis = (v / b * 100) + '%'; });
    $('vPpa').textContent = '₱' + m.ppa.toFixed(2) + '/kWh';
    $('vUtilLabel').textContent = m.own ? 'Your billed rate' : 'Utility rate we assumed';
    $('vUtil').textContent = '₱' + m.util.toFixed(2) + '/kWh';
    $('vKeep').textContent = peso(m.keep);
    $('vTermLabel').textContent = 'Saved over ' + S.term + ' years';
    $('vTerm').textContent = peso(m.termSave);
    const w = [];
    if (rate && !validRate(rate)) w.push('That bill and kWh work out to ₱' + rate.toFixed(2) + '/kWh, which looks off, so we used our assumed rate.');
    if (m.roofLimited) w.push('Sized to your roof area, not your full load.');
    if (m.capped) w.push('Sized at our single-roof ceiling. We can model more roofs with you.');
    if ($('p-load').value === 'night') w.push('Solar works in daylight. With mostly night use, the real size may be smaller.');
    if ($('p-own').value === 'lease') w.push('A leased building needs the owner to agree to the term.');
    $('vWarn').textContent = w.join(' '); $('vWarn').hidden = !w.length;
    roof.set({ fill: Math.max(0.02, Math.min(1, m.kwp / S.drawMax)) });
  }

  segBtns.forEach((x) => x.addEventListener('click', () => { seg = x.dataset.seg; render(); }));
  document.querySelector('.seg').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = segBtns.findIndex((x) => x.dataset.seg === seg);
    const n = segBtns[(i + (e.key === 'ArrowRight' ? 1 : segBtns.length - 1)) % segBtns.length];
    seg = n.dataset.seg; render(); n.focus();
  });
  form.addEventListener('input', render);
  window.BillReader.mount($('billRead'), (r) => {
    bill.value = r.amount; kwh.value = r.rate ? r.kwh : ''; seg = r.seg; billRead = true; render();
  });
  render();

  function loadPdfLib() {
    if (window.jspdf) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = '/assets/vendor/jspdf.umd.min.js'; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
  }
  async function download() {
    await loadPdfLib();
    window.buildProposal(last).save('AI-Solar-Boss-Proposal-' + last.ref + '.pdf');
  }
  const showError = (t) => { $('propError').textContent = t; $('propError').hidden = false; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    if (d._honey) return;
    delete d._honey;
    const S = SEG[seg], { b, m } = current();
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    const ref = day.replace(/-/g, '') + '-' + [...crypto.getRandomValues(new Uint8Array(3))].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
    ['phone', 'call_date'].forEach((k) => { if (!d[k]) delete d[k]; });
    if (!d.call_date) delete d.call_window;
    const label = { home: 'Home', commercial: 'Commercial', industrial: 'Industrial' }[seg];
    const lead = {
      ...d, tier: 'ppa', status: 'new', segment: seg, monthly_bill: b, estimated_kwp: m.kwp,
      facility: label + ', about ' + peso(b) + '/month, proposal ' + kwpText(m.kwp, S.round),
      proposal_ref: ref, bill_read: billRead,
    };
    if (m.own) lead.monthly_kwh = Math.round(m.kwhMo);
    if (+area.value > 0) lead.roof_area_m2 = +area.value;

    const btn = $('propSubmit'), text = btn.textContent;
    btn.disabled = true; btn.textContent = 'Creating…'; $('propError').hidden = true;
    try {
      const res = await fetch(window.ASB_API + '/api/apps/' + APP_ID + '/entities/Inquiry', {
        method: 'POST', headers: { 'X-App-Id': APP_ID, 'Content-Type': 'application/json' }, body: JSON.stringify(lead),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
    } catch (_) {
      showError('Your proposal was not created. Check your connection and try again, or email hello@aisolarboss.com.');
      btn.disabled = false; btn.textContent = text;
      return;
    }
    btn.disabled = false; btn.textContent = text;
    last = { ref, day, seg, label, S, b, m, name: d.name, company: d.company, night: d.load_profile === 'night', lease: d.roof_ownership === 'lease', roofImage: $('roofMini').toDataURL('image/jpeg', 0.88), roofRatio: $('roofMini').width / $('roofMini').height };
    $('propDoneText').textContent = 'Reference ' + ref + '. ' + (d.call_date
      ? "We'll confirm your call request by email."
      : 'Reply to our follow-up, or email hello@aisolarboss.com, when you want to talk it through.');
    form.hidden = true; $('propDone').hidden = false; $('propDone').focus();
    download().catch(() => { $('propDoneText').textContent += ' The download did not start, so use the button below.'; });
  });
  $('propDownload').addEventListener('click', download);
  $('propAgain').addEventListener('click', () => { $('propDone').hidden = true; form.hidden = false; });
})();
