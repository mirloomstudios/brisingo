---
applyTo: "**/{{paths.figures}}/**,**/{{paths.scenes}}/**,**/{{paths.visualCore}}/**,**/{{paths.sims}}/**,**/{{work}}/**"
description: "Use when creating, editing or reviewing any visual: figures, scenes, sims, videos and slide decks. Token discipline, colour by meaning, typography, languages, the content check and when a visual is done. Project specifics (colour meanings, domain conventions, sizes) are in visual-language.project."
---

# Visual language

Every figure, scene, sim, video and slide deck shares one visual language. This file holds the rules that apply to all of them, in any project that uses the labs. What the colours mean, the text sizes and the domain conventions of this project are in [visual-language.project.instructions.md](project/visual-language.project.instructions.md); always follow both. Each lab adds its own rules: [figure-lab](./figure-lab.instructions.md) (static and animated SVG, site scenes), [sim-lab](./sim-lab.instructions.md) (simulations), [video-lab](./video-lab.instructions.md) and [slide-lab](./slide-lab.instructions.md); animated visuals share the engine in [visual-core](./visual-core.instructions.md). The labs, their loop and their commands: [labs.instructions.md](./labs.instructions.md).

## Source of truth

The tokens, `{{project}}{{paths.tokens}}`, define the only allowed colours, opacities, font, stroke widths, arrowhead size, state radii and animation timings. Add a token there before using a new value anywhere. `npx brisingo check-figures` rejects other colours, fonts and animation timings; the rest is up to you.

To make or change the look, follow [style.instructions.md](./style.instructions.md).

## Colour carries meaning

Pick colour by what it means, not by taste. Use the same meaning in every figure and sim. Each token's meaning is in the project file's colour table. Vary ink with opacity, never with grey hexes. Text on a filled shape is the project's `paper` colour; never use pure white or black.

## Typography and text

- The token font everywhere (`font.family`, written the same way in every SVG). Sizes are in the project file.
- Unicode minus `−` (U+2212) for negative numbers, proper symbols (`×`, `⟨E⟩`, `ν̄ₑ`), period as decimal separator in every language.
- Never use the em dash (U+2014), not even escaped as `\u2014` in Python strings. Use an en dash `–`, a colon or a new sentence.
- Files are UTF-8. Never write them with PowerShell `Set-Content`; use the file tools or Python `Path.write_text(..., encoding="utf-8")`.
- Every visual exists in every project language (the project file lists them): `<name>_<lang>.svg` for figures, one entry per language for every text in a scene or sim. Leave 10-20 % extra room for longer languages.

## Content first, then pixels

Check the content before drawing and again in the rendered picture, using the domain checks in the project file. Compute every number that follows from a formula, and put the computation in a comment. The alt text, caption, `<desc>` and the picture must all say the same thing.

## Done means

1. You ran the lab's review command (see [labs.instructions.md](./labs.instructions.md)) and looked at every sheet in `{{work}}/<lab>/out/`, light and dark.
2. The command reports 0 errors, and `npx brisingo check-figures` reports 0 errors.
3. Your report to the user lists the content checks (from the project file) and the sheet paths.
