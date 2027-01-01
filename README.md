# Brisingo

**See what it makes: [brisingo.mirloomstudios.com](https://brisingo.mirloomstudios.com)**

Brisingo is a project of [Mirloom Studios](https://mirloomstudios.com/), an independent studio in Belgium.

Four labs that make the visuals for lessons, talks and documentation in one visual language, together with the agent instructions to make them well. You add Brisingo to a project, such as a website, a course or an empty folder, and your coding agent uses it there:

| Lab | Makes | Review command |
|---|---|---|
| video | narrated explainer videos (mp4, offline Kokoro voice) | `npx brisingo video <name> --sheets` |
| slide | offline reveal.js decks with live scenes and simulations | `npx brisingo slides <deck> --sheets` |
| figure | SVG figures, animated SVGs and animated site scenes | `npx brisingo render-figures`, `render-scenes` |
| sim | interactive simulations: a drawing with sliders and choices | `npx brisingo render-sims` |

Every lab reads the same project tokens (palette, opacities, font sizes, strokes, motion) and shares one animation engine (`visual-core`), so a figure, a video scene, a simulation and a slide look like one family. Every lab also writes contact sheets (light and dark) that a person or an agent looks at before a visual is called done.

## Requirements

- Node 20 or newer, npm
- Python 3.10 to 3.13, for the voices and contact sheets of videos (the labs make their own venv)
- Microsoft Edge or Google Chrome (driven by playwright, no browser download)
- About 350 MB for the Kokoro voice models (downloaded by `setup`, never committed)

## Quick start

In a terminal, from the folder of your project (the one with `package.json`, if it has one):

```
npm install --save-dev brisingo
npx brisingo init      # asks for the brand and the voice, writes the project files
npx brisingo setup     # venv, Python packages, voice models; checks Node and the browser
npx brisingo doctor    # checks everything; says what is still to do
```

Then install the [plugin](#install-the-plugin) for your coding agent, and ask it: **"Set up the Brisingo look for this project."** See [Let an agent set up the look](#let-an-agent-set-up-the-look).

## Install the plugin

The plugin tells your coding agent how to work with Brisingo. You install it once, for all your projects; the projects themselves get no instruction files. It is in the `plugin/` folder of this repository, in the format of Claude Code, which VS Code reads too.

**Claude Code:**

```
/plugin marketplace add mirloomstudios/brisingo
/plugin install brisingo@mirloomstudios
```

**GitHub Copilot in VS Code:** add the marketplace to your user settings, then install **brisingo** from the Plugins page:

```json
"chat.plugins.marketplaces": ["mirloomstudios/brisingo"]
```

**Another agent, or no plugin:** add this line to your `AGENTS.md`:

```
For videos, slides, figures and simulations, run npx brisingo guide first.
```

`npx brisingo guide` lists the instructions and `npx brisingo guide video` prints those for videos, filled in with the paths of your project. You can read them yourself too.

**Copies in the project:** do you want the instructions as files in your repository? Use `init --agent-files`, or `npx brisingo agent-files add` later. `npx brisingo agent-files remove` takes them out again.

## What `init` does

`init` runs once and never overwrites project files. Run it again to add what is missing and refresh the managed files.

1. **Asks** for the brand (shown in video and deck footers and on title cards) and the narration voice. Pass `--brand`, `--tagline`, `--voice`, `--work` and `--agent-root` to skip the questions (`--tagline` is the optional line under the title on a video title card).
2. **Writes `labs.config.json`**: brand, voice, the work folder (default `labs/`) and every path the labs use.
3. **Seeds the project files** in the work folder:
   - `visual-tokens.json`, the look (a starter palette that works out of the box);
   - `figure/baseline.json` (figures that predate the tokens) and `figure/video-scenes.json` (video scenes shown on site pages);
   - `.gitignore` for the venv, models, caches and outputs;
   - empty `video/`, `slide/` and `figure/drafts/` folders for your sources.
4. **Writes two files for the rules of your project** in the work folder, with TODOs, written once and then yours: `labs.project.instructions.md` (languages, publishing) and `visual-language.project.instructions.md` (what each colour means, sizes, conventions of your subject, content checks).
5. **Copies the visual core** (`engine.js`, `kit.js`, `sim.js`) to `paths.visualCore` (default `static/visual-core`) so the site can serve scenes and simulations.

With `--agent-files` it also copies the eight instruction files to `.github/instructions/` (under `agent.root`), together with the two project files, and adds a block to `AGENTS.md` that says which file to read for which task. `update` refreshes those copies.

## Configuration

### `labs.config.json`: brand, voice, paths

```json
{
  "$schema": "./node_modules/brisingo/schema/labs.config.schema.json",
  "configVersion": 1,
  "brand": "My Project",
  "tagline": "Learn it by seeing it",
  "video": { "voice": "kokoro:bf_emma", "rate": "-5%", "lang": "en-gb" },
  "agent": { "root": ".", "files": false },
  "paths": {
    "work": "labs",
    "tokens": "labs/visual-tokens.json",
    "visualCore": "static/visual-core",
    "figures": "static/figures",
    "scenes": "static/scenes",
    "videoScenesOut": "static/scenes/video",
    "sims": "static/sims",
    "videos": "labs/video",
    "decks": "labs/slide",
    "figureDrafts": "labs/figure/drafts",
    "figureBaseline": "labs/figure/baseline.json",
    "videoScenes": "labs/figure/video-scenes.json",
    "lessons": { "en": "docs", "nl": "i18n/nl/docusaurus-plugin-content-docs/current" }
  }
}
```

Every path is relative to the folder that holds the file. The schema gives completion and validation in the editor. `paths.font` points to your own font as a woff2 file (name it first in `font.family` in the tokens); `paths.siteFigures` is where `site-figures` writes; `paths.templates` (default `<work>/templates`) holds your own templates. Set `LABS_CONFIG` to use a config elsewhere.

### `visual-tokens.json`: the look

| Key | What |
|---|---|
| `ink`, `colors` | The palette. `ink` is text and structure, `accent` the one thing to look at, `warm` and `cool` a contrasting pair (the scene kit uses them); add the colours your subject needs |
| `colorsDark` | The same names with the values for dark pages. Simulations use them; figures and scenes too, when there is no `page.darkFilter` |
| `meaning` | Optional: what each colour means, one line each |
| `shape` | Optional: `corner` (radius on a 1280 px frame), `line` (a factor for line widths, 1 is normal) and `title` (`dots`, `rule` or `frame`: the title card of videos and decks) |
| `opacity` | Secondary text, guides, box fills and strokes, tinted fills |
| `font` | Family and sizes (title, panel title, label, secondary) |
| `stroke`, `arrow`, `stateRadius`, `dash` | Line widths, arrowheads, circle sizes, dash patterns |
| `motion` | Allowed animation durations, longest loop, timing functions, size limit of animated SVGs |
| `page` | Light and dark page backgrounds. `darkFilter` is optional, see [Dark pages](#dark-pages) |

Change values and add colours; keep every key, the tools read them. `check-figures` and the sim sheets reject any colour that is not in the palette, so the tokens are the one place the look is defined. Write down what each colour means in `visual-language.project.instructions.md`; agents follow that table when they draw.

`npx brisingo style check` tests the look: contrast on both pages, colours that look alike (also to people who are colour-blind) and missing parts. `npx brisingo style` draws the tokens (palette, text sizes, strokes and a small diagram) light and dark into `labs/figure/out/style-sample.png`. Run both after every change to the tokens.

**Start from a ready-made style:** [`harbour`, `plum` or `sand`](styles/README.md), with `npx brisingo style use <name>`, or `init --style <name>`.

### Dark pages

There are two ways to show figures and scenes on a dark page:

- **Own colours** (the ready-made styles): the colours of `colorsDark`. `npx brisingo site-figures` writes every figure for the site as `<name>.light.svg` and `<name>.dark.svg`, with the font inside; the page shows the one that fits. Pass a scene the dark colours on a dark page. If the tokens have a `shape`, load `style.js` from the visual core before `engine.js`.
- **A filter** (the default look): `page.darkFilter` is a CSS filter that the site puts over the light picture.

### Voice

The narration is read by Kokoro-82M, an offline text-to-speech model: no account, no cost, and the audio may be published. A voice is one id: the first letter is the accent (`a` American, `b` British), the second the gender (`f` or `m`), then a name, for example `bf_emma`. `init` asks for one and writes it to `labs.config.json`; a negative `rate` makes it slower. Each voice has a quality grade from A to F on the model card (for example `af_heart` A, `bf_emma` B-, `bm_george` C); [voices/](voices/README.md) lists the best ones.

**Listen first:** [voices/](voices/README.md) has a short sample of the best graded English voices (11 mp3 files) with their grades, which you can play on GitHub without installing anything.

```
npx brisingo voices                    # list the Kokoro voices by language (needs setup)
npx brisingo voices --try bf_emma      # hear one, optionally with --text "your sentence"
npx brisingo voices --set bf_emma --rate -5%
```

Edge voices (`<name>Neural`) and Windows SAPI voices are for drafts only. A video's `narration.json` can override the project voice.

## Let an agent set up the look

Most projects want their own look, and an agent can do the whole first pass. After `init`, `visual-language.project.instructions.md` has TODOs. While it does, `npx brisingo guide` tells the agent to follow [the style guide](agent/style.instructions.md) before any other visual work, and `doctor` reports it:

```
Look
  todo     labs/visual-language.project.instructions.md has TODOs: ask your agent to "set up the Brisingo look"
```

The agent then:

1. looks at your website and asks you once what is still open: subject, mood, fixed colours, font, languages and voice;
2. starts from the ready-made style that comes closest, and changes its colours, font and shape;
3. runs `npx brisingo style check` until there are no errors;
4. looks at the result, light and dark, and shows you one picture (`npx brisingo style try`) to judge;
5. writes down what each colour means, so every later visual uses it the same way.

The guide works without an agent too: [Make a style](agent/style.instructions.md) says what is fixed, what is free, how to fix what the check finds and when a style is done.

To restyle later, ask "restyle the visuals".

## Simulations

A simulation is one JavaScript file: its controls, a pure function `compute` with the physics, and a drawing on the same engine as the scenes.

```
npx brisingo template use sim my-sim    # a working sample to change: a damped oscillator, as a draft
npx brisingo render-sims my-sim --open  # contact sheets, and a page to try it by hand
npx brisingo check-figures              # the rules that need no browser (put it in CI)
```

A new sim starts in `<work>/sim/drafts` (`paths.simDrafts`), which the site does not serve. Move it to `paths.sims` to publish it.

On a page, load `engine.js`, `kit.js`, `sim.js` and the simulation, and call `Sim.mount(element, 'my-sim', { lang, colors, values })`. It returns `{ state, set, setColors, destroy }` and draws no controls: the page makes them from `SIMS['my-sim'].params`. The format is described at the top of [`visual-core/sim.js`](visual-core/sim.js) and in `npx brisingo guide sim`.

Simulations and decks run in JavaScript only. [CHANGELOG.md](CHANGELOG.md) says how to convert Python ones from visual-labs 1.x.

## Templates: make them your own

The package ships starters: figure templates and fragments, one simulation, one video (`narration.json` and `scenes.js`) and one deck (`deck.mjs` and `scenes.js`). They are neutral and meant to be changed. The package provides the commands and the agent instructions ("Customise templates" in `npx brisingo guide labs`); you and your agent do the customising:

```
npx brisingo template list                       package and project templates
npx brisingo template use video intro            new video from a template (also: sim, deck, static-figure, axes, ...)
npx brisingo template eject deck                 copy a package template into the project to change it
npx brisingo template add lecture labs/video/x   save a finished video, deck, .svg or sim (.js) as a project template
```

Project templates are committed in `paths.templates` (default `<work>/templates`, with `figure/`, `sim/`, `video/` and `deck/` folders) and win over a package template of the same name. Ask your agent, for example, "make our title slide calmer and use it as the deck template" or "turn this video into our standard": it ejects or adds the template, edits it, tries it through the sheets, and records the default in `labs.project.instructions.md`. Nothing in `node_modules` or in the managed files is edited, so `update` never overwrites your templates.

## Commands

Run from the folder with `labs.config.json`.

| Command | What |
|---|---|
| `init` | Create the config and the project files |
| `guide [topic]` | Print the instructions for an agent, filled in for this project; without a topic: the list |
| `agent-files add\|remove [--force]` | Keep copies of the instructions in the project, or take them out |
| `setup [--check]` | Install the venv, Python packages and voice models; check Node and the browser |
| `doctor` | Check config, setup, look, assets and agent files (changes nothing) |
| `voices [--try V] [--set V] [--rate R]` | List, hear or choose the voice |
| `style` | Style sample of the tokens, light and dark |
| `style list`, `style use <name>`, `style check` | The ready-made styles; start from one (or from a folder with a style of your own); test the rules of yours |
| `style try [name ...]` | One picture to judge a style by: figures, slides and a simulation. With names: styles side by side |
| `template [list\|use T NAME\|eject T\|add NAME PATH]` | Start a figure, sim, video or deck from a template; keep, change and add the project's own |
| `update [--check] [--force]` | Refresh the visual core after an upgrade, and the copies of the instructions if the project keeps them |
| `sync-assets [--check]` | Copy only the visual core |
| `check-figures [file ...]` | Colour, font, text size and motion checks for figures, translations that differ, pages that show a figure in the wrong language, and the rules of simulations (put it in CI) |
| `translate-figures [--words] [name ...]` | Makes `<name>_nl.svg` from the figure and its words in `<name>.nl.json`; `--words` makes or completes that list |
| `render-figures [name ...]` | Figure sheets, and text that is cut off, on other text or on a line |
| `site-figures [--check]` | Write each figure for the site, light and dark, with the font inside |
| `render-scenes <id> [--lang L]` | Scene sheets |
| `video-scenes` | Generate site scenes from video scenes (run before the site build) |
| `render-sims [name] [--lang L] [--params JSON] [--open]` | Simulation sheets, and a page to try each one by hand |
| `slides <deck> [--sheets] [--open]` | Build a deck |
| `video <name> [--sheets\|--stills\|--draft\|--captions]` | Build a video. Subtitles go in a `.vtt` file and a switchable track in the mp4; `--captions` also burns them in |

## Upgrading

```
npm install --save-dev brisingo@latest
npx brisingo update      # refreshes managed files; lists files you edited and keeps them
npx brisingo doctor
```

The plugin updates in your agent: `/plugin` in Claude Code, **Chat: Update Plugins** in VS Code.

A project from before 0.11 keeps its copies of the instructions. To use the plugin instead, run `npx brisingo agent-files remove`: files you edited and your own project files stay.

These copies carry a "Managed by Brisingo" header with a hash. `update` replaces them only when you have not edited them; `--force` overwrites local edits. Your config, tokens, project instruction files and sources are never touched.

## CI

The package is public, so a workflow needs no token: `npm ci` installs it like any other package.

Add `npx brisingo check-figures` to CI. The other labs need a browser, and videos also need Python and the voice models, so run them locally.

## Releasing (maintainers)

1. Change the package, run `npm ci` once and `npm test` (it needs Edge or Chrome; GitHub runs the same tests on Windows and Linux). Then try it in a project with `npm install <path-to-clone>`, run the sheets and look at them.
2. Bump `version` in `package.json` (`npm version X.Y.Z --no-git-tag-version`) and in `plugin/.claude-plugin/plugin.json`: agents offer the new plugin once it is on `main`, so publish soon after. Push the commit and the tag `vX.Y.Z`. The Publish workflow (`.github/workflows/publish.yml`) runs the tests and publishes it to npm; a version that is already there is skipped. It can also be started by hand from the Actions tab.
3. In each project: `npm install --save-dev brisingo@X.Y.Z`, `npx brisingo update`, re-render.

The workflow uses npm trusted publishing, so the repository holds no npm token. Set it up once:

- npm has to know the package before you can add a trusted publisher. So publish the first version by hand, from a clean checkout of `main`: `npm login`, then `npm publish`. Push its tag after that.
- Then, in the package's settings on npmjs.com, add a trusted publisher: GitHub Actions, this repository, workflow `publish.yml`, and allow `npm publish`.

Text files are stored and checked out with LF (`.gitattributes`), so the installed files are the same on Windows and Linux.

## Known limits

- The second language is fixed to Dutch (`_nl.svg`, `--lang nl`, `nl` strings in scenes).
- The slide theme's CSS variables are named `--cop-*`.
- A figure keeps the colours it was drawn with: after a new look, `check-figures` names the figures to change.
- The title and summary scenes live in the shared kit, so their layout is the package's; a video can override `SCENES.title` or `SCENES.summary` in its own `scenes.js`, and a project template can carry that override.
- `Kit.title({ flat: false })` always draws the row of dots, coloured cold to hot, which suits temperature and other low-to-high scales.

## Licence

- **The code:** [Mozilla Public License 2.0](LICENSE). Use it for anything, also commercially. If you pass on a changed version of one of its files, share that file under the same licence. Your own files stay yours.
- **Templates and styles:** free to use for anything, without credit ([LICENSE-TEMPLATES](LICENSE-TEMPLATES)).
- **What you make:** your figures, videos, decks and simulations are yours. The drawing kit inside a deck or on your site keeps its licence line.
- **The name and logo** of Brisingo are not part of these licences.

Bundled and downloaded third-party parts (reveal.js, the fonts, Kokoro, Python packages) are listed in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
