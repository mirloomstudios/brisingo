<!-- brisingo:begin (managed by Brisingo {{version}}: change the package and run npx brisingo update, do not edit here) -->
## Brisingo

Videos, slide decks, figures, scenes and sims are made with the Brisingo package (`{{project}}{{tool}}`), configured in `{{project}}labs.config.json` (brand, voice, paths). Read the matching files in `{{agent.instructions}}/` before starting, whichever agent you are:

| Task | Read |
|---|---|
| Make a narrated explainer video | `video-lab.instructions.md` |
| Make a slide deck | `slide-lab.instructions.md` |
| Draw, fix or review a figure, animated figure or site scene | `figure-lab.instructions.md` |
| Make or review a simulation | `sim-lab.instructions.md` |
| Set up, make or change the look (colours, font, shape) | `style.instructions.md` |
| Change the scene engine or a scene | `visual-core.instructions.md` |
| Customise or add a template (figure, sim, video, deck) | "Customise templates" in `labs.instructions.md` |
| Any visual, anything under `{{project}}{{work}}/` | `labs.instructions.md`, `labs.project.instructions.md`, `visual-language.instructions.md` and `visual-language.project.instructions.md` |

First use: while `visual-language.project.instructions.md` still has TODOs, follow `style.instructions.md` before any other visual work.

Commands, from `{{project}}`:

| Command | What |
|---|---|
| `npx brisingo setup` (`--check` only reports) | Fresh checkout or a lab command fails on something missing: installs the labs venv, Python packages and the Kokoro voice models, and checks Node and the browser. Safe to re-run. Do this first |
| `npx brisingo video`, `slides`, `render-figures`, `render-scenes`, `render-sims`, `check-figures` | Lab tools; see `labs.instructions.md` |
| `npx brisingo voices` | List, hear (`--try`) or set (`--set`) the project voice |
| `npx brisingo style` (`list`, `use`, `check`, `try`) | Style sample of the tokens (palette, text, strokes), light and dark; the ready-made styles; the rules of a look; one picture to judge it by |
| `npx brisingo template` (`list`, `use`, `eject`, `add`) | Start a figure, sim, video or deck from a template; keep and change the project's own templates |
| `npx brisingo doctor` / `update` | Check the setup and the managed files / refresh them after upgrading the package |

Every visual change goes through its lab's sheets command, and the PNGs are looked at before the work is called done. Outputs, downloads and the venv in `{{project}}{{work}}/` are never committed.
<!-- brisingo:end -->
