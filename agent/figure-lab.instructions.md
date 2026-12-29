---
description: "Use when creating, editing or reviewing a site figure: a static SVG, an animated SVG (CSS @keyframes) or a site scene (<Scene>). Files, cheap workflow, dark mode, root element, arrowheads, layouts, animation rules, Dutch versions, embedding, review loop and delivery."
applyTo: "**/{{paths.figures}}/**,**/{{paths.scenes}}/**,**/{{work}}/figure/**"
---

# Figure lab

A figure explains one point in a lesson. Pick the lightest format that can show it:

| Format | When | Published as |
|---|---|---|
| Static SVG | nothing needs to move | `{{paths.figures}}/<name>.svg` + `<name>_nl.svg` |
| Animated SVG | a simple loop: a few CSS keyframes, step changes | `{{paths.figures}}/<name>-animated.svg` + `_nl` |
| Scene | smooth motion, many moving objects, a simulation, maths, or reuse in a video or deck | `{{paths.scenes}}/<name>.js` (one file, both languages) |

Also follow [visual-language.instructions.md](visual-language.instructions.md) and [visual-language.project.instructions.md](project/visual-language.project.instructions.md) (colours, typography, domain conventions, content checks, reference visuals). Scenes use the engine in [visual-core.instructions.md](visual-core.instructions.md). The loop and commands are shared with the other labs: [labs.instructions.md](labs.instructions.md).

## Files

```
{{project}}{{tool}}/figure/   the tool
  check.mjs          the checker (npx brisingo check-figures, also in CI); its text and translation rules: rules.mjs
  render-svg.mjs     SVG contact sheets (npx brisingo render-figures); measures the text with overlap.mjs
  render-scenes.mjs  scene contact sheets (npx brisingo render-scenes)
  video-scenes.mjs   turns video scenes into site scenes (npx brisingo video-scenes; config: video-scenes.json)
  templates/         static-figure.svg, figure-animated.svg: start every new SVG from one
  fragments/         copy-paste blocks between BEGIN and END: states-and-arrows, axes, panels
{{project}}{{paths.figureDrafts}}/       work in progress, not deployed
{{project}}{{paths.figureBaseline}}      known drift in old figures; remove a file once it is redrawn
{{project}}{{paths.videoScenes}}         which video scenes become site scenes
{{project}}{{work}}/figure/out/          contact sheets (gitignored)
{{project}}{{paths.figures}}/     published SVGs (figures/external/: third-party, only encoding checks)
{{project}}{{paths.scenes}}/      published site scenes
```

Reference figures and the reference scene are listed in [visual-language.project.instructions.md](project/visual-language.project.instructions.md).

## Cheap workflow

1. **Brief** in two or three lines: the one point, the lesson, the format, the languages.
2. **Content before pixels:** run the content checks of the project file. Put every computation in a comment next to the shape that uses it.
3. **Start from a template or fragment:** `npx brisingo template use <template> <name>` copies one into `{{paths.figureDrafts}}/<name>.svg` (`npx brisingo template list` shows the package's and the project's own; see "Customise templates" in [labs.instructions.md](labs.instructions.md)). Grep `BEGIN` in `fragments/` for blocks, or start from an existing figure with the same structure. Do not read whole figures you do not reuse. Edit the draft, or the file in `{{paths.figures}}/` directly.
4. **Sheets, look, fix** (review loop below) until clean.
5. **Deliver** (below).

## Rules: static SVG

### Dark mode

A figure is loaded with `<img>`, so page CSS cannot reach inside it. The tokens decide how it gets dark:

- **No `page.darkFilter`:** each colour of the palette becomes the one with the same name in `colorsDark`. Draw only the light figure; `npx brisingo site-figures` writes `<name>.light.svg` and `<name>.dark.svg` for the site, with the font inside, in a folder next to the figures (`{{paths.figures}}-site`, unless `paths.siteFigures` says otherwise). Run it after every change and never edit its output.
- **With `page.darkFilter`:** the site puts that CSS filter over the light figure. The usual one, `invert(1) hue-rotate(180deg)`, flips lightness and keeps colours recognisable.

Both need the same care:

- the root has the `ink` of the tokens as its `color`, and all text and structure use `currentColor`;
- the background stays transparent (no white `<rect>`);
- there is no pure black or white; text on a filled shape is `paper` (nearly white in the light figure);
- greys come from `currentColor` with opacity, never from grey hexes.

### Root element

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="720" height="200" viewBox="0 0 720 200"
     color="{{ink}}" role="img" aria-labelledby="my-title my-desc">
  <title id="my-title">Short title</title>
  <desc id="my-desc">What the figure shows, so a screen reader user learns the same thing.</desc>
```

Fit the `viewBox` height to the content: no empty bands, nothing clipped.

### Canvas width

The page shows an SVG at its own `width`, shrunk only when the column is narrower. So the canvas width decides how big the text looks. Every static and animated SVG therefore has the same width, the `figure.width` token (the page column, 720 here), in `width` and in the `viewBox`. **(checked)** Then 1 SVG px is 1 page px, the font sizes of the project file are what the reader sees, and all figures fill the column alike. The height is free.

- Spread the content over the canvas, or, when it is narrower, centre it: wrap it in `<g transform="translate(dx 0)">` with `dx = (720 - content width) / 2`. Do not shrink the canvas and do not scale the content to fill it.
- Content wider than the canvas is re-laid out (tighter spacing, fewer columns), not scaled; text must stay at the sizes of the project file.
- `figure.except` in the tokens lists paths under `{{paths.figures}}/` that are exempt, for example sim fallbacks that the sim widget shows in its own frame.
- A scene is not an SVG canvas: it follows its own size rule below.

### Arrowheads

Use a `<polygon>`, never `<marker>` (markers turn crooked on curves and differ between browsers).

- The tip sits on the target (circle edge, line end).
- With unit direction u at the tip T: base centre B = T − 8u, base vertices B ± 4(−uy, ux).
- The stroke ends at B, not at T.
- Accent arrows fill the `accent` token; structural arrows (axes) fill `currentColor`.

Worked examples with the numbers (straight, angled, curved, self-loop): `fragments/states-and-arrows.svg`.

### Layouts

| Layout | Fragment |
|---|---|
| States and transitions | `states-and-arrows.svg` |
| Multi-panel (`A: Label`, divider, subcaptions) | `panels.svg` |
| Plot axes with a curve | `axes.svg` |

The canonical figure for each layout is in the project file.

Rounded boxes: `rx` is about 0.6 × `shape.corner` of the tokens (without `shape`: 8), so figures match the boxes in scenes and slides.

State circles: `fill="none"`, `stroke="currentColor"`, stroke `stroke.main`; radius 32 (two states), 26 (many), 20 (compact); label at `cy + 6` (r 32) or `cy + 5` (r 20).

### Dutch version

Draw only the English figure. Its Dutch words go in `<name>.nl.json` next to it, and the tool makes `<name>_nl.svg` from the two:

```
npx brisingo translate-figures --words <name>    make or complete the list: every label still without Dutch is ""
npx brisingo translate-figures <name>            write <name>_nl.svg; run it after every change in the figure or the words
```

```json
{
  "title": "Het experiment van Stern en Gerlach",
  "desc": "Wat de figuur toont.",
  "text": {
    "magnet": "magneet",
    "future": { "text": "toekomst", "y": 72 },
    "light is a wave": null,
    "state#2": "toestand"
  }
}
```

- An object gives attributes this language needs otherwise: `x`, `y`, `text-anchor`. Use it when a longer word does not fit.
- `null` leaves a label out, for a text that needs fewer lines.
- `"state#2"` is only the second label "state"; `"state"` counts for the others.
- A label with a `<tspan>` is written with its tags, on both sides.
- A label without a word (`x`, `0.5`, `N`) needs no entry, unless Dutch writes it otherwise (`"0.5": "0,5"`).
- Never edit a made `_nl.svg`. Move and rename the three files together.

The checker reports missing words, words without a label and an `_nl.svg` that is out of date. **(checked)**

An older figure without a list of words has an `_nl.svg` drawn by hand: `--words <name>` takes its words over. Until then: the same width, height, viewBox, structure and colours. Translate only the text, including `<title>` and `<desc>`, with the terms the project file prescribes. After a change in one file, make it in the other too. **(checked)** A shape that only moved to make room for a longer word is a warning, and so is another number in a label.

## Rules: animated SVG

An animated SVG is a static SVG plus motion, so all the rules above apply. Start from `templates/figure-animated.svg`. The checker enforces the rules marked **(checked)**, using the `motion` block in `visual-tokens.json`.

1. **Name** the file `<name>-animated.svg` (Dutch: `<name>-animated_nl.svg`). Any SVG with `@keyframes` must use this name. **(checked)**
2. **CSS only.** `@keyframes` in one `<style>` block. No SMIL (`<animate>`, `<animateTransform>`, `<animateMotion>`, `<set>`) and no script. **(checked)** Never write angle brackets inside `<style>`, not even in a comment: SVG is XML, so they become elements.
3. **Shorthand with a standard duration:** `animation: name 2s linear infinite;`. The duration is one of 1, 1.5, 2, 3, 4, 6, 8 or 12 s, the timing function is explicit and the animation loops. **(checked)** A negative delay (`-1s`) may offset phases.
4. **One clock.** The full loop (least common multiple of all durations) is at most 12 s. **(checked)** Choose durations that divide each other (2 and 6, 3 and 12).
5. **Easing follows the real motion.** `linear` for motion at a constant speed; `step-end` or `steps(n)` for discrete changes; `ease-in-out` only for decorative fades. Real acceleration or any speeding up is drawn with extra keyframes that follow the equation of motion, not with an easing curve.
6. **Seamless loop.** The 100 % frame leads into the 0 % frame without a jump: the end state equals the start state, or the object fades out and reappears like a new object.
7. **Meaningful first frame.** Frame 0 and the plain markup (CSS off) show a complete, correct picture: draw moving objects at their start position.
8. **Reduced motion.** A `@media (prefers-reduced-motion: reduce)` block sets `animation: none` on every animated class and places each object on the most informative frame. **(checked: block present)**
9. **Slow and calm.** Nothing flashes more than three times per second; at most two or three things move at once.
10. **Size** at most 40 KB. **(checked)** Reuse shapes with classes instead of repeating long paths.
11. **Cause and effect in time.** They line up: an object crosses a gap while that gap's push is on. Check it in the rendered rows, not only in the code.

## Rules: site scenes

Write the scene with the engine and its rules in [visual-core.instructions.md](visual-core.instructions.md). For the site:

- One file `{{paths.scenes}}/<id>.js`, id equal to the file name, wrapped in an IIFE. Every drawn string has an `nl` entry; there is no `_nl` copy.
- `size` width about 1000 to 1200, height what the content needs; text 18 to 22 px (it is scaled to the column, about 0.6x).
- Embed it inside `<figure>`:

```mdx
<figure>
  <Scene src="/scenes/my-scene.js" id="my-scene" width={1160} height={360} alt="..." />
  <figcaption>...</figcaption>
</figure>
```

- `width`/`height` repeat the scene's `size`, so the page reserves the space before the script loads.
- `alt` is the text alternative; the Dutch page gets a Dutch `alt`, and the scene picks its `nl` strings itself.
- Optional props: `maxWidth` (px) to keep a small scene from filling the column, `lang` to force a language.
- A deck shows the same scene with `files: ['{{paths.scenes}}/<id>.js']` and a slide with `scene: '<id>'` (see [slide-lab](slide-lab.instructions.md)).

## Video scenes as site scenes

A scene from a video (`{{paths.videos}}/<video>/scenes.js`) can be embedded in a lesson without a copy. List it in `{{paths.videoScenes}}`; `npx brisingo video-scenes` (run it before the site starts or builds) generates `{{paths.videoScenesOut}}/<video>.js` (gitignored, never edit). Embed it as `<Scene src="/scenes/video/<video>.js" id="<video>-<scene>" width={w} height={h} alt="..." />`.

- Keys per scene: `cues` (seconds where the steps start), `loop` (length), `still` (reduced-motion time), `crop` `[x, y, w, h]` of the 1280x720 frame, `nl` (exact English string -> Dutch).
- `nl` also matches whole TeX sources passed to `S.eq`. Dynamic strings are not translated.
- `cues` needs one entry more than the highest step index the scene uses (`within(S, i, ...)` reads `c[i+1]`); too few gives NaN transforms.
- The video keeps about 150 px of margin: after setting a `crop`, render (`npx brisingo render-scenes <id> [--lang nl]`) and look for clipped labels and equations. Set the `<Scene>` width and height to the crop size.

## Review loop

From `{{project}}`:

```
npx brisingo render-figures <name>             also renders <name>_nl.svg; SVG (static or animated; names in {{paths.figures}}, the drafts, templates or fragments)
npx brisingo render-scenes <id>                scene, English
npx brisingo render-scenes <id> --lang nl      scene, Dutch
npx brisingo check-figures                     must report 0 errors
```

Output in `{{work}}/figure/out/`:

- `<name>.png`: light and dark side by side; one row per sampled time for an animation.
- `<name>.reduced.png`: the prefers-reduced-motion state of an animated SVG.
- `scene-<id>[.nl].png`: one row per sampled time over the loop (`--frames 8`), plus the reduced-motion still as the last row. Console errors fail the run.

`render-figures` also measures the letters. **ERROR**: text that runs out of the figure. **WARN**: texts that overlap, and text on a line. It measures in the project's font, so a finding can be hard to see on the sheet when that font is not installed: with `page.darkFilter` the sheet shows the font of the computer. Fix every finding, or say in your report why it is meant that way.

Look at every row, light and dark. Check: labels on shapes or on each other, text clipped at the edge, arrowheads off their target, low contrast in the dark panel, frames that contradict the content checks or the caption, a reduced-motion frame that is empty or misleading, translated text that does not fit. If you redrew a file listed in `{{paths.figureBaseline}}`, remove it from `knownDrift` (the checker tells you when it passes).

## Deliver

1. Publish: move a draft from `{{paths.figureDrafts}}/` into `{{paths.figures}}/` (or `{{paths.scenes}}/`), with its `.nl.json` and `_nl.svg`.
2. Embed in the English and the Dutch lesson inside `<figure>` (a dark-mode filter only applies there; without one, use the two files of `site-figures`). The Dutch lesson points at the `_nl` file. **(checked)**

```html
<figure>
  <img src="/figures/my-figure.svg" alt="What the figure shows" />
  <figcaption>Caption that says what to look at.</figcaption>
</figure>
```

3. Alt text, caption, `<desc>` and the picture all say the same thing, in both languages.
4. Report: the files, the content checks you did and the sheet paths in `{{work}}/figure/out/`.

### Checklist

- [ ] Root: `color` is the token `ink`, `role="img"`, `aria-labelledby` with `<title>` and `<desc>`, explicit size and `viewBox`
- [ ] Transparent background, no pure black or white, structure in `currentColor`
- [ ] Colours from the tokens, chosen by meaning
- [ ] Arrowheads are polygons with the tip on the target
- [ ] Dutch words in `<name>.nl.json`, `_nl.svg` made with `translate-figures` (scenes: `nl` strings)
- [ ] Sheets looked at in light and dark, `npx brisingo check-figures` 0 errors
