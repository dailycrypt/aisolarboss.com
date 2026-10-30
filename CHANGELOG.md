# Changelog

## v2.0.0 — 2026-10-30 · Rooftop Solar PPA relaunch (homepage)

The homepage now sells the PPA offer from the Oct 2026 briefing deck: ₱0 upfront, pay per kWh 25% below the utility rate (homes 15%), title transfers after the term.

- **Hero:** procedural canvas render of a Laguna warehouse roof (`assets/js/roof.js`). Scroll lays ~2,400 panels onto the roof while the sun rises; a HUD counts kWp. Replaces the WebGL sun on the home page.
- **Signature, the Bill Splitter (`#split`):** visitor sets a monthly bill per segment; a receipt splits it into grid / us / yours-to-keep, the "keep" strip tears off, and a second roof render fills to the system size. CTA carries `seg`, `bill`, `kwp` to /contact/, which pre-fills the brief.
- **Model:** 1,330 kWh/kWp/yr, +2%/yr escalator, 0.5%/yr degradation; reproduces the deck's commercial and industrial customer savings within 1–2%.
- New acts: Why now (sourced ledger), The deal (three-party flow), sample roofs rail, contract terms, engineer, capital-partner band (no returns published).
- Contact form: new `ppa` and `capital` options; prefill from the splitter. "Solar PPA" link added to every page's nav.

## v1.0.0 — 2026-07-09 · Initial build + two iteration passes

### Build
- Full static site: home, /work, /pricing, /guide (+3 briefings), /contact, 404.
- "Carbon & Flare" design system; WebGL shader sun hero; Daybreak scroll transition; kinetic CTA.

### Pass 1 — Design & Craft Audit (logged findings → fixes)
1. **No-JS failure mode**: `.reveal` elements stayed `opacity:0` if JavaScript never ran → hidden states now gated behind an `html.js` class set by an inline head script on every page.
2. **Contrast**: `--cream-faint` (38% cream) measured ≈3.2:1 on carbon for small mono labels → bumped to 46% (≈4.5:1) across labels, tier tags, article meta.
3. **Focus states on light sections**: amber outline was near-invisible on cream → dedicated darker outline color (`#8a4f00`) for `.section--light`.
4. **Mobile stats rhythm**: at ≤480px the 2nd stat lost its top separator due to a cascading tablet rule → explicit border restored in the 480px block.
5. **Daybreak legibility**: cream text sat on the amber sun for a beat during the flip → theme-switch threshold moved from 0.52 → 0.50 progress so ink text lands as the sun reaches the text.
6. **Kinetic CTA without GSAP**: outline text would never fill if the GSAP CDN was blocked → now falls back to the filled state whenever ScrollTrigger is unavailable (not just reduced motion).

### Pass 2 — Elevation Pass (good → exceptional)
1. **Flagship tier signature**: animated conic-gradient border shimmer on the Blueprint card (`@property --ang` + masked conic gradient) — reads as "energized," pauses under reduced motion.
2. **Hero exit choreography**: hero content now scrubs out (fade + rise) as you scroll into the stats strip, instead of being dumbly covered.
3. **Daybreak telemetry**: added the pulsing `T+00:00 · monitoring active` mono caption that appears the moment the page "lights up" — ties the transition to the Command-tier story.
4. **Cross-browser pass**: `-webkit-backdrop-filter` for Safari nav blur; `100vh` fallbacks ahead of `100svh` for older Safari; `-webkit-mask-composite` for the shimmer border; marquee, text-stroke, and importmap verified against current Chrome/Safari/Firefox support.
