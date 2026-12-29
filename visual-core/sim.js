/* Brisingo visual core. Mozilla Public License 2.0: https://mozilla.org/MPL/2.0/ */
// Simulations: a scene with controls instead of a clock. Load after engine.js and kit.js, before any sim file.
// The website, the decks and the review sheets all draw a sim with Sim.mount. It draws no controls: each host has its own.
//
//   SIMS['my-sim'] = {
//     size: [720, 360],          // drawing size
//     narrow: [360, 340],        // optional second size for phones; setup and draw read S.size
//     params: [ { id, type: 'range', min, max, step, default, unit, label },
//               { id, type: 'choice', default, options: [{ value, label }], label } ],
//                                  // a range may have format(v, tr): how the host writes its value
//     compute(p) { ... },        // the physics: pure, returns numbers, state names and arrays or objects of those
//     readout(r, tr) { ... },    // [{ label, value, color }], color is a token name
//     describe(r, tr) { ... },   // one sentence for screen readers
//     setup(S) { ... },          // create the elements once
//     draw(S, r) { ... },        // set attributes; r may lie between two results, during a transition
//   };
//
// A result with a `phase` jumps to its new state when the phase changes, instead of sliding there.
(() => {
  const SIMS = (window.SIMS = window.SIMS || {});
  const Sim = (window.Sim = { MS: 250, NARROW: 520 });

  Sim.tr = (lang) => (o) => (o === null || typeof o !== 'object' ? o : o[lang] ?? o.en);

  // Every parameter with a valid value: missing or unreadable input becomes the default, a number is clamped.
  // A number is not rounded to the step: a deck may use finer steps than the slider of a lesson.
  Sim.values = (sim, input = {}) => Object.fromEntries((sim.params ?? []).map((p) => {
    const v = input?.[p.id];
    if (p.type === 'choice') return [p.id, p.options.some((o) => o.value === v) ? v : p.default];
    const n = v === null || v === '' || typeof v === 'boolean' ? NaN : Number(v);
    return [p.id, Number.isNaN(n) ? p.default : Math.min(p.max, Math.max(p.min, n))];
  }));

  // The value of a range as text: 0.40 fm. By default with the decimals of the step and the unit.
  Sim.format = (p, v, tr = Sim.tr('en')) => (p.format ? p.format(v, tr)
    : Kit.num(v, (String(p.step).split('.')[1] ?? '').length) + (p.unit ? ` ${p.unit}` : ''));

  Sim.compute = (sim, input) => sim.compute(Sim.values(sim, input));

  // The result a fraction x of the way from a to b. Numbers move; names, and lists that change length, switch at once.
  const mix = (a, b, x) => {
    if (typeof b === 'number') return typeof a === 'number' ? a + (b - a) * x : b;
    if (Array.isArray(b)) return Array.isArray(a) && a.length === b.length ? b.map((v, i) => mix(a[i], v, x)) : b;
    if (b && typeof b === 'object') return a && typeof a === 'object' ? Object.fromEntries(Object.keys(b).map((k) => [k, mix(a[k], b[k], x)])) : b;
    return b;
  };
  Sim.between = (a, b, x) => (x >= 1 || a.phase !== b.phase ? b : mix(a, b, x));

  // Same rules as the stage of a scene, limited to the sim.
  const css = '.vl-sim{position:relative;width:100%;overflow:hidden}.vl-sim>svg{display:block;width:100%;height:auto}'
    + '.vl-sim>div{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}.vl-sim .hl{position:absolute;inset:0}'
    + '.vl-sim .eq{position:absolute;transform:translate(-50%,-50%);white-space:nowrap}'
    + ".vl-sim .t{font-family:var(--vl-font,'Inter Variable',Inter,sans-serif)}";

  // Draws sim `id` in `el`. options: lang, colors (token name -> hex), values (start values).
  // Returns { state, set, setColors, destroy }. state() and set(values) give { values, result, readout, description }.
  // set(values, { ms }) takes another time for the transition; 0 jumps, for a host that moves the values itself.
  Sim.mount = (el, id, { lang = 'en', colors, values } = {}) => {
    const sim = SIMS[id];
    if (!sim) throw new Error(`No simulation "${id}"`);
    if (!document.getElementById('vl-sim-css')) {
      const style = document.createElement('style');
      style.id = 'vl-sim-css';
      style.textContent = css;
      document.head.appendChild(style);
    }
    const tr = Sim.tr(lang);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const box = document.createElement('div');
    box.className = 'vl-sim';
    el.appendChild(box);

    let C = colors, now = Sim.values(sim, values), target = sim.compute({ ...now }), shown = target;
    let S, svg, html, narrow, raf = 0;

    const state = () => ({ values: { ...now }, result: target, readout: sim.readout?.(target, tr) ?? [], description: sim.describe?.(target, tr) ?? '' });
    const label = () => svg.setAttribute('aria-label', state().description);
    const fit = () => { html.style.transform = `scale(${(box.clientWidth || S.size[0]) / S.size[0]})`; };
    const isNarrow = () => Boolean(sim.narrow && box.clientWidth && box.clientWidth < Sim.NARROW);
    const build = () => {
      narrow = isNarrow();
      const size = narrow ? sim.narrow : sim.size;
      svg = V.el('svg', { viewBox: `0 0 ${size[0]} ${size[1]}`, role: 'img' });
      html = document.createElement('div');
      html.setAttribute('aria-hidden', 'true');
      html.style.cssText = `width:${size[0]}px;height:${size[1]}px`;
      box.replaceChildren(svg, html);
      S = V.makeScene(svg, html, C, { id, lang, live: true, size, narrow });
      sim.setup(S);
      sim.draw(S, shown);
      label();
      fit();
    };
    build();

    const observer = new ResizeObserver(() => (isNarrow() === narrow ? fit() : build()));
    observer.observe(box);

    return {
      state,
      set(next, { ms = Sim.MS } = {}) {
        cancelAnimationFrame(raf);
        now = Sim.values(sim, { ...now, ...next });
        target = sim.compute({ ...now });
        label();
        const from = shown, to = target;
        let start;
        const step = (time) => {
          start ??= time;
          const x = still.matches ? 1 : Math.min(1, (time - start) / ms);
          shown = Sim.between(from, to, V.smooth(x));
          sim.draw(S, shown);
          if (x < 1 && shown !== to) raf = requestAnimationFrame(step);
        };
        if (!ms || still.matches || from.phase !== to.phase) { shown = to; sim.draw(S, shown); } else raf = requestAnimationFrame(step);
        return state();
      },
      setColors(next) { C = next; build(); },
      destroy() { cancelAnimationFrame(raf); observer.disconnect(); box.remove(); },
    };
  };
})();
