/* Slide lab runtime for a deck.mjs, put into every deck by build.mjs.
   - A scene slide draws a visual-core scene live; each Next is the next narration cue.
   - A sim slide draws a sim with the deck's controls; each Next sets values or plays a slider to its end.
   - A step is an empty reveal.js fragment, so Next and Previous (PageDown and PageUp on a presenter
     remote) walk through the steps before they move to another slide.
   - F5 (the "start presentation" key on most remotes) toggles fullscreen instead of reloading. */
(function () {
  'use strict';
  const { colors } = window.DECK;
  const lang = document.documentElement.lang || 'en';
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const el = (tag, props, ...children) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
  };

  // A player draws the visual of one slide. enter(k): show it with k steps done; next(k): do step k;
  // back(k): undo step k; leave(). For the sheets: settle() ends all motion, half() shows step k halfway.
  const players = new Map();

  // ---------------------------------------------------------------- scenes
  // update(S, t, c) runs every frame, on a clock that starts when the slide comes up, exactly as in the videos,
  // except that c[k] is the moment of the k-th Next. A cue that was not given yet lies far in the future.
  const LATER = 1e6;

  function scenePlayer(host) {
    const id = host.dataset.scene, n = Number(host.dataset.steps), scene = window.SCENES[id];
    let S = null, t0 = 0, raf = 0, last = 0;
    const now = () => (performance.now() - t0) / 1000;

    function build(cues) {
      host.textContent = '';
      // A scene with its own size (one of the site) is scaled to fit and centred in the 1280 x 720 area.
      const [w, h] = scene.size || [1280, 720];
      let root = host;
      if (w !== 1280 || h !== 720) {
        const k = Math.min(1200 / w, 560 / h, 1.5);
        root = el('div');
        root.style.cssText = `position:absolute;left:50%;top:50%;width:${w}px;height:${h}px;transform:translate(-50%,-50%) scale(${k})`;
        host.append(root);
      }
      const svg = V.el('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h });
      root.append(svg);
      const c = [0.8]; // the first line of a video starts after 0.8 s
      for (let k = 1; k <= n; k++) c.push(cues[k] ?? LATER);
      S = V.makeScene(svg, root, colors, { id, title: '', index: 0, c, dur: LATER, lines: [], live: true, lang });
      scene.setup(S);
    }
    function frame(ts) {
      if (last && ts - last > 250) t0 += ts - last - 16; // the clock stands still while the tab is hidden
      last = ts;
      scene.update(S, now(), S.c);
      raf = requestAnimationFrame(frame);
    }
    return {
      // Steps already done, when coming back from the next slide, follow each other quickly.
      enter(k) {
        cancelAnimationFrame(raf);
        t0 = performance.now();
        last = 0;
        build(Array.from({ length: n + 1 }, (_, j) => (j >= 1 && j <= k ? 0.8 + 0.3 * j : undefined)));
        scene.update(S, 0, S.c);
        raf = requestAnimationFrame(frame);
      },
      leave() {
        cancelAnimationFrame(raf);
        host.textContent = '';
        S = null;
      },
      next(k) {
        if (S) for (let j = 1; j <= k; j++) if (S.c[j] >= LATER) S.c[j] = now();
      },
      // The scene is built again (a simulation in it restarts from t = 0), and the clock runs on.
      back(k) {
        if (!S) return;
        build(S.c.map((v, j) => (j >= 1 && j < k ? v : undefined)));
        scene.update(S, now(), S.c);
      },
      settle() { t0 -= 8000; },
      half() { return false; },
    };
  }

  // ---------------------------------------------------------------- sims
  const PLAY = 6; // seconds for a slider from its start to its end, unless the step says { seconds }
  const STAGE = [1152, 400], READOUT = 40; // px; a readout takes its row from the drawing

  function simPlayer(host) {
    const { id, values, steps } = JSON.parse(host.dataset.sim);
    const sim = window.SIMS[id], tr = Sim.tr(lang), params = sim.params ?? [];
    const param = (name) => params.find((p) => p.id === name);
    const start = Sim.values(sim, values);
    const after = (k) => steps.slice(0, k).reduce((v, s) => ({ ...v, ...(s.play ? { [s.play]: param(s.play).max } : s.set) }), start);
    let raf = 0, handle;

    const stage = el('div', { className: 'cop-stage' });
    const readout = el('div', { className: 'cop-readouts' });
    const controls = el('div', { className: 'cop-controls' });
    host.append(stage, readout, controls);

    // ---- controls
    const played = steps.find((s) => s.play);
    const button = played && el('button', { className: 'cop-play', textContent: '\u25B6', title: 'Play' });
    if (button) {
      button.setAttribute('aria-label', 'Play');
      button.onclick = () => { button.classList.contains('on') ? stop() : play(played); button.blur(); };
      controls.append(button);
    }
    const update = params.map((p) => {
      if (p.type === 'choice') {
        const box = el('div', { className: 'cop-choice', role: 'group', ariaLabel: tr(p.label) });
        const buttons = p.options.map((o) => el('button', { textContent: tr(o.label), onclick: (e) => { stop(); set({ [p.id]: o.value }); e.currentTarget.blur(); } }));
        box.append(...buttons);
        controls.append(box);
        return (v) => buttons.forEach((b, i) => {
          b.classList.toggle('on', p.options[i].value === v[p.id]);
          b.setAttribute('aria-pressed', p.options[i].value === v[p.id]);
        });
      }
      const input = el('input', { type: 'range', min: p.min, max: p.max, step: p.step });
      const out = el('span', { className: 'cop-readout' });
      input.style.width = `${params.length > 1 ? 300 : 520}px`;
      input.oninput = () => { stop(); set({ [p.id]: input.value }); };
      input.onchange = () => input.blur(); // a focused slider swallows the keys of the remote
      controls.append(el('label', { className: 'cop-slider' }, tr(p.label), input, out));
      return (v) => {
        input.value = v[p.id];
        out.textContent = Sim.format(p, v[p.id], tr);
        input.setAttribute('aria-valuetext', out.textContent);
      };
    });

    function show(state) {
      update.forEach((f) => f(state.values));
      readout.replaceChildren(...state.readout.map((r) => {
        const value = el('b', { textContent: r.value });
        if (r.color) value.style.color = colors[r.color];
        return el('span', {}, `${r.label} `, value);
      }));
    }
    const set = (next, options) => show(handle.set(next, options));

    // ---- playing
    function stop() {
      cancelAnimationFrame(raf);
      if (!button) return;
      button.classList.remove('on');
      button.textContent = '\u25B6';
    }
    // From where the slider stands, or from its start when it stands at the end. A slider with few steps, such as a
    // count, goes from step to step; any other moves evenly.
    function play({ play: name, seconds = PLAY }) {
      stop();
      const p = param(name), begin = start[name] < p.max ? start[name] : p.min;
      const now = handle.state().values[name], from = now < p.max ? now : begin;
      const speed = (p.max - begin) / (seconds * 1000), stepwise = p.step / speed >= 200;
      let t0, shown = from;
      if (now !== from) set({ [name]: from }, { ms: 0 });
      button.classList.add('on');
      button.textContent = '\u275A\u275A';
      const frame = (ts) => {
        t0 ??= ts;
        let v = Math.min(p.max, from + (ts - t0) * speed);
        if (stepwise && v < p.max) v = from + Math.floor((v - from) / p.step + 1e-9) * p.step;
        if (v !== shown) set({ [name]: (shown = v) }, stepwise ? {} : { ms: 0 });
        if (v < p.max) raf = requestAnimationFrame(frame);
        else stop();
      };
      raf = requestAnimationFrame(frame);
    }

    // The drawing fills the stage, as large as it fits, next to the readout when the sim has one.
    const has = sim.readout?.(sim.compute(start), tr).length > 0;
    const height = STAGE[1] - (has ? READOUT : 0);
    const [w, h] = sim.size, k = Math.min(STAGE[0] / w, height / h);
    const box = el('div');
    box.style.width = `${w * k}px`;
    stage.style.height = `${height}px`;
    if (!has) readout.remove();
    stage.append(box);
    handle = Sim.mount(box, id, { lang, colors, values: start });
    show(handle.state());

    return {
      enter(k) { stop(); set(after(k), { ms: 0 }); },
      leave: stop,
      next(k) {
        stop();
        const step = steps[k - 1];
        if (!step.play || still.matches) return set(after(k));
        set(after(k - 1), { ms: 0 });
        play(step);
      },
      back(k) { stop(); set(after(k - 1)); },
      settle() {},
      half(k) {
        const step = steps[k - 1];
        if (!step?.play) return false;
        const from = after(k - 1);
        set({ ...from, [step.play]: (from[step.play] + param(step.play).max) / 2 }, { ms: 0 });
        return true;
      },
    };
  }

  // ---------------------------------------------------------------- start
  document.querySelectorAll('.cop-scene').forEach((e) => players.set(e.closest('section'), scenePlayer(e)));
  document.querySelectorAll('.cop-sim').forEach((e) => players.set(e.closest('section'), simPlayer(e)));
  document.querySelectorAll('.cop-nav').forEach((b) =>
    b.addEventListener('click', () => {
      b.dataset.nav === 'next' ? Reveal.next() : Reveal.prev();
      b.blur();
    }));

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'F5') return;
    e.preventDefault();
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  }, true);

  const done = (slide) => slide.querySelectorAll('.cop-step.visible').length;
  // A list of captions (one per step) shows the one for the steps done so far.
  function captions(slide) {
    const all = [...slide.querySelectorAll('.cop-caption[data-step]')];
    all.forEach((p) => p.classList.toggle('on', Number(p.dataset.step) === Math.min(done(slide), all.length - 1)));
  }
  function arrive(slide) {
    if (!slide) return;
    players.get(slide)?.enter(done(slide));
    captions(slide);
  }
  const step = (what) => (e) => {
    const slide = Reveal.getCurrentSlide();
    e.fragments.forEach((f) => players.get(f.closest('section'))?.[what](Number(f.dataset.step)));
    captions(slide);
  };
  Reveal.on('fragmentshown', step('next'));
  Reveal.on('fragmenthidden', step('back'));
  Reveal.on('slidechanged', (e) => { players.get(e.previousSlide)?.leave(); arrive(e.currentSlide); });
  Reveal.on('ready', (e) => arrive(e.currentSlide));

  // For sheets.mjs.
  const current = () => [players.get(Reveal.getCurrentSlide()), done(Reveal.getCurrentSlide())];
  window.DECK.settle = () => current()[0]?.settle();
  window.DECK.half = () => { const [p, k] = current(); return Boolean(p?.half(k)); };
  window.DECK.whole = () => { const [p, k] = current(); p?.enter(k); };

  Reveal.initialize({
    width: 1280,
    height: 720,
    margin: 0,
    minScale: 0.2,
    maxScale: 2,
    center: false,
    hash: true,
    transition: 'fade',
    controls: false, // the footer has the arrows and the progress track
    progress: false,
    slideNumber: false,
    plugins: [RevealNotes],
  });
})();
