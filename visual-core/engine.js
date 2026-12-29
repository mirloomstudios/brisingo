/* Brisingo visual core. Mozilla Public License 2.0: https://mozilla.org/MPL/2.0/ */
// Visual core, shared by the video lab (video/player.js), the slide lab (slide/deck.js) and the site's <Scene> component.
// Everything on screen is a pure function of time, so any frame can be drawn at any t: a video
// steps t and takes screenshots, a slide or a page runs a live clock.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const V = (window.V = {});

  V.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  V.lerp = (a, b, x) => a + (b - a) * x;
  V.lin = (t, a, b) => V.clamp((t - a) / (b - a));
  V.smooth = (x) => x * x * (3 - 2 * x);
  V.ramp = (t, a, b) => V.smooth(V.lin(t, a, b));

  // mulberry32: seeded, so every render of a scene is identical
  V.rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  V.mix = (a, b, x) => {
    const pa = rgb(a), pb = rgb(b);
    return '#' + pa.map((v, i) => Math.round(V.lerp(v, pb[i], V.clamp(x))).toString(16).padStart(2, '0')).join('');
  };

  V.set = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); return e; };
  V.el = (tag, a, parent) => {
    const e = document.createElementNS(NS, tag);
    V.set(e, a || {});
    if (parent) parent.appendChild(e);
    return e;
  };
  V.show = (e, a) => { e.style.opacity = a; };

  // The shape of the project's style (shape in the tokens): corner radius on a 1280 px frame, a factor for line
  // widths, and the title card. The tools and the site set window.STYLE; without it these are the values.
  V.shape = () => ({ corner: 14, line: 1, title: 'dots', soft: 0.6, ...window.STYLE });

  // Free flight between two walls: position of a particle after time t.
  V.bounce = (x0, v, t, lo, hi) => {
    const L = hi - lo, p = (((x0 - lo + v * t) % (2 * L)) + 2 * L) % (2 * L);
    return lo + (p > L ? 2 * L - p : p);
  };

  // Hard-disk gas, elastic collisions, equal masses. Stepped lazily up to the time asked for, and kept
  // for random access. With an open-ended T (slide lab: the clock runs until the presenter moves on)
  // only the last RING steps are kept. partition.until may be a function, read while stepping, so a
  // cue that is only known later (a clicker press) still takes effect.
  V.diskSim = ({ n, w, h, r, seed = 1, dt = 1 / 120, T, place, scale, partition }) => {
    const rand = V.rng(seed);
    const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
    const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n);
    const side = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let p, tries = 0, bad;
      do {
        p = place(i, rand);
        bad = false;
        for (let j = 0; j < i; j++) if (Math.hypot(p.x - x[j], p.y - y[j]) < 2 * r + 2) { bad = true; break; }
      } while (bad && ++tries < 1000);
      x[i] = p.x; y[i] = p.y; vx[i] = gauss() * p.sigma; vy[i] = gauss() * p.sigma;
      side[i] = partition && p.x > partition.x ? 1 : 0;
    }
    const steps = Math.ceil(T / dt) + 1;
    const ring = steps <= 600 / dt ? steps : 1200;
    const buf = new Float32Array(ring * n * 3);
    const until = () => (typeof partition.until === 'function' ? partition.until() : partition.until);
    const store = (s) => {
      const o0 = (s % ring) * n * 3;
      for (let i = 0; i < n; i++) {
        const o = o0 + i * 3;
        buf[o] = x[i]; buf[o + 1] = y[i]; buf[o + 2] = vx[i] * vx[i] + vy[i] * vy[i];
      }
    };
    store(0);
    let sc = scale ? scale(0) : 1, done = 0;
    const step = (s) => {
      const t = s * dt;
      if (scale) {
        const k = scale(t) / sc; sc = scale(t);
        for (let i = 0; i < n; i++) { vx[i] *= k; vy[i] *= k; }
      }
      for (let i = 0; i < n; i++) {
        x[i] += vx[i] * dt; y[i] += vy[i] * dt;
        if (x[i] < r) { x[i] = r; vx[i] = Math.abs(vx[i]); } else if (x[i] > w - r) { x[i] = w - r; vx[i] = -Math.abs(vx[i]); }
        if (y[i] < r) { y[i] = r; vy[i] = Math.abs(vy[i]); } else if (y[i] > h - r) { y[i] = h - r; vy[i] = -Math.abs(vy[i]); }
        if (partition && t < until()) {
          if (side[i] === 0 && x[i] > partition.x - r) { x[i] = partition.x - r; vx[i] = -Math.abs(vx[i]); }
          if (side[i] === 1 && x[i] < partition.x + r) { x[i] = partition.x + r; vx[i] = Math.abs(vx[i]); }
        }
      }
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy;
          if (d2 >= 4 * r * r || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          const vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
          if (vn <= 0) continue;
          vx[i] -= vn * nx; vy[i] -= vn * ny; vx[j] += vn * nx; vy[j] += vn * ny;
          const push = (2 * r - d) / 2;
          x[i] -= push * nx; y[i] -= push * ny; x[j] += push * nx; y[j] += push * ny;
        }
      }
      store(s);
    };
    return {
      n, steps, dt, buf,
      base: (t) => {
        const s = Math.min(steps - 1, Math.max(0, Math.round(t / dt)));
        while (done < s) step(++done);
        return (Math.max(s, done - ring + 1) % ring) * n * 3;
      },
    };
  };

  V.arrow = (parent, x1, y1, x2, y2, { color, w = 4 * V.shape().line, head = 5 } = {}) => {
    const g = V.el('g', {}, parent);
    const a = Math.atan2(y2 - y1, x2 - x1), hl = head * w, hw = head * w * 0.5;
    const bx = x2 - Math.cos(a) * hl * 0.8, by = y2 - Math.sin(a) * hl * 0.8;
    const line = V.el('line', { x1, y1, x2: bx, y2: by, stroke: color, 'stroke-width': w, 'stroke-linecap': 'butt' }, g);
    V.el('polygon', {
      points: `${x2},${y2} ${x2 - Math.cos(a) * hl + Math.sin(a) * hw},${y2 - Math.sin(a) * hl - Math.cos(a) * hw} ${x2 - Math.cos(a) * hl - Math.sin(a) * hw},${y2 - Math.sin(a) * hl + Math.cos(a) * hw}`,
      fill: color,
    }, g);
    g.line = line;
    return g;
  };

  V.makeScene = (root, hroot, C, info) => {
    const g = V.el('g', {}, root);
    const h = document.createElement('div');
    h.className = 'hl';
    hroot.appendChild(h);
    const S = { g, h, C, ...info };
    // Language for on-screen strings: S.tr({ en: 'Source', nl: 'Bron' }) or a plain string.
    S.lang = (info && info.lang) || 'en';
    S.tr = (o) => (typeof o === 'string' ? o : o[S.lang] ?? o.en);
    S.add = (tag, a) => V.el(tag, a, g);
    S.text = (x, y, str, o = {}) => {
      const e = V.el('text', {
        x, y, class: 't', 'font-size': o.size || 28, 'font-weight': o.weight || 500,
        'text-anchor': o.anchor || 'middle', fill: o.fill || C.ink, opacity: o.opacity ?? 1,
      }, g);
      e.textContent = str;
      if (o.ls) e.style.letterSpacing = o.ls + 'px';
      return e;
    };
    S.stack = (x, y, strs, o = {}, lh = 34) => strs.map((s, i) => S.text(x, y + i * lh, s, o));
    S.eq = (tex, x, y, size = 34, o = {}) => {
      const d = document.createElement('div');
      d.className = 'eq';
      d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.fontSize = size + 'px';
      if (o.color) d.style.color = o.color;
      katex.render(tex, d, { throwOnError: true });
      h.appendChild(d);
      return d;
    };
    S.box = (x, y, w, hgt, o = {}) => S.add('rect', {
      x, y, width: w, height: hgt, rx: o.rx ?? V.shape().corner,
      fill: o.fill || C.ink, 'fill-opacity': o.fillOpacity ?? 0.04,
      stroke: o.stroke || C.ink, 'stroke-opacity': o.strokeOpacity ?? 0.25, 'stroke-width': o.sw ?? 2 * V.shape().line,
    });
    S.atom = (r, color) => S.add('circle', { r, fill: color, 'fill-opacity': 0.18, stroke: color, 'stroke-width': 2 * V.shape().line });
    S.arrow = (...a) => V.arrow(g, ...a);
    return S;
  };
})();
