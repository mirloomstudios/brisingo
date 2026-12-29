---
description: "Use together with labs.instructions.md when working in {{project}}{{work}}: which files in the labs are {{brand}} content, the project languages, voice and how finished videos and decks are published."
applyTo: "**/{{work}}/**"
---

# Labs: {{brand}}

The project part of [labs.instructions.md](../labs.instructions.md). That file holds the labs, their loop, commands and setup, shared by every project that uses them; this file holds what is specific to {{brand}}. Always follow both. This file belongs to the project: `brisingo init` created it once and never overwrites it. Fill in the parts marked TODO.

## Project content inside the labs

These are project sources, not lab tools. They are committed and stay with this repo:

| Path | What |
|---|---|
| `{{paths.videos}}/<video>/` | `narration.json` and `scenes.js` of one video |
| `{{paths.decks}}/<deck>/` | `deck.mjs` and the optional `scenes.js` and `sims/` of one deck |
| `{{paths.videoScenes}}` | which video scenes are embedded in site pages |
| `{{paths.figureBaseline}}` | figures that predate the tokens (warnings until redrawn) |
| `{{paths.figureDrafts}}/` | figure drafts |
| `{{paths.templates}}/` | the project's own templates (`figure/`, `video/`, `deck/`), made with `npx brisingo template` |
| `labs.config.json` (in `{{project}}`) | brand, voice ({{video.voice}}, rate {{video.rate}}) and where the labs find the files above, the tokens, font, figures, scenes, sims and lessons |

## Templates

None yet: the package starters are used. When a template is customised or added ("Customise templates" in labs.instructions.md), list it here: which template is the default for each type (figure, video, deck) and what is fixed in it.

## Languages

TODO: the project languages (the first is primary) and where the terms of each language are defined.

## Publishing

TODO: where finished videos and decks go (they are rebuilt from their sources, never committed).
