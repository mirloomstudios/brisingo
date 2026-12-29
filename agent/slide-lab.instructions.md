---
description: "Use when creating or editing an interactive slide deck in {{project}}{{paths.decks}} (deck.mjs, scenes.js, sims/). Files, workflow, the deck format, scene slides shared with the video lab, sim slides with steps, layout budget, review loop, presenting and delivery."
applyTo: "**/{{paths.decks}}/**"
---

# Slide lab

A deck is one self-contained HTML file (reveal.js, in the project look) for teaching in front of a room. You double-click to open it, a presenter clicker steps through every slide and every interactive state, and it works with no internet. Decks are not embedded in the site and are not committed unless the user asks.

Also follow [visual-language.instructions.md](visual-language.instructions.md) and [visual-language.project.instructions.md](project/visual-language.project.instructions.md) for colour meanings, domain conventions, typography and reference visuals. The loop and commands are shared with the other labs: [labs.instructions.md](labs.instructions.md).

Slides, videos and the site share one drawing code: what a slide shows is a **scene** (it moves on a clock, see [visual-core.instructions.md](visual-core.instructions.md)), a **sim** (it has controls, see [sim-lab.instructions.md](sim-lab.instructions.md)) or a site **figure**. So a deck looks and moves exactly like the video and the lesson of the same text.

## Files

```
{{project}}{{paths.decks}}/<deck>/
  deck.mjs       the texts and the order: export default { title, course, files, slides }
  scenes.js      scenes of this deck, if no video or page has them
  sims/<id>.js   simulations of this deck, one per file
{{project}}{{work}}/slide/out/<deck>/<deck>.html   the deliverable (gitignored)
{{project}}{{tool}}/slide/   the tool: build.mjs, present.js (runs in the deck), sheets.mjs, theme.css
```

The reference deck and reference scenes are listed in the project file.

## Workflow (do not read the tool, {{paths.visualCore}} or a whole scenes.js)

1. Read the source chapter or snippet once. Plan about one slide per section, 8 to 15 slides. Keep the source's facts and claims; slides shorten, they do not add facts. Start the deck with `npx brisingo template use deck <deck>` (the project's own deck template if it has one: see "Customise templates" in [labs.instructions.md](labs.instructions.md)).
2. Look for a video of the same source: grep `"source"` in `{{paths.videos}}/*/narration.json`.
   - **There is one:** reuse its scenes. Read its `narration.json` (scene ids, titles and lines) and grep `^SCENES` in its `scenes.js` for the ids. Do not redraw them. Make one scene slide per scene; the narration lines become the captions and notes (shorten if needed).
   - **There is none:** write `scenes.js` with the visual-core kit, exactly as for a video.
3. Use a sim where the audience should see what happens when something changes. Reuse one of the site ({{paths.sims}}) unchanged, or write one for the deck.
4. Build and review with `--sheets` (below). Fix and rebuild until the sheets are clean.

## The deck

```js
export default {
  title: 'Atoms',                     // browser tab
  course: 'My Course · 2 Atoms',      // footer
  lang: 'en',                         // optional: the language of the texts in scenes and sims
  files: ['{{paths.videos}}/atoms/scenes.js', '{{paths.sims}}/spring.js'],
  slides: [
    { scene: 'title', caption: 'What is an atom?', notes: '...' },
    { title: 'Atoms never sit still', scene: 'states', caption: ['Every atom moves.', 'In a solid it shakes in place.'], notes: '...' },
    { title: 'Pull it apart', sim: 'spring', values: { pull: 0.2 }, steps: [{ play: 'pull', seconds: 7 }], caption: '...', notes: 'Next plays the pull.' },
    { title: 'The parts', figure: 'atom.svg', alt: 'An atom with ...', caption: '...' },
  ],
};
```

- `files`: scene and sim files, from `{{project}}`. `scenes.js` and `sims/*.js` in the deck folder come by themselves, after these. A site scene with its own size is scaled and centred.
- `title` is optional: a slide without one has no header and no footer (the title slide).
- One of `scene`, `sim` (an id) or `figure` (a file in `{{paths.figures}}`, with `alt`).
- `caption`: the sentence on screen, or a list with one per step: the first shows on arrival, each Next shows the next.
- `notes`: for the presenter's speaker view (S). An empty line starts a new paragraph.
- `**bold**` in a title, caption or note is bold; `k_B` gets a subscript.
- A mistake (an unknown field, scene or param, a value out of range) stops the build with the slide and the reason.

### Scene slides

A scene slide runs the scene's `update(S, t, c)` every frame, on a clock that starts when the slide appears. `c[0]` is 0.8 s after arrival. `c[k]` is the moment of the k-th Next on that slide: each Next is the next narration line. A cue not given yet lies far in the future, so the scene waits there, still animating.

- `steps` is the number of Nexts: one less than the captions by default. Set it when the captions do not match the scene's lines.
- Title and summary: the video's `title` and `summary` scenes work as slides too. In a new `scenes.js`, make them with `Kit.title` and `Kit.summary` (cards may have a `draw(S, g)` icon); a summary has `steps: 3`.
- Previous builds the scene again up to that step; coming back from the next slide shows all steps quickly.
- The scene draws on the 1280 x 720 video frame, under the slide title: keep its content between y 150 and 600.

### Sim slides

A sim slide shows the drawing of the sim, its readout and the deck's controls: a slider, a row of buttons for a choice, and a play button when a step plays.

- `values`: the start values, when they differ from the defaults.
- `steps`: what each Next does before it leaves the slide. `{ set: { separation: 0.4 } }` changes values; `{ play: 'separation', seconds: 7 }` moves a slider from where it stands to its end (6 s by default). A slider with few steps, such as a count, goes from step to step.
- Without `steps`, a sim with one param plays its slider, or walks through the options after the first one. Say in the notes what Next does.
- Previous goes back to the values before the step.

**A sim for a deck** follows [sim-lab.instructions.md](sim-lab.instructions.md), with these differences:

- `size: [1152, 400]` or lower fills the slide, so 1 px is 1 px on the stage. No `narrow` layout is needed.
- Draw the numbers in the drawing and let `readout` return `[]`. A readout that is not empty takes a row of 40 px from the drawing.
- Texts only in the language of the deck. Option labels are buttons: keep them short. A slider can write its own value with `format(v, tr)`.
- It may use the physics or the drawing of a sim in `files`: `SIMS['spring'].compute(...)`, as long as that happens inside its functions.
- The classes `cop-jig` (wobble) and `cop-orbit` (turn) of the theme keep a part moving; they stop with reduced motion.

## Layout budget

- The stage is 1280 x 720, the content 1152 wide.
- A sim: at most 400 px high (the controls stand below it).
- Captions: one or two lines, at most about 110 characters. Put longer explanation in `notes`.
- Text inside visuals: at least 16 px. Labels 18 to 24 px; headings inside a visual 28 to 40 px.
- Titles: short, at most about 40 characters.
- The footer (course text, slide number, arrows and progress) is automatic. Do not draw a brand or course name on content slides.

## Look and feel rules

- Same look as the site and the videos: tokens only (paper background, accent colour and font from the tokens).
- Colour carries meaning as on the site (see visual-language.project). Do not use a colour just for decoration.
- One idea per slide. Show, do not write paragraphs: put the words in `notes`.
- No em dashes. Use the unicode minus (−) in numbers. Files are UTF-8 without BOM.
- Every visual has a text for screen readers: `describe` in a sim, `alt` for a figure, the slide title for a scene.

## Review loop (--sheets)

From `{{project}}`:

```
npx brisingo slides <deck> --sheets
```

This does four things:

- Builds the HTML.
- Steps through the whole deck with Next in a headless browser.
- Writes contact sheets to `{{work}}/slide/out/<deck>/sheets/NN.png`, 6 steps per sheet. A step that plays has an extra photo halfway (`NN-half`).
- Reports mistakes: an error on the page, a request to the internet, `NaN` in a drawing, text that runs out of the frame, texts that overlap, text under 16 px, colours that are not tokens, a slide that does not fill the window.

View each sheet. Look for:

- clipped or overlapping text
- a visual running into the caption or footer
- empty steps
- unreadable labels

Fix every ERROR and WARN line too, and rebuild until clean. The step photos are for review only.

On scene slides each photo is taken 8 s after the step, when its animation has settled. If the scenes come from a video, compare with its sheets (`{{work}}/video/out/<video>/sheets/`): they should match. The photos are taken with reduced motion, so also play each step once in the real deck (`--open`).

## Deliver and present

The deliverable is `{{work}}/slide/out/<deck>/<deck>.html`; report its path and size.

- Open `{{work}}/slide/out/<deck>/<deck>.html` (double-click), or rebuild and open it with `npx brisingo slides <deck> --open`.
- Keys:
  - F or F5: fullscreen
  - S: speaker view with notes
  - Esc: overview
  - B: black screen
- The clicker (PageDown/PageUp or the arrows) steps through animations and toggles, then moves to the next slide.
- The file works offline and is about 1 MB.
