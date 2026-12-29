// Mistakes in a figure that only show when it is drawn: text that is cut off, on other text or on a line.
// Runs in the page, on an SVG in the font of the project. The letters are measured, not the box around the words.

/* global document, getComputedStyle, DOMPoint */
export function overlaps(svg) {
  const out = [];
  const pen = document.createElement('canvas').getContext('2d');
  const opacity = (e, own) => {
    let o = own === undefined ? 1 : Number(own);
    for (let n = e; n && n !== svg.parentNode; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    return o;
  };
  const shown = (e) => !e.closest('defs, clipPath, mask, pattern, symbol') && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0;

  // The letters of a text as boxes, in its own coordinates.
  function letters(e) {
    const chars = [];
    let hidden = 0;
    const walk = document.createTreeWalker(e, 4);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const css = getComputedStyle(n.parentElement);
      const seen = css.fillOpacity * opacity(n.parentElement) >= 0.05;
      for (const c of n.data.replace(/\s+/g, ' ')) if (!(c === ' ' && (chars.at(-1)?.c ?? ' ') === ' ')) for (const unit of c.length > 1 ? [c, ''] : [c]) { chars.push({ c: unit, css, seen }); hidden += !seen; }
    }
    while (chars.at(-1)?.c === ' ') chars.pop();
    if (hidden >= chars.length) return [];
    if (chars.length !== e.getNumberOfChars()) {
      const b = e.getBBox();
      return [{ l: b.x, r: b.x + b.width, t: b.y + b.height * 0.2, b: b.y + b.height * 0.8 }];
    }
    return chars.flatMap(({ c, css, seen }, i) => {
      if (!c.trim() || !seen) return [];
      pen.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      const p = e.getStartPositionOfChar(i), m = pen.measureText(c);
      return [{ l: p.x - m.actualBoundingBoxLeft, r: p.x + m.actualBoundingBoxRight, t: p.y - m.actualBoundingBoxAscent, b: p.y + m.actualBoundingBoxDescent }];
    });
  }

  // Plain numbers from here on: a figure has thousands of points to test, too many for DOMPoint.
  const to = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  const bounds = (points) => points.reduce((r, [x, y]) => ({ l: Math.min(r.l, x), r: Math.max(r.r, x), t: Math.min(r.t, y), b: Math.max(r.b, y) }), { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity });
  const corners = (b) => [[b.l, b.t], [b.r, b.t], [b.l, b.b], [b.r, b.b]];
  const near = (a, b, more = 0) => a.l < b.r + more && b.l < a.r + more && a.t < b.b + more && b.t < a.b + more;

  const all = [...svg.querySelectorAll('*')];
  const texts = all.map((e, at) => ({ e, at })).filter(({ e }) => e.tagName === 'text' && e.textContent.trim() && shown(e)).map(({ e, at }) => {
    const boxes = letters(e), m = e.getScreenCTM();
    return { at, s: e.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), boxes, m, back: m.inverse(), scale: Math.hypot(m.a, m.b), area: bounds(boxes.flatMap(corners).map(([x, y]) => to(m, x, y))) };
  }).filter((t) => t.boxes.length);
  const hits = (t, x, y, more = 0) => {
    const [px, py] = to(t.back, x, y), extra = more / t.scale;
    return t.boxes.some((b) => px > b.l - extra && px < b.r + extra && py > b.t - extra && py < b.b + extra);
  };

  const v = svg.viewBox.baseVal;
  if (v?.width) {
    const page = svg.getScreenCTM(), frame = bounds([to(page, v.x, v.y), to(page, v.x + v.width, v.y + v.height)]);
    for (const { s, area } of texts) if (area.l < frame.l - 0.5 || area.r > frame.r + 0.5 || area.t < frame.t - 0.5 || area.b > frame.b + 0.5) out.push(`ERROR text "${s}" runs out of the figure`);
  }

  texts.forEach((a, i) => {
    for (const b of texts.slice(i + 1)) {
      if (!near(a.area, b.area)) continue;
      let n = 0;
      for (const box of a.boxes) for (let x = box.l + 0.5; x < box.r; x++) for (let y = box.t + 0.5; y < box.b; y++) if (hits(b, ...to(a.m, x, y))) n++;
      if (n > 2) out.push(`WARN  texts "${a.s}" and "${b.s}" overlap`);
    }
  });

  // The outline of a shape as points on the screen, about 1 px apart.
  function outline(e, m) {
    const n = (k) => e[k].baseVal.value;
    let ends;
    if (e.tagName === 'line') ends = [[n('x1'), n('y1')], [n('x2'), n('y2')]];
    else if (e.points) ends = [...e.points].map((p) => [p.x, p.y]);
    else if (e.tagName === 'rect') ends = [[n('x'), n('y')], [n('x') + n('width'), n('y')], [n('x') + n('width'), n('y') + n('height')], [n('x'), n('y') + n('height')]];
    else {
      const length = e.getTotalLength(), steps = Math.min(4000, Math.ceil(length * Math.hypot(m.a, m.b)));
      return Array.from({ length: steps + 1 }, (_, k) => { const p = e.getPointAtLength((length * k) / (steps || 1)); return to(m, p.x, p.y); });
    }
    if (e.tagName === 'polygon' || e.tagName === 'rect') ends.push(ends[0]);
    ends = ends.map(([x, y]) => to(m, x, y));
    return ends.slice(1).flatMap(([x, y], k) => {
      const [x0, y0] = ends[k], steps = Math.max(1, Math.round(Math.hypot(x - x0, y - y0)));
      return Array.from({ length: steps }, (_, j) => [x0 + ((x - x0) * j) / steps, y0 + ((y - y0) * j) / steps]);
    });
  }

  // Lines and edges on text. Faint ones, such as a grid, may pass behind a label.
  const shapes = all.map((e, at) => ({ e, at })).filter(({ e }) => typeof e.getTotalLength === 'function' && shown(e)).map(({ e, at }) => {
    const css = getComputedStyle(e), whole = opacity(e), m = e.getScreenCTM(), b = e.getBBox();
    const stroke = css.stroke === 'none' ? 0 : whole * css.strokeOpacity;
    return { e, at, m, stroke, fill: css.fill === 'none' || e.tagName === 'line' ? 0 : whole * css.fillOpacity, width: stroke < 0.3 ? 0 : (parseFloat(css.strokeWidth) * Math.hypot(m.a, m.b)) / 2, area: bounds(corners({ l: b.x, r: b.x + b.width, t: b.y, b: b.y + b.height }).map(([x, y]) => to(m, x, y))) };
  });
  const covers = (c, x, y) => c.e.isPointInFill(new DOMPoint(...to(c.m.inverse(), x, y)));
  for (const s of shapes) {
    if (s.stroke < 0.3 && s.fill < 0.5) continue;
    const close = texts.filter((t) => near(s.area, t.area, s.width));
    if (!close.length) continue;
    const points = outline(s.e, s.m);
    for (const t of close) {
      // A filled shape between the line and the text hides the line.
      const between = shapes.filter((c) => c.fill > 0.9 && c.at > s.at && c.at < t.at && near(c.area, t.area));
      const n = points.filter(([x, y]) => hits(t, x, y, s.width - 0.5) && !between.some((c) => covers(c, x, y))).length;
      if (n > 2) out.push(`WARN  text "${t.s}" is on a line (<${s.e.tagName}${s.e.id ? ` id="${s.e.id}"` : ''}>, ${n} px)`);
    }
  }
  return out;
}
