/* AI SOLAR BOSS · turns a bill photo or PDF into numbers.
   The file is shrunk to one image here, read by the server, and not saved. */
(function (global) {
  'use strict';
  const MAX_SIDE = 2000;
  const MESSAGES = {
    unreadable: "We couldn't find the amount on that file. Try a clearer photo of the page with the total, or type the amount.",
    daily_limit: 'Bill reading has reached its limit for today. Please type the amount instead.',
    bad_file: 'That file could not be opened. Use a JPG, PNG or PDF, or type the amount.',
    other: 'The bill was not read. Check your connection and try again, or type the amount.',
  };
  const fail = (code) => Object.assign(new Error(code), { userMessage: MESSAGES[code] || MESSAGES.other });

  function toJpeg(canvas) {
    return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(fail('bad_file'))), 'image/jpeg', 0.85));
  }
  function sheet(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    return [c, x];
  }

  async function imageToJpeg(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const [c, x] = sheet(img.naturalWidth * k, img.naturalHeight * k);
      x.drawImage(img, 0, 0, c.width, c.height);
      return await toJpeg(c);
    } finally { URL.revokeObjectURL(url); }
  }

  /* First two pages, stacked: the total is on one of them */
  async function pdfToJpeg(file) {
    const lib = await import('/assets/vendor/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs/pdf.worker.min.mjs';
    const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
    const doc = await task.promise;
    try {
      const pages = [];
      for (let n = 1; n <= Math.min(2, doc.numPages); n++) {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 1300 / Math.max(base.width, 1) });
        const [c] = sheet(viewport.width, Math.min(viewport.height, 2600));
        await page.render({ canvas: c, viewport }).promise;
        pages.push(c);
      }
      const [out, x] = sheet(Math.max(...pages.map((p) => p.width)), pages.reduce((h, p) => h + p.height, 0));
      let y = 0;
      pages.forEach((p) => { x.drawImage(p, 0, y); y += p.height; });
      return await toJpeg(out);
    } finally { task.destroy(); }
  }

  async function read(file) {
    let blob;
    try {
      const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      blob = await (pdf ? pdfToJpeg(file) : imageToJpeg(file));
    } catch (_) { throw fail('bad_file'); }

    const res = await fetch(global.ASB_API + '/api/public-routes/read-bill', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
      .catch(() => { throw fail('other'); });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.bill) throw fail(body.error);

    const b = body.bill;
    /* Bills outside a normal month are scaled to 30 days */
    const scaled = b.billing_days && (b.billing_days < 25 || b.billing_days > 35);
    const k = scaled ? 30 / b.billing_days : 1;
    const rate = b.kwh ? b.amount_php / b.kwh : NaN;
    const amount = Math.round(b.amount_php * k);
    let seg = b.customer_class;
    if (!seg) seg = amount <= 60000 ? 'home' : 'commercial';
    if (seg === 'industrial' && amount < 1000000) seg = 'commercial';
    return { amount, seg, rate: global.PPA.validRate(rate) ? rate : null, kwh: b.kwh ? Math.round(b.kwh * k) : null, demand: b.demand_kw, utility: b.utility, scaled };
  }

  function describe(r) {
    const parts = ['₱' + r.amount.toLocaleString('en-PH')];
    if (r.kwh) parts.push(r.kwh.toLocaleString('en-PH') + ' kWh');
    if (r.rate) parts.push('₱' + r.rate.toFixed(2) + '/kWh');
    return 'Read from your ' + (r.utility ? r.utility + ' ' : '') + 'bill: ' + parts.join(', ') + (r.scaled ? ' (scaled to 30 days)' : '') + '. Please check it against the bill.';
  }

  /* Wires one .bill-read block: a button, a file input and a status line */
  function mount(root, onRead) {
    const input = root.querySelector('input[type=file]');
    const btn = root.querySelector('button');
    const out = root.querySelector('[role=status]');
    const label = btn.textContent;
    btn.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      btn.disabled = true; btn.textContent = 'Reading your bill…';
      out.hidden = true;
      try {
        const r = await read(file);
        out.textContent = describe(r);
        out.className = 'bill-read-out';
        onRead(r);
      } catch (e) {
        out.textContent = e.userMessage || MESSAGES.other;
        out.className = 'bill-read-out bill-read-out--bad';
      } finally {
        out.hidden = false;
        btn.disabled = false; btn.textContent = label;
        input.value = '';
      }
    });
  }

  global.BillReader = { mount };
})(window);
