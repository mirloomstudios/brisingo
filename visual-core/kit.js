/* Brisingo visual core. Mozilla Public License 2.0: https://mozilla.org/MPL/2.0/ */
// Visual core kit: motion helpers and ready-made scene templates, so every video, deck and site scene has the same look.
// A new video only writes narration.json plus the scenes that are unique to it; title and summary come from here.
// Load after engine.js and before any scenes file.
(function () {
  const { ramp, mix, rng, show, bounce } = V;
  const TAU = Math.PI * 2;

  // Deterministic thermal jiggle: two sines per axis with unrelated frequencies and phases.
  function wob(seed) {
    const r = rng(seed);
    return [r() * TAU, r() * TAU, 0.8 + r() * 1.6, 2.2 + r() * 2.0, r() * TAU, r() * TAU, 0.8 + r() * 1.6, 2.2 + r() * 2.0];
  }
  function jig(w, t) {
    return [
      0.62 * Math.sin(TAU * w[2] * t + w[0]) + 0.38 * Math.sin(TAU * w[3] * t + w[1]),
      0.62 * Math.sin(TAU * w[6] * t + w[4]) + 0.38 * Math.sin(TAU * w[7] * t + w[5]),
    ];
  }
  const move = (e, x, y) => { e.setAttribute('cx', x); e.setAttribute('cy', y); };
  const slide = (e, p, dy = 18) => { show(e, p); e.setAttribute('transform', `translate(0 ${(1 - p) * dy})`); };
  const heatColor = (C, h) => mix(C.cool, C.warm, h);
  const paint = (e, color, fo = 0.18) => { e.setAttribute('fill', color); e.setAttribute('stroke', color); e.setAttribute('fill-opacity', fo); };

  // Content must end above this y so two-line captions never cover it.
  const SAFE_BOTTOM = 610;

  window.SCENES = window.SCENES || {};
  window.Kit = { TAU, SAFE_BOTTOM, wob, jig, move, slide, heatColor, paint };

  // ---------- plots, for sims and scenes
  // A number for on-screen text: fixed decimals and a real minus sign.
  Kit.num = (v, decimals = 0) => {
    const s = Math.abs(v).toFixed(decimals);
    return (v < 0 && Number(s) !== 0 ? '\u2212' : '') + s;
  };

  // Axes in the rectangle left, top, right, bottom (px of the drawing).
  // x and y: { min, max, step, label, format }. format(v) writes a tick; by default with the decimals of the step.
  // Returns px(v) and py(v), from a value to a position; Kit.curve and Kit.marker take the result.
  Kit.axes = (S, { left, top, right, bottom, x, y, size = 14 }) => {
    const { C } = S;
    const px = (v) => left + ((v - x.min) / (x.max - x.min)) * (right - left);
    const py = (v) => bottom - ((v - y.min) / (y.max - y.min)) * (bottom - top);
    const line = (x1, y1, x2, y2, o) => S.add('line', { x1, y1, x2, y2, stroke: C.ink, 'stroke-opacity': 0.5, 'stroke-width': 1.5 * V.shape().line, ...o });
    const ticks = ({ min, max, step, format }) => {
      const decimals = (String(step).split('.')[1] ?? '').length;
      return Array.from({ length: Math.floor((max - min) / step + 1e-9) + 1 }, (_, i) => min + i * step)
        .map((v) => [v, format ? format(v) : Kit.num(v, decimals)]);
    };
    line(left, top, left, bottom);
    line(left, bottom, right, bottom);
    if (y.min < 0 && y.max > 0) line(left, py(0), right, py(0), { 'stroke-opacity': 0.25, 'stroke-width': 1, 'stroke-dasharray': '4 4' });
    for (const [v, s] of ticks(x)) {
      line(px(v), bottom, px(v), bottom + 5);
      S.text(px(v), bottom + 8 + size, s, { size, opacity: V.shape().soft });
    }
    for (const [v, s] of ticks(y)) {
      line(left - 5, py(v), left, py(v));
      S.text(left - 9, py(v) + size * 0.35, s, { size, anchor: 'end', opacity: V.shape().soft });
    }
    if (x.label) S.text((left + right) / 2, bottom + 16 + 2 * size, x.label, { size });
    if (y.label) S.text(left, top - size, y.label, { size, anchor: 'start' });
    return { px, py, left, top, right, bottom };
  };

  // A curve on axes A. area: true fills down to zero, or to the bottom of the axes. curve.set(xs, ys) draws it.
  Kit.curve = (S, A, { color, width = 2 * V.shape().line, dash, area = false }) => {
    const fill = area && S.add('polygon', { fill: color, 'fill-opacity': 0.12 });
    const line = S.add('polyline', { fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linejoin': 'round', ...(dash ? { 'stroke-dasharray': dash } : {}) });
    const base = Math.min(A.bottom, A.py(0));
    return {
      set(xs, ys) {
        const points = xs.map((v, i) => `${A.px(v).toFixed(2)},${A.py(ys[i]).toFixed(2)}`).join(' ');
        line.setAttribute('points', points);
        if (fill) fill.setAttribute('points', `${A.px(xs[0])},${base} ${points} ${A.px(xs[xs.length - 1])},${base}`);
      },
    };
  };

  // An arrow that moves: arrow.set(x1, y1, x2, y2) points it at x2, y2. An arrow without length is hidden.
  Kit.arrow = (S, { color, width = 3 * V.shape().line, head = 12 }) => {
    const g = S.add('g', {});
    const line = V.el('line', { stroke: color, 'stroke-width': width }, g);
    const tip = V.el('polygon', { fill: color }, g);
    return {
      g,
      set(x1, y1, x2, y2) {
        const length = Math.hypot(x2 - x1, y2 - y1);
        show(g, length < 1e-6 ? 0 : 1);
        if (length < 1e-6) return;
        const ux = (x2 - x1) / length, uy = (y2 - y1) / length, h = Math.min(head, length);
        const bx = x2 - ux * h, by = y2 - uy * h;
        V.set(line, { x1, y1, x2: bx, y2: by });
        tip.setAttribute('points', `${x2},${y2} ${bx - uy * h / 2},${by + ux * h / 2} ${bx + uy * h / 2},${by - ux * h / 2}`);
      },
    };
  };

  // A dashed vertical line at a value of x, with a label at the top; row 1, 2, .. puts the label lower.
  // marker.set(x) moves it, marker.set(null) hides it.
  Kit.marker = (S, A, { color, label, size = 14, row = 0 }) => {
    const g = S.add('g', {});
    const line = V.el('line', { y1: A.top, y2: A.bottom, stroke: color, 'stroke-width': 1.5 * V.shape().line, 'stroke-dasharray': '4 4' }, g);
    const text = V.el('text', { class: 't', y: A.top + size + row * (size + 4), 'font-size': size, 'font-weight': 600, fill: color }, g);
    text.textContent = label;
    return {
      set(v) {
        show(g, v === null || v === undefined ? 0 : 1);
        if (v === null || v === undefined) return;
        const x = A.px(v), end = x > A.left + (A.right - A.left) * 0.7;
        line.setAttribute('x1', x); line.setAttribute('x2', x);
        text.setAttribute('x', x + (end ? -6 : 6));
        text.setAttribute('text-anchor', end ? 'end' : 'start');
      },
    };
  };

  // Title: brand, title and subtitle, on the card of the project's style (shape.title in the tokens):
  // 'dots' is a row of jiggling dots, 'rule' puts the text at the left over a line, 'frame' puts a frame around it.
  // brand and subtitle default to `brand` and `tagline` in labs.config.json (window.BRAND, window.TAGLINE).
  // Narration needs no timing hooks (everything animates on a fixed schedule).
  // flat: false always draws dots, as a cold-to-hot row (blue to orange, labelled cold and hot) for topics about temperature or any low-to-high scale.
  const CARDS = {
    rule: {
      setup(S, title, subtitle, brand) {
        const { C } = S, left = { anchor: 'start' };
        S.brand = S.text(140, 236, brand, { size: 30, weight: 700, fill: C.accent, ls: 1, ...left });
        S.t1 = S.text(136, 344, title, { size: 76, weight: 700, ...left });
        S.rule = S.add('rect', { x: 140, y: 386, width: 0, height: 8, rx: Math.min(4, V.shape().corner), fill: C.accent });
        S.t2 = S.text(140, 456, subtitle, { size: 30, opacity: V.shape().soft, ...left });
      },
      update(S, p) { S.rule.setAttribute('width', 240 * p); },
    },
    frame: {
      setup(S, title, subtitle, brand) {
        const { C } = S, { corner, line } = V.shape();
        // The frame ends above the captions.
        S.frame = [[48, C.accent, 3, 1], [62, C.ink, 1, 0.35]].map(([m, stroke, w, o]) => S.add('rect', {
          x: m, y: m, width: 1280 - 2 * m, height: SAFE_BOTTOM + 48 - 2 * m, rx: corner, fill: 'none', stroke, 'stroke-width': w * line, 'stroke-opacity': o,
        }));
        S.brand = S.text(640, 196, brand, { size: 30, weight: 600, fill: C.accent, ls: 1 });
        S.t1 = S.text(640, 326, title, { size: 80, weight: 600 });
        S.t2 = S.text(640, 394, subtitle, { size: 32, opacity: V.shape().soft });
        S.rules = [-1, 1].map((d) => ({ d, e: S.add('line', { x1: 640, x2: 640, y1: 470, y2: 470, stroke: C.accent, 'stroke-width': 2 * line }) }));
      },
      update(S, p) {
        S.frame.forEach((e) => show(e, p));
        S.rules.forEach(({ d, e }) => { e.setAttribute('x2', 640 + d * 110 * p); show(e, p); });
      },
    },
  };
  Kit.title = ({ title, subtitle, brand, cold = 'cold', hot = 'hot', flat = true }) => ({
    setup(S) {
      const { C } = S;
      S.card = flat ? CARDS[V.shape().title] : undefined;
      if (S.card) { S.card.setup(S, title, subtitle ?? window.TAGLINE ?? '', brand ?? window.BRAND ?? ''); return; }
      S.brand = S.text(640, 196, brand ?? window.BRAND ?? '', { size: 30, weight: 700, fill: C.accent, ls: 4 });
      S.t1 = S.text(640, 300, title, { size: 76, weight: 700 });
      S.t2 = S.text(640, 362, subtitle ?? window.TAGLINE ?? '', { size: 30, weight: 500, opacity: V.shape().soft });
      const N = 30;
      S.dots = Array.from({ length: N }, (_, i) => {
        const heat = i / (N - 1);
        return { e: S.atom(8, flat ? C.accent : heatColor(C, heat)), x: 250 + (i * 780) / (N - 1), heat: flat ? 0.5 : heat, w: wob(40 + i) };
      });
      S.cold = S.text(250, 566, flat ? '' : cold, { size: 26, opacity: V.shape().soft });
      S.hot = S.text(1030, 566, flat ? '' : hot, { size: 26, opacity: V.shape().soft });
      S.line = S.add('line', { x1: 320, y1: 562, x2: 960, y2: 562, stroke: C.ink, 'stroke-opacity': flat ? 0 : 0.25, 'stroke-width': 2, 'stroke-dasharray': '4 6' });
    },
    update(S, t) {
      slide(S.brand, ramp(t, 0.1, 0.8));
      slide(S.t1, ramp(t, 0.25, 1.0), 22);
      slide(S.t2, ramp(t, 0.6, 1.3));
      if (S.card) { S.card.update(S, ramp(t, 0.4, 1.5)); return; }
      const pd = ramp(t, 0.9, 1.6);
      S.dots.forEach((d) => {
        const [jx, jy] = jig(d.w, t);
        move(d.e, d.x + jx * (3 + 8 * d.heat), 470 + jy * (3 + 26 * d.heat));
        show(d.e, pd);
      });
      show(S.cold, pd); show(S.hot, pd); show(S.line, pd);
    },
  });

  // Summary: three cards and a brand sign-off. Narration lines: c[0..2] reveal cards 0..2, c[3] reveals the sign-off.
  // card = { title, foot, tex: [{ tex, size, y, color }], atoms: true (bouncing atoms in the card), draw }
  // foot is one line or a list of two. draw(S, g) draws an icon in g around (0, 0), about 110 x 100 px.
  Kit.summary = ({ cards, sub, brand }) => ({
    setup(S) {
      const { C } = S;
      const { corner, line } = V.shape();
      const W = 340, xs = [70, 470, 870];
      // Faint dashed outlines keep the frame balanced while the cards are still to come.
      S.slots = xs.map((x) => S.add('rect', { x, y: 180, width: W, height: 280, rx: corner, fill: 'none', stroke: C.ink, 'stroke-opacity': 0.25, 'stroke-width': 2 * line, 'stroke-dasharray': '4 4' }));
      S.cards = cards.map((card, k) => {
        const x = xs[k], g = S.add('g', {});
        V.el('rect', { x, y: 180, width: W, height: 280, rx: corner, fill: C.ink, 'fill-opacity': 0.04, stroke: C.ink, 'stroke-opacity': 0.25, 'stroke-width': 2 * line }, g);
        const ttl = V.el('text', { x: x + W / 2, y: 226, class: 't', 'font-size': 32, 'font-weight': 700, 'text-anchor': 'middle', fill: C.ink }, g);
        ttl.textContent = card.title;
        const foot = [card.foot ?? []].flat(), size = foot.length > 1 ? 24 : 26;
        foot.forEach((s, i) => {
          const ft = V.el('text', { x: x + W / 2, y: 436 - (foot.length - 1 - i) * 32, class: 't', 'font-size': size, 'text-anchor': 'middle', fill: C.ink, opacity: V.shape().soft }, g);
          ft.textContent = s;
        });
        card.draw?.(S, V.el('g', { transform: `translate(${x + W / 2} ${foot.length > 1 ? 310 : 322})` }, g));
        return g;
      });
      const r = rng(77);
      const ak = cards.findIndex((c) => c.atoms);
      S.atoms = ak < 0 ? [] : Array.from({ length: 16 }, () => ({
        e: V.el('circle', { r: 9, fill: C.accent, 'fill-opacity': 0.18, stroke: C.accent, 'stroke-width': 2 }, S.cards[ak]),
        x: r() * 300, y: r() * 130, vx: (r() - 0.5) * 260, vy: (r() - 0.5) * 260, ox: xs[ak] + 20,
      }));
      S.texs = cards.flatMap((card, k) => (card.tex || []).map((q) => ({ k, el: S.eq(q.tex, xs[k] + W / 2, q.y ?? 330, q.size ?? 36, q.color ? { color: C[q.color] || q.color } : undefined) })));
      S.brand = S.text(640, 556, brand ?? window.BRAND ?? '', { size: 60, weight: 700, fill: C.accent, ls: 3 });
      S.brandSub = S.text(640, 604, sub, { size: 28, opacity: V.shape().soft });
    },
    update(S, t, c) {
      const p = [0, 1, 2].map((k) => ramp(t, c[k], c[k] + 0.6));
      S.cards.forEach((g, k) => slide(g, p[k], 20));
      S.slots.forEach((e, k) => e.setAttribute('opacity', 1 - p[k]));
      S.atoms.forEach((a) => move(a.e, a.ox + 0 + bounce(a.x, a.vx, t, 0, 300), 252 + bounce(a.y, a.vy, t, 0, 130)));
      S.texs.forEach((q) => show(q.el, p[q.k]));
      const pb = ramp(t, c[3], c[3] + 0.7);
      slide(S.brand, pb); slide(S.brandSub, pb);
    },
  });
})();
