// __TITLE__
//
// Sample simulation: a damped oscillator. Replace the physics and the drawing, keep the shape.
//
// Model: x'' + 2 z w x' + w^2 x = 0, with w = 2 pi rad/s (period 1 s without damping) and damping ratio z.
// Checks:
//   z = 0: a pure cosine or sine with amplitude 1, which never settles.
//   z = 1: the fastest return without overshoot. (Within the 5 % band, z = 0.7 settles sooner.)
//   z = 2: no oscillation, and a slower return than at z = 1.
(() => {
  const W = 2 * Math.PI; // rad/s
  const T_MAX = 4; // s
  const N = 240; // steps on the time axis
  const BAND = 0.05; // settled: |x| stays below 5 % of the amplitude

  function position(t, z, x0, v0) {
    const decay = Math.exp(-z * W * t);
    const b = v0 + z * W * x0;
    if (Math.abs(z - 1) < 1e-9) return decay * (x0 + b * t);
    const s = W * Math.sqrt(Math.abs(1 - z * z));
    return z < 1 ? decay * (x0 * Math.cos(s * t) + (b / s) * Math.sin(s * t)) : decay * (x0 * Math.cosh(s * t) + (b / s) * Math.sinh(s * t));
  }

  const STATE = {
    free: { en: 'Undamped oscillation', nl: 'Ongedempte trilling' },
    under: { en: 'Oscillates and fades', nl: 'Trilt en dooft uit' },
    critical: { en: 'Critical damping', nl: 'Kritische demping' },
    over: { en: 'Creeps back', nl: 'Kruipt terug' },
  };

  SIMS['__NAME__'] = {
    size: [720, 360],
    narrow: [360, 330],
    params: [
      { id: 'damping', type: 'range', min: 0, max: 2, step: 0.05, default: 0.2, label: { en: 'Damping ratio', nl: 'Dempingsverhouding' } },
      {
        id: 'start', type: 'choice', default: 'release', label: { en: 'Start', nl: 'Begin' },
        options: [
          { value: 'release', label: { en: 'Pulled aside and released', nl: 'Uitgetrokken en losgelaten' } },
          { value: 'push', label: { en: 'Pushed from the middle', nl: 'Vanuit het midden geduwd' } },
        ],
      },
    ],

    compute({ damping, start }) {
      const [x0, v0] = start === 'push' ? [0, W] : [1, 0];
      const t = Array.from({ length: N + 1 }, (_, i) => (i * T_MAX) / N);
      const x = t.map((s) => position(s, damping, x0, v0));
      const period = damping < 1 ? 1 / Math.sqrt(1 - damping * damping) : 0;
      // Settled only when at least half a swing without leaving the band is in view: x may just be passing zero at the end.
      const after = t[x.findLastIndex((v) => Math.abs(v) >= BAND) + 1];
      return {
        state: damping === 0 ? 'free' : damping < 1 ? 'under' : damping === 1 ? 'critical' : 'over',
        damping,
        t,
        x,
        ...(after <= T_MAX - period / 2 ? { settled: after } : {}),
        ...(period ? { period } : {}),
      };
    },

    readout(r, tr) {
      const none = tr({ en: 'none', nl: 'geen' });
      return [
        { label: tr({ en: 'Motion', nl: 'Beweging' }), value: tr(STATE[r.state]), color: 'accent' },
        { label: tr({ en: 'Period', nl: 'Periode' }), value: r.period ? `${Kit.num(r.period, 2)} s` : none, color: 'cool' },
        { label: tr({ en: 'Settled after', nl: 'Tot rust na' }), value: r.settled === undefined ? tr({ en: `more than ${T_MAX} s`, nl: `meer dan ${T_MAX} s` }) : `${Kit.num(r.settled, 2)} s`, color: 'warm' },
      ];
    },

    describe(r, tr) {
      const z = Kit.num(r.damping, 2);
      return tr({ en: `Position against time for damping ratio ${z}. ${STATE[r.state].en}.`, nl: `Positie tegen de tijd bij dempingsverhouding ${z}. ${STATE[r.state].nl}.` });
    },

    setup(S) {
      const { C, tr } = S;
      const [w, h] = S.size;
      const A = Kit.axes(S, {
        left: 46, top: 40, right: w - 16, bottom: h - 56,
        x: { min: 0, max: T_MAX, step: 1, label: tr({ en: 'Time (s)', nl: 'Tijd (s)' }) },
        y: { min: -1, max: 1, step: 0.5, label: tr({ en: 'Position (without damping, amplitude 1)', nl: 'Positie (zonder demping: uitwijking 1)' }) },
      });
      S.add('rect', { x: A.left, y: A.py(BAND), width: A.right - A.left, height: A.py(-BAND) - A.py(BAND), fill: C.warm, 'fill-opacity': 0.12 });
      S.curve = Kit.curve(S, A, { color: C.accent });
      S.settled = Kit.marker(S, A, { color: C.warm, label: tr({ en: 'settled', nl: 'tot rust' }) });
    },

    draw(S, r) {
      S.curve.set(r.t, r.x);
      S.settled.set(r.settled);
    },
  };
})();
