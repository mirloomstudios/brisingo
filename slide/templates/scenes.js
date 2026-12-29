// Scenes of the deck "__TITLE__", drawn on the 1280 x 720 frame of a video: keep them between y 150 and 610.
const { ramp } = V;
const { slide } = Kit;

SCENES.title = Kit.title({ title: '__TITLE__', subtitle: '' });

// A box per step: c[k] is the moment of the k-th Next.
SCENES.steps = {
  setup(S) {
    const { C } = S;
    S.boxes = ['Ask', 'Build', 'Explain'].map((label, i) => {
      const x = 144 + i * 380, g = S.add('g', {});
      V.el('rect', { x, y: 240, width: 232, height: 220, rx: V.shape().corner, fill: C.accent, 'fill-opacity': 0.06, stroke: C.accent, 'stroke-width': 2 * V.shape().line }, g);
      V.el('text', { x: x + 116, y: 364, class: 't', 'font-size': 40, 'font-weight': 700, 'text-anchor': 'middle', fill: C.accent }, g).textContent = label;
      if (i) V.arrow(g, x - 134, 350, x - 14, 350, { color: C.accent });
      return g;
    });
  },
  update(S, t, c) {
    S.boxes.forEach((g, k) => slide(g, ramp(t, c[k], c[k] + 0.6)));
  },
};

const number = (n) => (S, g) => { V.el('text', { y: 20, class: 't', 'font-size': 56, 'font-weight': 700, 'text-anchor': 'middle', fill: S.C.accent }, g).textContent = n; };
SCENES.summary = Kit.summary({
  cards: [
    { title: 'Ask', foot: 'A clear question', draw: number(1) },
    { title: 'Build', foot: 'One step at a time', draw: number(2) },
    { title: 'Explain', foot: 'In your own words', draw: number(3) },
  ],
  sub: '__TITLE__',
});
