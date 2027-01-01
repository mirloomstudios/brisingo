---
description: "Use when creating or editing a narrated explainer video in {{project}}{{paths.videos}} (narration.json, scenes.js, player.js, build.mjs). Files, token-cheap workflow, look and feel, voice licensing, review loop and delivery."
applyTo: "**/{{paths.videos}}/**"
---

# Video lab

A video is built from `narration.json` (the script) plus `scenes.js` (the visuals), rendered frame by frame by `build.mjs` into an mp4 with an offline voice. Videos are not embedded in the site and are not committed unless the user asks.

Scenes run on the shared visual core; the scene API and its rules are in [visual-core.instructions.md](visual-core.instructions.md). Colours and typography: [visual-language.instructions.md](visual-language.instructions.md) and [visual-language.project.instructions.md](project/visual-language.project.instructions.md). The loop and commands are shared with the other labs: [labs.instructions.md](labs.instructions.md).

## Files

```
{{project}}{{tool}}/video/   the tool
  build.mjs          <video> [--sheets | --draft | --fps N | --captions]  (npx brisingo video)
  player.html/.js    the video frame: brand, title, captions, progress bar
  tts-kokoro.py, tts-edge.py, contact-sheet.py
{{project}}{{paths.videos}}/
  <video>/narration.json   scenes and lines (with "source": the course file)
  <video>/scenes.js        SCENES.<scene id> on the visual core
{{project}}{{work}}/video/
  out/<video>/             the mp4 and sheets/ (gitignored)
  cache/, models/          generated audio, voice models (gitignored)
```

The reference video and reference scenes are listed in [visual-language.project.instructions.md](project/visual-language.project.instructions.md).

## Cheap workflow

Do not read `engine.js`, `kit.js`, `player.js` or an old `scenes.js` in full: grep for what you need.

1. Start from a template: `npx brisingo template use video <video>` creates `<video>/narration.json` and `<video>/scenes.js` (the project's own video template if it has one, see "Customise templates" in [labs.instructions.md](labs.instructions.md)); or copy the layout of an existing video. Voice and rate come from `video` in `labs.config.json`; set them in `narration.json` only to override.
2. `narration.json` holds scenes and lines. Each line has `say` (spoken text) and may have `show` (caption text, if it differs from `say`). A scene may set `lead` and `tail`.
3. `scenes.js` starts with `const { wob, jig, move, slide, heatColor, paint } = Kit;` and defines `SCENES.<scene id> = { setup(S), update(S, t, c) }`.
   - Title and summary are never hand drawn: `SCENES.title = Kit.title({ title })` and `SCENES.summary = Kit.summary({ cards, sub })`. The summary scene needs four narration lines: lines 0 to 2 reveal the three cards, line 3 the sign-off (fewer lines give `translate(0 NaN)` console errors).
   - `c[i]` is the time when narration line `i` starts: drive reveals with `ramp(t, c[i], c[i] + 0.6)`.
4. Review with `--sheets` (below), fix, and only then render the full video.

## Rules

- Stage 1280 x 720, the page colour and font of the tokens. Content ends above `Kit.SAFE_BOTTOM` (y = 610): in drafts and sheets the captions take up to two lines below.
- **Readable on a phone:** no text below `font.frameSize.secondary` in the tokens (if set); the build lists every smaller text as `small text`. Fix them all before rendering.
- **Subtitles, not burned-in captions:** the final video has no captions in the frames. The build writes `<video>.vtt` next to the mp4 and also puts it in the mp4 as a soft subtitle track that players can switch on and off. Drafts and sheets do show the captions, to check timing; `--captions` draws them into the final video as well (rarely wanted).
- The font files hold the latin letters only and lack glyphs such as ≈ ⟨ ⟩: use KaTeX (`S.eq`) for maths and symbols.
- Colour meaning as on the site; the video shorthand is in the project file.
- Never use em dashes. Keep on-screen text short; the voice carries the explanation.
- Spell symbols for the voice: write `k B T`, not `k_B T`, in `say`. The caption converts `k_B` to a subscript; the subtitle file writes it as `kB`.
- Motion is deterministic (`wob`/`jig`, seeded `rng`), never `Math.random`, so frames render identically each time.
- **Slide-compatible scenes:** decks run these same scenes live, so every scene follows the live-clock rules in [visual-core.instructions.md](visual-core.instructions.md) (read `c[k]` late, never `S.dur` as a length, lazy sampling).

### Voice and licensing

- The project voice ({{video.voice}}, rate {{video.rate}}) is set in `video` in `labs.config.json`: `npx brisingo voices` lists the Kokoro voices, `--try <voice>` writes a sample, `--set <voice>` and `--rate` change it. The footer brand ({{brand}}) is `brand` there. Kokoro voices (`kokoro:<id>`) are fully offline: Kokoro-82M (Apache-2.0) run through kokoro-onnx (MIT). Models live in `{{work}}/video/models/` (gitignored; the first video downloads them, about 350 MB, from the kokoro-onnx `model-files-v1.0` release).
- `*Neural` voices (edge-tts) use an unofficial online client of Microsoft's Edge service and carry no licence for publishing the audio. Drafts only, never a published video.
- Windows SAPI voices (Hazel etc.): drafts only (quality).
- Piper voices: the licence differs per voice; check the model card before use.

## Review loop

From `{{project}}`:

```
npx brisingo video <video> --sheets     stills plus one contact sheet per scene
npx brisingo video <video> --draft      12 fps, fast encode, to check timing
```

Look at every `{{work}}/video/out/<video>/sheets/NN.png`: nothing clipped or overlapping, nothing below `SAFE_BOTTOM`, the content checks right in every frame, the reveals in step with the lines. A sheet has one still per narration line, plus one at the end of the scene only when the scene holds for more than 2 s after its last line. Fix and re-run until clean.

## Deliver

```
npx brisingo video <video>
```

Report the mp4 path (`{{work}}/video/out/<video>/<video>.mp4`), its size and duration, and what the user should check.

**YouTube:** YouTube does not pick up the mp4's subtitle track (it only reads broadcast CEA-608/708 captions). Upload the mp4, then in YouTube Studio open the video, go to Subtitles, pick the language, choose Add (subtitles) > Upload file > With timing, and select `<video>.vtt`. Viewers switch them on and off with the CC button. A translated `.vtt` (same timings) can be added as a second language.
