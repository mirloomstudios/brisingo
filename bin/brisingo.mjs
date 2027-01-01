#!/usr/bin/env node
// Brisingo: one entry point for every lab command. Run it from the project folder (the one with labs.config.json).
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const TOOL = dirname(dirname(fileURLToPath(import.meta.url)));
const VERSION = JSON.parse(readFileSync(join(TOOL, 'package.json'), 'utf8')).version;

const NODE = {
  'check-figures': 'figure/check.mjs',
  'render-figures': 'figure/render-svg.mjs',
  'site-figures': 'figure/site-figures.mjs',
  'translate-figures': 'figure/translate.mjs',
  'render-scenes': 'figure/render-scenes.mjs',
  'video-scenes': 'figure/video-scenes.mjs',
  'render-sims': 'sim/sheets.mjs',
  slides: 'slide/build.mjs',
  style: 'figure/style-sample.mjs',
  video: 'video/build.mjs',
  setup: 'setup.mjs',
};
const MANAGE = ['init', 'guide', 'agent-files', 'doctor', 'voices', 'sync-assets', 'update', 'template'];

const HELP = `Brisingo ${VERSION}

Project
  init [--brand B] [--voice V] [--style S] [--work DIR] [--agents-line]   create labs.config.json and the project files
  guide [topic]                               the instructions for an agent, filled in for this project; without a topic: the list
  agent-files add | remove [--force]          keep copies of the instructions in the project (also: init --agent-files), or take them out
  setup [--check] [--models]                  install the venv and Python packages; check node_modules and the browser. --models: the voices too
  doctor                                      check config, setup, assets and agent files (changes nothing)
  voices [--set V] [--rate R] [--try V]       list the Kokoro voices, choose one, or hear one
  template [list|use|eject|add] ...           start a figure, sim, video or deck from a template; keep and change your own templates
  sync-assets [--check]                       copy the visual core into the project (paths.visualCore)
  update [--force] [--check]                  refresh the assets after an upgrade, and the copies of the instructions if there are any

Labs
  style                                       style sample of the tokens (palette, text, strokes), light and dark
  style list | use <name> | check             the ready-made styles; start from one; check the rules of yours
  style try [name ...]                        one picture to judge a style by: figures, slides and a sim; or styles side by side
  check-figures [file ...]                    the rules of figures, sims and the pages that show them
  render-figures [name ...]                   SVG figure sheets, finds text that is cut off or on a line
  translate-figures [--words] [name ...]      make <name>_nl.svg from the figure and its list of words; --words makes that list
  site-figures [--check]                      write each figure for the site, light and dark, with the font inside
  render-scenes [name ...]                    scene sheets
  video-scenes                                generate site scenes from video scenes
  render-sims [name ...] [--open]             sim sheets, and a page to try each sim by hand
  slides <deck> [--open] [--sheets]           build a slide deck
  video <name> [--sheets|--stills|--draft|--captions]  build a narrated video (subtitles as a switchable track)
`;

const [cmd, ...rest] = process.argv.slice(2);
const run = (args) => process.exit(spawnSync(process.execPath, args, { stdio: 'inherit' }).status ?? 1);

if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') console.log(HELP);
else if (cmd === '--version' || cmd === '-v' || cmd === 'version') console.log(VERSION);
else if (cmd === 'style' && ['list', 'use', 'check'].includes(rest[0])) run([join(TOOL, 'manage.mjs'), cmd, ...rest]);
else if (cmd === 'style' && rest[0] === 'try') run([join(TOOL, 'figure', 'style-try.mjs'), ...rest.slice(1)]);
else if (NODE[cmd]) run([join(TOOL, NODE[cmd]), ...rest]);
else if (MANAGE.includes(cmd)) run([join(TOOL, 'manage.mjs'), cmd, ...rest]);
else { console.error(`Unknown command: ${cmd}\n\n${HELP}`); process.exit(1); }
