---
description: "Use when creating or editing a scene or the shared visual core ({{paths.visualCore}}): the animated visuals that run in site pages (<Scene>), videos (video lab) and slide decks (slide lab). Scene API, determinism, live-clock rules and how each lab reviews scenes."
applyTo: "**/{{tool}}/visual-core/**,**/{{paths.visualCore}}/**,**/{{paths.scenes}}/**,**/{{paths.videos}}/**/scenes.js,**/{{paths.decks}}/**/scenes.js"
---

# Visual core (scenes)

A scene is a small JS object that draws one animated visual as a pure function of time. One engine draws it in every lab, so a figure, a video and a slide about the same idea look and move the same way:

| Output | Lab | Runner | Clock |
|---|---|---|---|
| Site page | [figure-lab](figure-lab.instructions.md) | the site's `<Scene>` component | live, loops, pauses off screen |
| Video | [video-lab](video-lab.instructions.md) | `{{tool}}/video/player.js` + `build.mjs` | stepped frame by frame, cues from narration |
| Slide | [slide-lab](slide-lab.instructions.md) | `{{tool}}/slide/present.js` | live, cues from the presenter's Next |

Follow [visual-language.instructions.md](visual-language.instructions.md) and [visual-language.project.instructions.md](project/visual-language.project.instructions.md) for colour meaning, typography and reference visuals.

A **sim** uses the same engine and helpers, with controls instead of a clock: see [sim-lab.instructions.md](sim-lab.instructions.md).

## Files

```
{{project}}{{tool}}/visual-core/engine.js   V: helpers, diskSim, arrow, makeScene (shared, do not fork)
{{project}}{{tool}}/visual-core/kit.js      Kit: wob, jig, move, slide, heatColor, paint, num, axes, curve, marker, arrow, title, summary
{{project}}{{tool}}/visual-core/sim.js      Sim: mount and the transitions of a sim
{{project}}{{paths.visualCore}}/            the copy the site serves (npx brisingo sync-assets; never edit)
{{project}}{{paths.scenes}}/<id>.js         site scenes (animated figures), one per file
{{project}}{{paths.videos}}/<video>/scenes.js   a video's scenes (decks reuse them)
{{project}}{{paths.decks}}/<deck>/scenes.js     scenes for a deck that has no video
```

Do not read `engine.js` or `kit.js` in full: grep `V\.\w+ =`, `Kit\.\w+ =` or `function \w+` for the helper you need. The reference site scene and video scenes are listed in the project file.

Add a reusable piece to the package's `kit.js` when a second video, deck or site scene needs it, then run `npx brisingo sync-assets`; keep one-off visuals in the scene file.

## Scene API

```js
(() => {
  const { ramp, clamp } = V;
  SCENES['my-figure'] = {
    size: [1160, 360],   // drawing size in px; default 1280 x 720 (the video frame)
    loop: 6,             // seconds; the scene wraps its own time (t % loop) so it loops anywhere
    still: 1.5,          // reduced motion: the single most informative frame
    setup(S) { ... },    // build the elements once
    update(S, t, c) { ... }, // set attributes for time t; c[k] = start of cue k (videos and decks)
  };
})();
```

- Draw with the helpers on `S` (`text`, `stack`, `eq`, `box`, `atom`, `arrow`, `add`) and colours from `S.C` (the tokens in `visual-tokens.json`). Never hard-code a hex value.
- `setup` creates elements; `update` only changes attributes and opacity. No DOM creation per frame.
- Site scenes: unique kebab-case id equal to the file name, wrapped in an IIFE so top-level names do not leak. Video scenes keep their short ids (`SCENES.spoons`).
- Strings: `S.tr({ en: 'Source', nl: 'Bron' })`. `S.lang` is the page locale, the deck's `lang` or `en`. Every string a site scene draws has an `nl` entry.
- Maths and glyphs missing from the font (≈, ⟨, ⟩, →): `S.eq` (KaTeX).
- Put the content checks in a comment at the top (for example periods, speeds, which step comes first, numbers from a formula).

## Rules

1. **Deterministic.** Everything is a function of `t` (and `c`): `Kit.wob`/`Kit.jig`, seeded `V.rng`, `V.diskSim`. Never `Math.random` or `Date.now`.
2. **No background.** Scenes paint no page background, so they work on a dark page: with the colours of `colorsDark`, or under `page.darkFilter` when the tokens have one.
3. **The style decides the shape.** Leave the corner and line width of `S.box`, `S.arrow` and the `Kit` pieces at their defaults; for other shapes use `V.shape().corner` and multiply widths by `V.shape().line`.
4. **Cause and effect in time.** They line up in every frame: check them in the contact sheet, not only in the code. Smooth quantities (a wave, a level) are drawn smoothly; fade a sign or arrow to nothing where its value is zero.
5. **Calm motion.** Nothing flashes more than three times per second; two or three things move at once at most.
6. **Reduced motion.** Set `still` to a frame that tells the whole story on its own. The `<Scene>` component shows it, paused, when the reader prefers reduced motion; readers can still press Play.
7. **Size for the output.** Site scenes: width about 1000 to 1200, height what the content needs; text 18 to 22 px. Video and slide scenes: 1280 x 720 with content between y 150 and `Kit.SAFE_BOTTOM` (610).
8. **Live clocks** (site and slides): `t` grows without end and cues may come late.
   - Read `c[k]` inside `update` or a closure, never copy it into a constant in `setup`.
   - Do not use `S.dur` as an animation length or chart span. Time animations from a cue (`c[1] + 27`), or branch on `S.live`.
   - `V.diskSim({ T: S.dur })` is fine (lazy, ring buffer). Pass a partition's `until` as a function: `until: () => S.c[2] + 0.3`.
   - Sample series lazily in `update`, not over the whole scene in `setup` (see the `equilibrium` scene).
   - Never `Infinity` in `ramp` limits; a missing later cue is `c[k] ?? S.dur + 1`.
9. **No em dashes** in drawn text; use the unicode minus (−) for negative signs.

## Review loop

Each lab reviews scenes in its own output, from `{{project}}`:

| Scene in | Command | Sheets |
|---|---|---|
| `{{paths.scenes}}/` | `npx brisingo render-scenes <id> [--lang nl]` | `{{work}}/figure/out/scene-<id>[.nl].png` |
| `{{paths.videos}}/<video>/` | `npx brisingo video <video> --sheets` | `{{work}}/video/out/<video>/sheets/` |
| `{{paths.decks}}/<deck>/` | `npx brisingo slides <deck> --sheets` | `{{work}}/slide/out/<deck>/sheets/` |

Look at every row: content checks hold, nothing clipped or overlapping, dark panel readable, translated text fits. When a deck reuses video scenes, its sheets should match the video's.
