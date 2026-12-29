// Shared by the lab tools: the Python of the labs venv (<work>/.venv), or python from PATH when the venv is missing.
// Create the venv and fetch everything else with `npx brisingo setup`.
import { existsSync } from 'fs';
import { join } from 'path';
import { WORK } from './config.mjs';

export const venvDir = join(WORK, '.venv');

export const venvPython = () =>
  [join(venvDir, 'Scripts', 'python.exe'), join(venvDir, 'bin', 'python')].find(existsSync);

export function labsPython() {
  const venv = venvPython();
  if (!venv) console.warn(`${venvDir} not found, using python from PATH. Run: npx brisingo setup`);
  return venv || 'python';
}
