// The ready-made styles, and the rules of a style (visual-tokens.json) for `brisingo style check`.
import { existsSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';

// A style is a folder with a visual-tokens.json, and its font (.woff2) with the licence (.txt) when that is not Inter.
const STYLES = fileURLToPath(new URL('styles', import.meta.url));
export const styleNames = () => readdirSync(STYLES, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
export const styleFolder = (name) => [...(styleNames().includes(name) ? [join(STYLES, name)] : []), resolve(name)].find((d) => existsSync(join(d, 'visual-tokens.json')));
export const styleFont = (folder) => { const f = readdirSync(folder).find((n) => n.endsWith('.woff2')); return f && join(folder, f); };

const HEX = /^#[0-9a-f]{6}$/i;
const NEEDED = ['ink', 'accent', 'warm', 'cool']; // the shared drawing kit uses these
export const TITLES = ['dots', 'rule', 'frame'];

// What the visual core reads as window.STYLE: the shape, and how strong secondary text is. A look without shape keeps the defaults.
export const shapeOf = (t) => (t.shape ? { ...t.shape, ...(t.opacity?.secondaryText ? { soft: t.opacity.secondaryText } : {}) } : {});

const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const light = (hex) => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (a, b, part) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('');
const short = (c) => (Math.floor(c * 10) / 10).toFixed(1);

// How far apart two colours look (OKLab), also for people with red-green colour blindness (Machado 2009, full strength).
const EYES = {
  'most people': [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  'people who see little green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  'people who see little red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
};
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const seen = (hex, eye) => { const c = linear(hex); return oklab(eye.map((row) => Math.max(0, row.reduce((sum, k, i) => sum + k * c[i], 0)))); };
export const distance = (a, b, eye = 'most people') => Math.hypot(...seen(a, EYES[eye]).map((v, i) => v - seen(b, EYES[eye])[i]));

// Returns { errors, warnings, rows }: rows has the contrast of every colour, light and dark.
export function checkStyle(t) {
  const errors = [], warnings = [], rows = [];
  const sets = [['light', t.colors, t.page?.lightBackground], ['dark', t.colorsDark, t.page?.darkBackground]];
  for (const name of NEEDED) if (!t.colors?.[name]) errors.push(`colors needs "${name}": the drawing kit uses it`);
  if (t.ink !== t.colors?.ink) errors.push('ink and colors.ink must be the same');
  if (!t.colorsDark) errors.push('no colorsDark: every colour needs a value for dark pages');
  for (const name of new Set([...Object.keys(t.colors ?? {}), ...Object.keys(t.colorsDark ?? {})])) {
    if (!t.colors?.[name] || (t.colorsDark && !t.colorsDark[name])) errors.push(`"${name}" must be in colors and in colorsDark`);
  }
  for (const [mode, colors, page] of sets) {
    if (!colors) continue;
    if (!HEX.test(page ?? '')) { errors.push(`page.${mode}Background must be a colour such as #fafaf7`); continue; }
    const bad = Object.entries(colors).filter(([, hex]) => !HEX.test(hex));
    bad.forEach(([name, hex]) => errors.push(`${mode} ${name} "${hex}" must be a colour such as #1f5fbf`));
    if (bad.length) continue;
    const drawn = Object.entries(colors).filter(([name]) => name !== 'paper');
    for (const [name, hex] of drawn) {
      const c = contrast(hex, page);
      rows.push({ mode, name, hex, contrast: c });
      const text = `${mode} ${name} ${hex} has a contrast of ${short(c)} on the page`;
      if (c < 3 || (name === 'ink' && c < 4.5)) errors.push(`${text}: ${name === 'ink' ? 'text needs 4.5' : 'lines need 3'}`);
      else if (c < 4.5) warnings.push(`${text}: enough for lines, not for text (4.5)`);
    }
    if (/^#(000000|ffffff)$/i.test(page)) warnings.push(`page.${mode}Background is pure ${light(page) ? 'white' : 'black'}: a hint of colour is easier on the eyes`);
    const faint = drawn.filter(([, hex]) => colors.paper && contrast(colors.paper, hex) < 4.5).map(([name, hex]) => `${name} (${short(contrast(colors.paper, hex))})`);
    if (faint.length) warnings.push(`${mode} paper ${colors.paper} is hard to read on a shape filled with ${faint.join(', ')}: text needs 4.5`);
    const soft = t.opacity?.secondaryText;
    if (soft && colors.ink && contrast(over(colors.ink, page, soft), page) < 4.5) warnings.push(`${mode} secondary text has a contrast of ${short(contrast(over(colors.ink, page, soft), page))} on the page: raise opacity.secondaryText (text needs 4.5)`);
    drawn.forEach(([a, x], i) => drawn.slice(i + 1).forEach(([b, y]) => {
      const [eye, d] = Object.keys(EYES).map((e) => [e, distance(x, y, e)]).sort((p, q) => p[1] - q[1])[0];
      if (d < 0.06) (NEEDED.includes(a) && NEEDED.includes(b) ? errors : warnings).push(`${mode} ${a} and ${b} look alike to ${eye}: change one, mostly its lightness`);
    }));
  }
  const silent = Object.keys(t.colors ?? {}).filter((name) => !t.meaning?.[name]);
  if (silent.length) warnings.push(`meaning does not say what these colours mean: ${silent.join(', ')}`);
  const long = Object.entries(t.meaning ?? {}).filter(([, m]) => m.length > 64).map(([name]) => name);
  if (long.length) warnings.push(`meaning is too long for the sample (64 letters): ${long.join(', ')}`);
  const tiny = Object.entries(t.font?.size ?? {}).filter(([, v]) => Math.min(...[v].flat()) < 12).map(([name]) => name);
  if (tiny.length) warnings.push(`font.size has text below 12 px: ${tiny.join(', ')}`);
  const { corner, line, title } = t.shape ?? {};
  if (corner !== undefined && !(corner >= 0 && corner <= 40)) errors.push('shape.corner must be from 0 to 40');
  if (line !== undefined && !(line >= 0.5 && line <= 2)) errors.push('shape.line must be from 0.5 to 2');
  if (title !== undefined && !TITLES.includes(title)) errors.push(`shape.title must be one of ${TITLES.join(', ')}`);
  return { errors, warnings, rows };
}
