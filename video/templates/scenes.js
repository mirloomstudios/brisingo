// Scenes for "__TITLE__". Each scene: setup(S) builds the shapes once, update(S, t, c) positions them for local time t.
// c[i] is the time at which narration line i starts, so visuals follow the voice.
const { ramp, show } = V;
const { slide } = Kit;

SCENES.title = Kit.title({ title: '__TITLE__' });

SCENES.steps = {
  setup(S) {
    const { C } = S;
    S.boxes = ['Ask', 'Build', 'Explain'].map((label, i) => {
      const x = 340 + i * 300;
      const g = S.add('g', {});
      V.el('rect', { x: x - 100, y: 190, width: 200, height: 300, rx: V.shape().corner, fill: C.accent, 'fill-opacity': 0.12, stroke: C.accent, 'stroke-width': 3 * V.shape().line }, g);
      const tx = V.el('text', { x, y: 355, class: 't', 'font-size': 40, 'font-weight': 700, 'text-anchor': 'middle', fill: C.accent }, g);
      tx.textContent = label;
      return g;
    });
  },
  update(S, t, c) {
    S.boxes.forEach((g, i) => {
      const p = ramp(t, c[i], c[i] + 0.6);
      slide(g, p, 24);
      show(g, p);
    });
  },
};

// The summary reveals card 0 to 2 on narration lines 0 to 2 and the sign-off on line 3: it needs four lines.
SCENES.summary = Kit.summary({
  cards: [
    { title: 'Ask', foot: 'a clear question' },
    { title: 'Build', foot: 'one step at a time' },
    { title: 'Explain', foot: 'in your own words' },
  ],
  sub: '__TITLE__',
});
