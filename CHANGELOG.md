# Changelog

## Unreleased

- **`setup` no longer downloads the voices (350 MB).** The first video or `voices --try` does it, so a project with only figures, slides or simulations never does. `setup --models` downloads them straight away; `--no-models` is no longer needed.
- `setup --check` and `doctor` no longer count missing voices as a problem.

## 0.11.0

- **`npx brisingo guide`** prints the instructions for an agent, filled in with the paths of the project. `guide video`, `guide slides`, `guide figure`, `guide sim` and `guide style` are the main ones.
- **`init` no longer copies instruction files into a new project.** It offers to add one line to `AGENTS.md` instead (`--agents-line` adds it without asking). The two files with the rules of the project go in the work folder. `init --agent-files` still makes the copies, with the block in `AGENTS.md`.
- **Nothing changes in a project that has the copies:** `update` keeps refreshing them. `npx brisingo agent-files remove` takes them out, and keeps your project files and the files you edited.

## 0.10.1

- The README links to the [Brisingo page](https://brisingo.mirloomstudios.com), and the package has keywords, so it is easier to find on npm.
- The first version published by the Publish workflow. The labs are the same as in 0.10.0.

## 0.10.0

The first version on npm.

- The package moves to npm as `brisingo`, and installing it needs no login. A project that used `@mirloomstudios/brisingo` from GitHub Packages runs `npm install --save-dev brisingo`, and drops the `@mirloomstudios` line in `.npmrc` and the registry login in CI.
- `check-figures` is stricter, so it can report errors in figures that passed before:
  - text below the smallest `font.size` of the tokens (an index or a power may be smaller);
  - a translated figure whose drawing, `data-phone` or `<style>` differs from the English one, or whose `<desc>` is not translated. A part that only moved, or another number in a label, is a warning;
  - a page in `paths.lessons` that shows a figure in the wrong language, or one that does not exist.
- A figure and its translation can come from one drawing. Draw `<name>.svg`, put the Dutch words in `<name>.nl.json`, and `translate-figures` makes `<name>_nl.svg`. `check-figures` reports a missing translation and a file that is out of date. For figures you already have, `translate-figures --words --all` takes the words from the `_nl` files; it only replaces a file when drawing and labels come out the same. A figure without a list of words keeps working as before.
- `render-figures` measures the letters in the project's font. Text that runs out of the figure is an error, and the command then ends with exit code 1. Texts that overlap and text on a line are warnings.

## 0.9.1

Released as `@mirloomstudios/brisingo` on GitHub Packages.

- `doctor`, `update` and `sync-assets` no longer call the visual core outdated when only its line endings differ, as in a Git checkout on Windows.
- `template use static-figure` and `figure-animated` fill in the figure name; `TEMPLATE` no longer stays in the ids.
- `template eject` keeps the placeholders, so "template use" still fills them in. A `sim` template ejected earlier holds the name `sim` in `SIMS['sim']`: eject it again, or put `__NAME__` back.
- A starter copied with `template use` or `eject` has no text below the smallest size of the project's tokens.
- `render-figures <name>` also renders `<name>_nl.svg`, and removes the old pictures of the figures it renders.
- `template use sim` makes a draft in `<work>/sim/drafts` (`paths.simDrafts`), not in the published folder. `render-sims <name>` finds drafts; move the file to `paths.sims` to publish it.
- The sim instructions say how to test a sim.

## 0.9.0

The package is now called **Brisingo**. It was visual-labs. What it makes stays the same. The version numbers start again with the new name: 0.9.0 comes after visual-labs 2.0.0.

**Changed**

- The package is `@mirloomstudios/brisingo`, the command is `brisingo` and the folder is `node_modules/brisingo`. The old command is gone.
- The markers of the block in `AGENTS.md` and the headers of the managed files have the new name.
- `labs.config.json`, `LABS_CONFIG`, the `labs/` folder and the file names of the instructions stay the same.

**New**

- Three ready-made styles, `harbour`, `plum` and `sand`: `brisingo style list`, `style use <name>` and `init --style <name>`. See [styles/](styles/README.md).
- `brisingo style check` measures contrast, finds colours that look alike (also to people who are colour-blind) and names missing parts.
- `brisingo style try` makes one picture to judge a style by, or puts styles side by side. `style use` also takes a folder with a style of your own.
- One guide for making a style, for people and agents: `style.instructions.md`. It replaces "First use: set up the look" in `labs.instructions.md`.
- The sheets name a mistake once, with how often it came back, and `render-scenes` says in which scene it is.
- Video: a scene that keeps something of its own in `S.lines`, `S.title` or `S.start` no longer loses its captions, title or timing. The build no longer prints a 404 for the page icon. A caption of two lines breaks in the middle.
- A wrong name, a missing browser or voice model, or the wrong folder gives one clear line instead of a stack trace.
- The starters `axes` and `states-and-arrows` are as wide as the page column, so the figure check accepts them.
- Text on a filled shape (`paper`) can be read on dark pages: its dark value is now dark. A project with its own tokens has to change `colorsDark.paper` itself; `style check` warns about it.
- `style check` also warns about pale secondary text, text below 12 px, a pure white or black page and a meaning that is too long.
- Scenes, slides and videos follow `opacity.secondaryText` when the tokens have a `shape`. The style sample shows letters that are easy to mix up.
- The tokens can say what each colour means (`meaning`) and set corners, line widths and the title card (`shape`).
- Any font: `paths.font` with its name in `font.family`.
- Real dark colours for figures and scenes: leave `page.darkFilter` out of the tokens. `brisingo site-figures` writes the light and dark files for the site.
- A figure, sim, video or deck from a template gets the project's colours, font and line widths, not only its accent. The figure templates have no text below 12 px.

**Licence**

- The code has the Mozilla Public License 2.0; it was MIT. Templates and styles are free to use for anything (`LICENSE-TEMPLATES`).

A project that does nothing keeps its look.

**Moving from visual-labs 2.0**

1. `npm uninstall visual-labs`, then `npm install --save-dev brisingo@npm:@mirloomstudios/brisingo@0.9.0`.
2. `npx brisingo update` renames the block in `AGENTS.md` and the managed files. It keeps files you edited, and lists them.
3. `git grep visual-labs` finds the rest: npm scripts, the `$schema` line in `labs.config.json`, imports, CI and your own notes.
4. `npx brisingo doctor`.

## visual-labs 2.0.0

Simulations and slide decks run in JavaScript only. Python stays for the voices and contact sheets of videos.

**Removed**

- Python decks (`deck.py`, `visuals.py`), their live code cells and the Pyodide download.
- Python simulations (`.py` files in `paths.sims`).
- `py.mjs`, `labs_config.py` and the Python package `playwright`.

**Changed**

- `slides` stops with a message on a `deck.py`. `check-figures` warns about `.py` simulations.
- `labs/slide/vendor/` is no longer used: delete it if it is there.

**Moving from 1.x**

Convert while you are still on 1.8, which runs both kinds, so you can compare.

1. Build the old deck with `npx visual-labs slides <deck> --sheets` and keep a copy of its sheets.
2. Simulations: `npx visual-labs template use sim <name>`, then move the physics of `run(params)` to `compute`, the sliders and lists of the lesson to `params`, and the drawing to `setup` and `draw`. Record the old answers first and compare them in a test. Format: `sim-lab.instructions.md`.
3. Decks: `npx visual-labs template use deck <name>`. The slides keep their fields (`title`, `scene`, `caption`, `steps`, `notes`) in `deck.mjs`. A drawing becomes a scene, a `kit.live` slide or a code cell becomes a simulation. Format: `slide-lab.instructions.md`.
4. On the website, draw a simulation with `Sim.mount` instead of loading Pyodide.
5. Delete the `.py` files, install 2.0.0 and run `npx visual-labs update`, then `npx visual-labs setup`.

## 1.8.0

- Decks in JavaScript: `deck.mjs`, with scenes, simulations that play step by step, and site figures.
- `slides --sheets` reports mistakes: errors, cut-off or overlapping text, small text, other colours, requests to the internet.
- A slider can write its own value (`format`), `Kit.arrow`, and icons on summary cards.

## 1.7.0

- Simulations in JavaScript: the runner `visual-core/sim.js`, a template, `render-sims` and checks.
- Dark colours in the tokens (`colorsDark`), and the first automated tests.
