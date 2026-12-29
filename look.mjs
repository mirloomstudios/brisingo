// The look of the project (paths.tokens) for the tools that draw.
// Two ways to show a figure or a scene on a dark page:
//   page.darkFilter   a CSS filter over the light drawing, for sites that already work that way;
//   no darkFilter     the colours of colorsDark, chosen by hand. `site-figures` writes such figures for the site.
import { readFileSync } from 'fs';
import { extname } from 'path';
import { paths } from './config.mjs';
import { shapeOf } from './style.mjs';

export const tokens = JSON.parse(readFileSync(paths.tokens, 'utf8'));
export const { lightBackground, darkBackground } = tokens.page;
export const darkFilter = tokens.page.darkFilter || '';
export const colorsDark = tokens.colorsDark ?? tokens.colors;

// Corners, lines and the title card, read by the visual core (V.shape). Load it before kit.js.
export const STYLE_JS = `window.STYLE = ${JSON.stringify(shapeOf(tokens))};`;

const fontData = () => `data:font/${extname(paths.font).slice(1)};base64,${readFileSync(paths.font).toString('base64')}`;
export const fontFamily = tokens.font.family.split(',')[0].trim().replace(/^['"]|['"]$/g, '');
export const fontFallback = tokens.font.family.split(',').slice(1).join(',').trim() || 'sans-serif';
// After the project's font, in the pages of the tools (they call it 'Inter Variable', whatever file it is).
export const uiFallback = fontFallback === 'sans-serif' ? "'Segoe UI', 'Segoe UI Symbol', sans-serif" : fontFallback;
export const fontFace = (name) => `@font-face { font-family: '${name}'; font-weight: 100 900; src: url(${fontData()}); }`;

// The figure in the dark colours: every colour of the palette becomes the one with the same name.
const swap = new Map(Object.entries(tokens.colors).map(([name, hex]) => [hex.toLowerCase(), colorsDark[name]]));
export const darkSvg = (svg) => svg.replace(/#[0-9a-f]{6}\b/gi, (hex) => swap.get(hex.toLowerCase()) ?? hex);
