// Video-only player for the video lab: the title bar, caption and progress bar around the scenes, and
// renderAt(T) which build.mjs calls once per frame. The shared engine is the visual core (engine.js, kit.js).
(() => {
  const { V } = window;
  let scenes = [], tl = null, ui = {};

  // captions: draw the narration text in the frame (drafts and review stills). The final video leaves them out
  // and carries them as a subtitle track instead, so viewers can switch them on and off.
  window.init = async (timeline, brand, tagline = '', { captions = true } = {}) => {
    tl = timeline;
    ui.captions = captions;
    window.BRAND = brand; window.TAGLINE = tagline;
    const tokens = await (await fetch('/tokens.json')).json();
    const C = tokens.colors;
    window.STYLE = tokens.shape ? { ...tokens.shape, soft: tokens.opacity?.secondaryText ?? 0.6 } : {};
    const own = (tokens.font?.family ?? '').split(',').slice(1).join(',').trim();
    const css = { page: tokens.page?.lightBackground ?? '#fafaf7', ink: C.ink, font: `'Inter Variable', ${own && own !== 'sans-serif' ? own : "'Segoe UI', 'Segoe UI Symbol', sans-serif"}` };
    for (const [k, v] of Object.entries(css)) document.documentElement.style.setProperty(`--${k}`, v);
    const svg = document.getElementById('svg'), html = document.getElementById('html');

    ui.bg = V.el('rect', { x: 0, y: 0, width: 1280, height: 720, fill: tokens.page?.lightBackground ?? '#fafaf7' }, svg);
    const layer = V.el('g', {}, svg);
    ui.head = V.el('g', {}, svg);
    ui.brand = V.el('text', { x: 64, y: 50, class: 't', 'font-size': 26, 'font-weight': 700, fill: C.accent }, ui.head);
    ui.brand.textContent = brand;
    ui.brand.style.letterSpacing = '1px';
    ui.title = V.el('text', { x: 64, y: 114, class: 't', 'font-size': 44, 'font-weight': 700, fill: C.ink }, ui.head);
    ui.barBg = V.el('rect', { x: 0, y: 714, width: 1280, height: 6, fill: C.ink, 'fill-opacity': 0.08 }, svg);
    ui.bar = V.el('rect', { x: 0, y: 714, width: 0, height: 6, fill: C.accent }, svg);
    ui.cap = document.getElementById('cap');

    await document.fonts.load("700 44px 'Inter Variable'", 'Aa0°−×');
    await document.fonts.load("500 27px 'Inter Variable'", 'Aa0°−×');

    // The player reads the timeline, not S: a scene may keep things of its own on S under any name (S.lines, S.start).
    scenes = tl.scenes.map((sc, i) => {
      const S = V.makeScene(layer, html, C, { ...sc, index: i, c: sc.lines.map((l) => l.start) });
      const impl = window.SCENES[sc.id], { g, h } = S;
      if (!impl) throw new Error('No scene implementation for ' + sc.id);
      impl.setup(S);
      return { sc, S, impl, g, h, c: S.c };
    });
    await document.fonts.ready;
    // Text below the minimum frame size (font.frameSize.secondary in the tokens) is hard to read on a phone.
    const min = tokens.font?.frameSize?.secondary;
    window.smallText = !min ? [] : scenes.flatMap(({ sc, g }) => [...g.querySelectorAll('text')]
      .filter((e) => e.textContent.trim() && Number(e.getAttribute('font-size')) < min)
      .map((e) => `${sc.id}: "${e.textContent.trim()}" ${e.getAttribute('font-size')} px (minimum ${min})`));
    return scenes.length;
  };

  window.renderAt = (T) => {
    let cur = scenes.findIndex(({ sc }) => T >= sc.start && T < sc.start + sc.dur);
    if (cur < 0) cur = T < 0 ? 0 : scenes.length - 1;
    scenes.forEach((s, i) => {
      const on = i === cur;
      s.g.style.display = on ? '' : 'none';
      s.h.style.display = on ? '' : 'none';
    });
    const { sc, S, impl, g, h, c } = scenes[cur], t = T - sc.start;
    const fadeIn = cur === 0 ? 1 : V.ramp(t, 0, 0.35);
    const fadeOut = cur === scenes.length - 1 ? 1 : V.ramp(sc.dur - t, 0, 0.35);
    const a = Math.min(fadeIn, fadeOut);
    g.style.opacity = a; h.style.opacity = a;
    ui.title.textContent = sc.title;
    ui.head.style.opacity = sc.id === 'title' ? 0 : a;
    impl.update(S, t, c);

    const line = sc.lines.find((l) => t >= l.start - 0.05 && t < l.start + l.dur + 0.35);
    if (line && ui.captions) {
      ui.cap.innerHTML = (line.show || line.say).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/k_B/g, 'k<sub>B</sub>');
      ui.cap.style.opacity = Math.min(1, V.lin(t - line.start, -0.05, 0.2), V.lin(line.start + line.dur + 0.35 - t, 0, 0.2));
    } else ui.cap.style.opacity = 0;
    ui.bar.setAttribute('width', (T / tl.total) * 1280);
  };
})();
