// Loads sims in Node, without a page: for the checker, the sheets and a project's own tests.
//   import { loadSims } from 'brisingo/sim/load.mjs';
//   const { SIMS, Sim } = loadSims(['static/sims/pendulum.js']);
//   Sim.compute(SIMS.pendulum, { length: 2 });
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const CORE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'visual-core');
export const CORE_FILES = ['engine.js', 'kit.js', 'sim.js'].map((f) => join(CORE, f));

// wrap: each file gets a scope of its own, as in a deck, where two scene files may use the same names.
export function loadSims(files, { wrap = false } = {}) {
  const window = vm.createContext({ console });
  window.window = window;
  const run = (file, inside) => {
    const source = readFileSync(file, 'utf8');
    vm.runInContext(inside ? `(function () {${source}\n})();` : source, window, { filename: file });
  };
  CORE_FILES.forEach((file) => run(file));
  const ids = {}; // file -> the sims it defines
  for (const file of files) {
    const before = new Set(Object.keys(window.SIMS));
    run(file, wrap);
    ids[file] = Object.keys(window.SIMS).filter((id) => !before.has(id));
  }
  return { SIMS: window.SIMS, SCENES: window.SCENES, Sim: window.Sim, Kit: window.Kit, V: window.V, ids };
}
