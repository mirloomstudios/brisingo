---
name: style
description: Set up Brisingo in a project, or make, change or check the look of its visuals: colours, dark colours, font, corners, line widths and title card. Use when the user wants to start with Brisingo, set up the Brisingo look, or restyle the visuals.
---

# Brisingo style

The instructions come from the Brisingo package in the project, so they fit its version, paths and style.

1. Find the folder with `labs.config.json`: the project root or a folder below it. Run every command from there. If there is none, see "Not set up yet".
2. Run these two commands, read all of their output and follow it. Run `labs` only once per session.

   ```
   npx --no-install brisingo guide labs
   npx --no-install brisingo guide style
   ```

   If your tool cuts long output off, write it to a temporary file and read that.
3. Look at the pictures that the review command makes before you call the work done.

## Not set up yet

- **No `labs.config.json`:** ask the user before you add Brisingo to the project, and ask for the brand name. Then run:

  ```
  npm install --save-dev brisingo
  npx brisingo init --brand "<name>" --voice bm_george
  npx brisingo setup
  ```

  `setup` downloads about 350 MB for the voices of videos. Without videos, use `npx brisingo setup --no-models`. Then set up the look: `npx brisingo guide style`.
- **The config is there, but `brisingo` is not found:** the packages are not installed. Run `npm install`.
- **`Unknown command: guide`:** the project has a Brisingo older than 0.11.0. Offer to update it: `npm install --save-dev brisingo@latest`, then `npx brisingo update`. If the user does not want that, follow the Brisingo block in `AGENTS.md` and the files it names.
