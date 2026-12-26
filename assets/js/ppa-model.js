/* AI SOLAR BOSS · the PPA model, shared by the Bill Splitter and the proposal. */
(function (global) {
  'use strict';
  const YIELD = 1330;      /* kWh per kWp per year, Philippine rooftop */
  const ESCALATOR = 1.02;  /* PPA price and utility rate, per year */
  const DEGRADE = 0.995;   /* panel output, per year */
  const M2_PER_KWP = 7;    /* usable roof area, with walkways and spacing */
  const SEG = {
    home:       { ppa: 10.23, disc: 0.15, term: 15, cov: 0.6,  maxKwp: 15,   bill: [3000, 60000, 12000],         drawMax: 15,   round: 0.5 },
    commercial: { ppa: 9.29,  disc: 0.25, term: 10, cov: 0.35, maxKwp: 1000, bill: [150000, 10000000, 1200000], drawMax: 1000, round: 5 },
    industrial: { ppa: 7.85,  disc: 0.25, term: 10, cov: 0.30, maxKwp: 3000, bill: [1000000, 40000000, 3500000], drawMax: 1400, round: 5 },
  };
  /* A rate outside this range is a misread bill, not a tariff */
  const validRate = (r) => Number.isFinite(r) && r >= 5 && r <= 30;

  /* rate: the visitor's own ₱/kWh, when their bill shows it. area: usable roof m². */
  function model(s, b, opts) {
    const S = SEG[s], o = opts || {};
    const own = validRate(o.rate);
    const util = own ? o.rate : S.ppa / (1 - S.disc);
    const ppa = own ? util * (1 - S.disc) : S.ppa;
    const save = util - ppa;
    const kwhMo = b / util;
    let kwp = (S.cov * kwhMo * 12) / YIELD;
    const capped = kwp > S.maxKwp;
    kwp = Math.min(kwp, S.maxKwp);
    const roofMax = o.area > 0 ? o.area / M2_PER_KWP : Infinity;
    const roofLimited = roofMax < kwp;
    kwp = Math.min(kwp, roofMax);
    kwp = Math.max(S.round, (roofLimited ? Math.floor(kwp / S.round) : Math.round(kwp / S.round)) * S.round);
    const solarMo = (kwp * YIELD) / 12;
    const keep = solarMo * save;
    const us = solarMo * ppa;
    const grid = Math.max(0, b - solarMo * util);
    const years = [];
    let sum = 0;
    for (let i = 0; i < S.term; i++) {
      const kwh = kwp * YIELD * Math.pow(DEGRADE, i), up = Math.pow(ESCALATOR, i);
      sum += kwh * save * up;
      years.push({ year: i + 1, kwh, util: util * up, ppa: ppa * up, saved: kwh * save * up, total: sum });
    }
    return { kwp, keep, us, grid, termSave: sum, capped, roofLimited, total: grid + us, util, ppa, own, kwhMo, years, pct: keep / b };
  }

  const kwpText = (k, round) => k >= 1000
    ? (k / 1000).toFixed(2).replace(/0$/, '') + ' MWp'
    : (round < 1 ? k.toFixed(1) : Math.round(k)) + ' kWp';

  /* The Base44 copy serves its own API; every other host calls it there */
  global.ASB_API = location.hostname.endsWith('.base44.app') ? '' : 'https://ai-solar-boss-a5cb5d25.base44.app';
  global.PPA = { SEG, YIELD, M2_PER_KWP, model, kwpText, validRate };
})(window);
