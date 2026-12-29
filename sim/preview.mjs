// One self-contained page to try a sim by hand: its controls, languages, both themes and a frame you can make narrow.
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { CORE_FILES } from './load.mjs';

const script = (s) => `<script>${s.replace(/<\/script/gi, '<\\/script')}</script>`;

// KaTeX with its fonts inlined, for a sim that writes equations with S.eq.
export function katex(project, source) {
  const dir = join(project, 'node_modules', 'katex', 'dist');
  if (!/\beq\(/.test(source) || !existsSync(dir)) return { css: '', js: '' };
  const css = readFileSync(join(dir, 'katex.min.css'), 'utf8').replace(
    /src:url\(fonts\/([\w-]+\.woff2)\) format\("woff2"\)[^;}]*/g,
    (_, f) => `src:url(data:font/woff2;base64,${readFileSync(join(dir, 'fonts', f)).toString('base64')}) format("woff2")`,
  );
  return { css, js: readFileSync(join(dir, 'katex.min.js'), 'utf8') };
}

export function preview({ id, source, tokens, langs, font, tex }) {
  const data = { id, langs, light: tokens.colors, dark: tokens.colorsDark ?? tokens.colors };
  return `<!DOCTYPE html>
<html lang="${langs[0]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${id}</title>
<style>
  @font-face { font-family: 'Inter Variable'; font-weight: 100 900; src: url(data:font/woff2;base64,${font}) format('woff2'); }
  :root { --bg: ${tokens.page.lightBackground}; --ink: ${data.light.ink}; --accent: ${data.light.accent}; color-scheme: light; }
  :root[data-theme=dark] { --bg: ${tokens.page.darkBackground}; --ink: ${data.dark.ink}; --accent: ${data.dark.accent}; color-scheme: dark; }
  body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--ink); font: 16px/1.5 'Inter Variable', sans-serif; }
  main { max-width: 760px; margin: auto; }
  h1 { margin: 0; font-size: 20px; }
  header, .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; }
  header h1 { flex: 1; }
  #frame { resize: horizontal; overflow: hidden; max-width: 100%; margin: 16px 0; padding-bottom: 12px; border-bottom: 1px solid color-mix(in srgb, var(--ink) 25%, transparent); }
  .controls label { display: flex; flex-wrap: wrap; max-width: 100%; align-items: center; gap: 10px; }
  input[type=range] { width: 200px; accent-color: var(--accent); }
  button, select { min-height: 36px; padding: 4px 12px; font: inherit; }
  dl { display: flex; flex-wrap: wrap; gap: 12px 32px; margin: 20px 0 0; }
  dt { font-size: 14px; font-weight: 600; }
  dd { margin: 0; font-variant-numeric: tabular-nums; }
  .say, .hint { font-size: 14px; opacity: .75; }
${tex.css}</style></head><body><main>
<header><h1>${id}</h1><button id="lang"${langs.length > 1 ? '' : ' hidden'}></button><button id="theme">Light / dark</button><button id="reset">Reset</button></header>
<div id="frame"></div><div class="controls"></div><dl></dl><p class="say" aria-live="polite"></p>
<p class="hint">Drag the lower right corner of the drawing to see it narrow.</p>
</main>
${tex.js && script(tex.js)}
${CORE_FILES.map((f) => script(readFileSync(f, 'utf8'))).join('\n')}
${script(source)}
${script(`(${client.toString()})(${JSON.stringify(data)});`)}
</body></html>`;
}

/* global document, matchMedia, SIMS, Sim */
function client({ id, langs, light, dark }) {
  const $ = (q) => document.querySelector(q);
  const root = document.documentElement;
  const sim = SIMS[id];
  let lang = langs[0], handle;
  root.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const colors = () => (root.dataset.theme === 'dark' ? dark : light);
  const el = (tag, props, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
  const show = ({ readout, description }) => {
    $('dl').replaceChildren(...readout.map((r) => { const dt = el('dt', {}, r.label); if (r.color) dt.style.color = colors()[r.color]; return el('div', {}, dt, el('dd', {}, r.value)); }));
    $('.say').textContent = description;
  };
  const start = (values) => {
    handle?.destroy();
    root.lang = lang;
    handle = Sim.mount($('#frame'), id, { lang, colors: colors(), values });
    const tr = Sim.tr(lang), now = handle.state().values;
    $('.controls').replaceChildren(...sim.params.map((p) => {
      if (p.type === 'choice') {
        const select = el('select', {}, ...p.options.map((o) => el('option', { value: o.value, selected: o.value === now[p.id] }, tr(o.label))));
        select.oninput = () => show(handle.set({ [p.id]: p.options[select.selectedIndex].value }));
        return el('label', {}, tr(p.label), select);
      }
      const write = (v) => Sim.format(p, v, tr);
      const out = el('output', {}, write(now[p.id]));
      const range = el('input', { type: 'range', min: p.min, max: p.max, step: p.step });
      range.value = now[p.id];
      range.oninput = () => { out.value = write(Number(range.value)); show(handle.set({ [p.id]: range.value })); };
      return el('label', {}, tr(p.label), range, out);
    }));
    $('#lang').textContent = langs[(langs.indexOf(lang) + 1) % langs.length].toUpperCase();
    show(handle.state());
  };
  $('#lang').onclick = () => { lang = langs[(langs.indexOf(lang) + 1) % langs.length]; start(handle.state().values); };
  $('#theme').onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; handle.setColors(colors()); show(handle.state()); };
  $('#reset').onclick = () => start({});
  start({});
}
