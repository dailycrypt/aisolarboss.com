/* AI SOLAR BOSS · draws the two-page proposal. Uses "PHP": the built-in PDF fonts have no peso sign. */
(function (global) {
  'use strict';
  const CARBON = [11, 12, 14], CREAM = [242, 237, 227], AMBER = [255, 179, 0], INK = [24, 24, 26], DIM = [98, 96, 92], LINE = [217, 211, 199], GRID = [59, 63, 71], SOLAR = [90, 136, 201];
  const php = (n) => 'PHP ' + Math.round(n).toLocaleString('en-US');
  const rate = (n) => 'PHP ' + n.toFixed(2) + '/kWh';
  const L = 18, R = 192, W = R - L;

  global.buildProposal = function (d) {
    const { m, S } = d;
    const doc = new global.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    doc.setProperties({ title: 'Rooftop solar PPA proposal ' + d.ref, author: 'AI Solar Boss' });
    const size = global.PPA.kwpText(m.kwp, S.round);
    const text = (t, x, y, pt, color, o) => {
      o = o || {};
      doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(pt); doc.setTextColor(...color);
      doc.text(t, x, y, { align: o.align || 'left', lineHeightFactor: 1.35 });
    };
    const wrap = (t, w, pt, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(pt); return doc.splitTextToSize(t, w); };
    const rule = (y) => { doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.line(L, y, R, y); };
    const footer = (n) => {
      text('AI Solar Boss  |  hello@aisolarboss.com  |  aisolarboss.com', L, 287, 8, DIM);
      text(d.ref + '  |  ' + n + ' of 2', R, 287, 8, DIM, { align: 'right' });
    };

    /* ---- Page 1: the offer ---- */
    doc.setFillColor(...CARBON); doc.rect(0, 0, 210, 118, 'F');
    const iw = 104, ih = iw / d.roofRatio;
    doc.addImage(d.roofImage, 'JPEG', 210 - iw, 30, iw, ih);
    doc.setFillColor(...AMBER); doc.circle(L + 2, 17, 2, 'F');
    text('AI SOLAR BOSS', L + 7, 18.6, 11, CREAM, { bold: true });
    text('Indicative PPA proposal', R, 18.6, 9, CREAM, { align: 'right' });
    text(size, L, 52, 38, AMBER, { bold: true });
    text('on your roof.', L, 63, 20, CREAM, { bold: true });
    text('PHP 0 upfront.', L, 72, 20, CREAM, { bold: true });
    const who = wrap(d.company, 78, 11, true).slice(0, 2);
    text('Prepared for', L, 93, 8.5, [180, 176, 168]);
    text(who, L, 99, 11, CREAM, { bold: true });
    text(wrap(d.name + ', ' + d.day, 78, 9)[0], L, 99 + who.length * 5.4, 9, [205, 200, 191]);

    let y = 132;
    text('Your monthly bill, split', L, y, 14, INK, { bold: true });
    text('Today: ' + php(d.b), R, y, 10, DIM, { align: 'right' });
    y += 5;
    let x = L;
    [[m.grid, GRID], [m.us, SOLAR], [m.keep, AMBER]].forEach(([v, c]) => {
      const w = (v / d.b) * W; doc.setFillColor(...c); doc.rect(x, y, w, 9, 'F'); x += w;
    });
    y += 17;
    [['Still from the grid', m.grid, GRID], ['Solar, billed by us', m.us, SOLAR], ['Yours to keep', m.keep, AMBER]].forEach(([t, v, c], i) => {
      const cx = L + i * (W / 3);
      doc.setFillColor(...c); doc.rect(cx, y - 2.6, 3, 3, 'F');
      text(t, cx + 5, y, 9, DIM);
      text(php(v), cx, y + 7.5, 14, INK, { bold: true });
    });
    y += 14;
    text('That is ' + Math.round(m.pct * 100) + '% off the whole bill. The ' + Math.round(S.disc * 100) + '% discount applies to the solar kWh only.', L, y, 9, DIM);

    y += 13;
    text('The terms', L, y, 14, INK, { bold: true });
    y += 4;
    [
      ['Plant size', size + ' (' + d.label.toLowerCase() + ')'],
      ['Solar output, year 1', Math.round(m.years[0].kwh).toLocaleString('en-US') + ' kWh'],
      ['Your solar rate, year 1', rate(m.ppa) + ' incl. VAT, rising 2% a year'],
      [m.own ? 'Your billed rate' : 'Utility rate assumed', rate(m.util)],
      ['Term', S.term + ' years, then title to the plant transfers to you'],
      ['We cover', 'Financing, construction, insurance, operation and maintenance'],
      ['Saved in year 1', php(m.years[0].saved)],
      ['Saved over ' + S.term + ' years', php(m.termSave)],
    ].forEach(([k, v]) => { rule(y); y += 6.4; text(k, L, y, 10, DIM); text(v, L + 58, y, 10, INK, { bold: true }); y += 2.9; });
    rule(y);
    text('Indicative only, within about 15%. This is not an offer or a contract.', L, y + 7, 9, DIM);
    footer(1);

    /* ---- Page 2: the years ---- */
    doc.addPage();
    doc.setFillColor(...AMBER); doc.rect(0, 0, 210, 3, 'F');
    y = 20;
    text('Savings, year by year', L, y, 18, INK, { bold: true });
    y += 9;
    const cols = [[L, 'Year', 'left'], [70, 'Solar kWh', 'right'], [104, 'Utility rate', 'right'], [134, 'Your rate', 'right'], [163, 'You save', 'right'], [R, 'Running total', 'right']];
    cols.forEach(([cx, t, align]) => text(t, cx, y, 8.5, DIM, { align }));
    y += 2.5;
    const rowH = S.term > 10 ? 6.1 : 7.2;
    const f = (n) => Math.round(n).toLocaleString('en-US');
    m.years.forEach((r) => {
      rule(y); y += rowH;
      const cy = y - 2;
      [String(r.year), f(r.kwh), r.util.toFixed(2), r.ppa.toFixed(2), f(r.saved), f(r.total)].forEach((t, i) =>
        text(t, cols[i][0], cy, 9.5, INK, { align: cols[i][2], bold: i === 5 }));
    });
    rule(y);
    y += 5;
    text('Peso amounts. Rates are per kWh and include VAT.', L, y, 8.5, DIM);

    y += 12;
    text('What these numbers rest on', L, y, 14, INK, { bold: true });
    y += 7;
    const notes = [
      m.own ? 'Your rate is your bill divided by your kWh. Fixed and demand charges are inside it, and solar may not reduce those.' : 'You gave no kWh, so we assumed a typical utility rate. Your own rate will change the price and the savings.',
      'Output of 1,330 kWh per kWp a year, falling 0.5% a year. Utility and solar rates both rise 2% a year.',
      'All solar output is used on site or credited at the same value. Exports normally earn less, so interval data matters.',
      m.roofLimited ? 'The plant is limited by the roof area you gave, at 7 m² per kWp.' : 'Roof area, structure and shading have not been checked.',
      'Net metering depends on your distribution utility and on current DOE and ERC rules.',
    ];
    if (d.night) notes.push('You use most power at night, so the final plant may be smaller.');
    if (d.lease) notes.push('The building is leased, so its owner must agree to the term.');
    notes.forEach((t) => {
      const l = wrap(t, W - 6, 9.5);
      doc.setFillColor(...AMBER); doc.rect(L, y - 2.2, 2, 2, 'F');
      text(l, L + 6, y, 9.5, INK); y += l.length * 4.6 + 2;
    });

    y += 6;
    text('Next steps', L, y, 14, INK, { bold: true });
    y += 7;
    ['Send 12 months of bills, and interval data if your utility provides it.', 'We survey the roof and size the plant from an energy audit.', 'You get a firm PPA to review. Nothing binds you until you sign it.'].forEach((t, i) => {
      text(String(i + 1), L, y, 10, INK, { bold: true }); text(t, L + 6, y, 9.5, INK); y += 6.4;
    });
    text('Produced by the AI Solar Boss model from details you entered. An engineer has not reviewed it yet.', L, 280, 8.5, DIM);
    footer(2);
    return doc;
  };
})(window);
