---
description: "Use when creating, editing, debugging or reviewing a simulation ({{paths.sims}}): a drawing with controls that the reader changes. The SIMS format, colours, languages, the render-sims review loop and delivery. Also the short rules for the older Python sims."
applyTo: "**/{{paths.sims}}/**,**/{{work}}/sim/**"
---

# Sim lab

A sim is a scene with controls instead of a clock. The reader moves a slider or picks an option, `compute` works out the physics, and `draw` shows the result. It is one JavaScript file on the shared engine ([visual-core.instructions.md](visual-core.instructions.md)).

Also follow [visual-language.instructions.md](visual-language.instructions.md) and [visual-language.project.instructions.md](project/visual-language.project.instructions.md) (colours, domain conventions, typography, content checks, reference sims). The loop and commands are shared with the other labs: [labs.instructions.md](labs.instructions.md).

## Files

```
{{project}}{{paths.sims}}/[<topic>/]<id>.js        published sims, one per file, both languages (served to the browser)
{{project}}{{paths.simDrafts}}/<id>.js              sims you are still making (not served)
{{project}}{{paths.visualCore}}/sim.js       the runner the site serves (npx brisingo sync-assets; never edit)
{{project}}{{tool}}/sim/templates/sim.js     the sample: start from it
{{project}}{{tool}}/sim/sheets.mjs           the review tool (npx brisingo render-sims)
{{project}}{{work}}/sim/out/                 contact sheets and preview pages (gitignored)
```

## Workflow

1. **Brief:** the one thing the reader finds out by moving a control, the controls, the lesson. Name the model and its formula.
2. **Start** with `npx brisingo template use sim <id>`, which makes a draft in `{{paths.simDrafts}}/`. Replace the physics and the drawing, keep the shape. `render-sims <id>` finds a draft by its name; without a name it renders the published sims.
3. **Physics first.** Write `compute` and its checks (limits, known values, conservation) in the comment at the top before drawing.
4. **Sheets, look, fix** (review loop below) until clean. Then try the preview page by hand.
5. **Deliver.**

## The format

```js
(() => {
  SIMS['my-sim'] = {
    size: [720, 360],     // drawing size in px
    narrow: [360, 330],   // optional: a second layout for phones
    params: [
      { id: 'mass', type: 'range', min: 1, max: 10, step: 0.5, default: 2, unit: 'kg', label: { en: 'Mass', nl: 'Massa' } },
      { id: 'planet', type: 'choice', default: 'earth', label: { en: 'Planet', nl: 'Planeet' },
        options: [{ value: 'earth', label: { en: 'Earth', nl: 'Aarde' } }, { value: 'mars', label: { en: 'Mars', nl: 'Mars' } }] },
    ],
    compute({ mass, planet }) { ... },   // the physics; returns numbers, state names, and lists or objects of those
    readout(r, tr) { ... },              // [{ label, value, color }]: texts, and a token name for the colour
    describe(r, tr) { ... },             // one sentence that tells a screen reader what the drawing shows
    setup(S) { ... },                    // create the elements once
    draw(S, r) { ... },                  // set their attributes for result r
  };
})();
```

- **The id equals the file name**, in kebab-case. Everything else in the file stays inside the function around it. **(checked)**
- **`compute` is pure:** the same input gives the same result, and it does not change its input. No DOM, no `Math.random`, no `Date.now`. It returns no display texts and no colours, so its physics can be tested without a browser. **(checked)**
- Every number in a result is finite. Leave a key out when it has no value; do not return `null` or `NaN`. **(checked)**
- Input is already clamped to `min` and `max`, and an unknown option is already replaced by the default. A slider moves in steps, but a slide deck may pass a value between two steps.
- `default` lies on a step of the slider. **(checked)**
- A slider shows its value with the decimals of `step` and the `unit`. For anything else, such as a slider over powers of ten, give the param `format(v, tr)`, which returns the text.
- **Transitions:** after a change, numbers move to their new value in 250 ms and `draw` gets results in between. State names, and lists that change length, switch at once. Two states that must not slide into each other (a string that breaks, a phase that changes) return a different `phase`: the drawing then jumps. `readout` and `describe` always get the final result.
- `setup` runs again after a theme change or a switch between the normal and the narrow layout. Keep no state outside `S`.
- `S.size` holds the size in use and `S.narrow` says whether it is the narrow one. The narrow layout is used when the sim is less than 520 px wide.

### Drawing

- The helpers on `S` (`text`, `eq`, `box`, `arrow`, `add`) and colours from `S.C`, as in a scene.
- Plots: `Kit.axes(S, { left, top, right, bottom, x, y })` gives `A`; `Kit.curve(S, A, { color })` and `Kit.marker(S, A, { color, label })` draw on it and are moved with `.set(...)`. The sample uses all three.
- `Kit.arrow(S, { color })` is an arrow that `.set(x1, y1, x2, y2)` moves.
- Numbers on screen: `Kit.num(value, decimals)`, which writes a real minus sign.
- Text is at least 13 px. Below 720 px width the drawing shrinks with the page, so a sim with small text needs a `narrow` layout.
- No background: the page shows through.
- Dark mode uses `colorsDark` from the tokens, not the colour filter of the figures. Never write a hex value. **(checked)**

### Languages

Every label and text is `{ en: '...', nl: '...' }`, one entry per project language. `tr` picks the right one in `readout` and `describe`, `S.tr` in `setup` and `draw`. A missing label is an error. **(checked)**

## Review loop

From `{{project}}`:

```
npx brisingo render-sims                                        all published sims
npx brisingo render-sims <id> [--lang nl]                       one sim, optionally in one language
npx brisingo render-sims <id> --params '{"<param>": <value>}'   one extra case
npx brisingo render-sims <id> --open                            also open the preview page
npx brisingo check-figures                                      the rules marked (checked), without a browser
npx brisingo check-figures {{paths.simDrafts}}/<id>.js       the same for a draft
```

`{{work}}/sim/out/<id>[.nl].png` has one row per case: the defaults, each slider at both ends, each option of a choice. The columns are light, dark and narrow. Errors: a broken rule, a page error, `NaN` in the drawing, text under 13 px or outside the frame. Warnings: texts that overlap and colours that are not tokens.

Look at every row: the content checks hold at both ends of every slider (state each check), labels stay clear of the drawing, the translated sheet has no text left in the other language.

`{{work}}/sim/out/<id>.html` is the sim with its controls, both themes and every language. Move each control through its whole range: the sheets do not show the transitions.

## Tests

The sheets show a sim; a test keeps its physics right. Give a published sim one in the project's test folder. `loadSims` runs the files without a browser:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSims } from 'brisingo/sim/load.mjs';

const { SIMS, Sim } = loadSims(['{{paths.sims}}/my-sim.js']); // from {{project}}
const plain = (v) => JSON.parse(JSON.stringify(v)); // results come from the sim's own context

test('a mass twice as large falls just as fast', () => {
  const time = (mass) => plain(Sim.compute(SIMS['my-sim'], { mass })).time;
  assert.equal(time(2), time(4));
});
```

Test what the reader learns from it: limits, known values and conservation, the same checks as in the comment at the top of the file. Run with `node --test <file>`.

## Deliver

1. The file moved from `{{paths.simDrafts}}/` to `{{paths.sims}}/`, sheets clean, 0 errors.
2. The embed in the lesson of every language, with the site component that the project file names. A page draws a sim with `Sim.mount`, after `engine.js`, `kit.js` and `sim.js`; the page makes the controls from `SIMS[id].params`:

```js
const sim = Sim.mount(element, 'my-sim', { lang: 'en', colors: tokens.colors, values: {} });
const { values, readout, description } = sim.set({ mass: 4 });   // also sim.state(), without a change
sim.setColors(tokens.colorsDark);
sim.destroy();
```

3. Report: the files, the content checks and the sheet paths in `{{work}}/sim/out/`.
