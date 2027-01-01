---
description: "Use when working with the Brisingo labs (video, slide, figure or sim) in {{project}}{{work}}. Which lab for what, the shared draft, sheets, look, fix, deliver loop, the Brisingo commands, setup, configuration and updates."
applyTo: "**/{{work}}/**"
---

# Labs

Every visual is made with one of the labs of the Brisingo package (`{{project}}{{tool}}`, version {{version}}). Their project content and work files are in `{{project}}{{work}}/`. All labs share one look ([visual-language.instructions.md](visual-language.instructions.md)), one animation engine ([visual-core.instructions.md](visual-core.instructions.md)) and one loop. What belongs to this project (its content in the labs, languages, publishing) is in [labs.project.instructions.md](project/labs.project.instructions.md); always follow both.

| Lab | Makes | Instructions | Deliverable |
|---|---|---|---|
| video | narrated explainer videos (sources in `{{paths.videos}}`) | [video-lab](video-lab.instructions.md) | `{{work}}/video/out/<video>/<video>.mp4` |
| slide | offline reveal.js decks (sources in `{{paths.decks}}`) | [slide-lab](slide-lab.instructions.md) | `{{work}}/slide/out/<deck>/<deck>.html` |
| figure | SVG figures, animated SVGs, site scenes | [figure-lab](figure-lab.instructions.md) | published into `{{paths.figures}}/` or `{{paths.scenes}}/` |
| sim | simulations with controls | [sim-lab](sim-lab.instructions.md) | published into `{{paths.sims}}/` |

Videos and decks are self-contained outputs. Figures, scenes and sims are served by the site, so their published files stay in the site folders above; their lab is the workbench (drafts, templates, review tools).

## First use: set up the look

Follow [style.instructions.md](style.instructions.md) before any other visual work while [visual-language.project.instructions.md](project/visual-language.project.instructions.md) still has TODOs (`npx brisingo doctor` says so), and whenever the user asks to restyle. It says what to ask, how to choose colours, font and shape, and when the look is done.

## Customise templates

The package ships starter templates (figures and fragments, a sim, a video, a deck). The project makes them its own, whenever the user asks ("make the title slide calmer", "our figures always have a caption bar", "turn this video into our standard"). The lab gives the commands; you do the editing with the user.

```
npx brisingo template list                    package and project templates
npx brisingo template use <template> <name>   start a figure draft, a sim, a video or a deck from one
npx brisingo template eject <template>        copy a package template into {{paths.templates}} to change it
npx brisingo template add <name> <path>       save a finished figure (.svg), sim (.js), video or deck folder as a project template
```

Project templates live in `{{paths.templates}}` (`figure/<name>.svg`, `sim/<name>.js`, `video/<name>/`, `deck/<name>/`), are committed with the project, and win over a package template of the same name for `template use` and `render-figures`.

1. **Ask** what should be the same every time (layout, caption bar, colours, scene structure, text defaults) and which type it concerns.
2. **Change a starter:** `template eject <template>`, then edit the project copy. **Make a new one from good work:** finish and review a real figure, sim, video or deck first, then `template add <name> <path>`; replace content that belongs to that one piece with `__TITLE__` or neutral text (in a sim, its id becomes `__NAME__`).
3. **Never edit** `node_modules/brisingo`, the managed instruction files or the synced `{{paths.visualCore}}` copy: `npx brisingo update` replaces them. To change the look of every visual (colours, sizes, strokes) edit `{{paths.tokens}}`; the title and summary scenes take brand and tagline from `labs.config.json`; anything else in the shared kit or engine is a change to the package.
4. **Try it:** `template use <template> <test-name>`, run the lab's sheets, look at the PNGs, then delete the test copy.
5. **Write it down** in [labs.project.instructions.md](project/labs.project.instructions.md) under "Templates": which template is the default for each type and what is fixed in it. Other agents and later sessions read that file, not this conversation.

## One loop

1. **Draft** in the lab (or in the site folder for an existing site file).
2. **Sheets:** run the lab's review command. It writes contact sheets (light and dark, every step or sampled time) to `{{work}}/<lab>/out/`.
3. **Look** at every sheet with the image viewer. Most bugs only show in the picture.
4. **Fix** and run again until the sheets are clean and the command reports 0 errors.
5. **Deliver:** render the final output or publish into the site folder. Report the paths and the content checks.

## Commands (from `{{project}}`)

| Command | Lab |
|---|---|
| `npx brisingo setup` | all (installs venv and packages; `--check` reports) |
| `npx brisingo style` | style sample of the tokens, light and dark |
| `npx brisingo style list`, `style use <name>`, `style check`, `style try` | ready-made styles, the rules of a look, and one picture to judge it by |
| `npx brisingo video <video> --sheets` (`--draft`, no flag = full render) | video |
| `npx brisingo slides <deck> --sheets` (`--open`) | slide |
| `npx brisingo render-figures <name> [<name>_nl]` | figure (SVG) |
| `npx brisingo translate-figures <name>` (`--words` first) | figure (SVG): the Dutch file, from the figure and its words |
| `npx brisingo site-figures` | figure (SVG): the light and dark files for the site, when the tokens have no `page.darkFilter` |
| `npx brisingo render-scenes <id> [--lang nl]` | figure (scene) |
| `npx brisingo check-figures` | figure + sim: colours and the rules of a sim (CI runs it) |
| `npx brisingo render-sims [<name>] [--lang nl] [--params '{...}'] [--open]` | sim (sheets and a page to try it) |

Do not read the lab tools (`build.mjs`, `present.js`, `check.mjs`, `sheets.mjs`, `engine.js`) in full: grep for what you need. `npx brisingo help` lists every command.

## Setup (once per checkout)

From `{{project}}`:

```
npx brisingo setup           # install what is missing; safe to re-run
npx brisingo setup --check   # only report
npx brisingo doctor          # check config, setup, assets and agent files
```

`setup` does three things: checks Node 20+ and runs `npm install` if needed; creates the shared Python venv `{{work}}/.venv` (Python 3.10 to 3.13) and installs the package's pinned `requirements.txt` (numpy, pillow, kokoro-onnx, soundfile, imageio-ffmpeg with the bundled ffmpeg, edge-tts for drafts); and checks that Edge or Chrome is installed (playwright drives it, no browser download). The first video downloads the Kokoro voice models (about 350 MB, from the kokoro-onnx `model-files-v1.0` release) into `{{work}}/video/models/`; `setup --models` does it earlier. Only videos need Python and the models: figures, scenes, simulations and decks run on Node and the browser.

Never rely on a global `python` or a manually installed package: the lab tools use the venv. A new Python dependency or download is a change to the package (its `requirements.txt` or `setup.mjs`).

## Project settings: `labs.config.json`

The tools find the project's files through `{{project}}labs.config.json` (or the file named by the `LABS_CONFIG` environment variable). Every path in it is relative to that folder:

- `brand`: the name in video and deck footers and title cards ({{brand}}).
- `video`: the project voice, rate and Kokoro language. List and hear voices with `npx brisingo voices` (`--try <voice>`), set one with `--set <voice>` and `--rate -5%`. A video's `narration.json` can override them.
- `paths`: `work` (venv, downloads, caches, outputs and lab content), the tokens, the font, the visual core, figures, scenes, sims, videos, decks, lessons per language and the lab data files.
- `agent.files`: whether the project keeps copies of the instructions. `agent.root`: where `.github/instructions/` and `AGENTS.md` live, relative to the project.

The tools read it through `config.mjs` (`PROJECT`, `WORK`, `paths`). Never hard-code a project path in a tool: add a key to the config and its schema instead.

## The package and updates

The tool code is the Brisingo package in `{{project}}{{tool}}`. Change it only to improve the labs for every project, never for one video, deck or figure. The visual core copy in `{{paths.visualCore}}` is generated by the package. So are the instruction files with a "Managed by Brisingo" line and the Brisingo block in `AGENTS.md`, in a project that keeps copies of them (`agent.files`); otherwise `npx brisingo guide` prints the instructions. Do not edit generated files in the project: change the package and run

```
npx brisingo update          # refresh the managed files; keeps (and lists) files edited locally
npx brisingo update --force  # also overwrite local edits
```

The `*.project.instructions.md` files, `labs.config.json` and the tokens belong to the project and are never overwritten.

## Outputs and downloads are never committed

Gitignored: `{{work}}/.venv/`, `{{work}}/*/out/` (mp4, wav, decks, sheets, stills), `{{work}}/video/cache/`, `{{work}}/video/models/`, `node_modules/`. The repo holds only sources (`narration.json`, `scenes.js`, `deck.mjs`, `sims/`, `video-scenes.json`). A finished video or deck is rebuilt with its `npx brisingo` command; publish it rather than committing it.

## Shared rules

- Tokens only: colours from `{{paths.tokens}}` by meaning, never hard-coded hex values.
- No em dashes; unicode minus (−) for negatives. UTF-8 without BOM; never write files with PowerShell `Set-Content`.
- Every project language (see the project file) for everything the site shows.
