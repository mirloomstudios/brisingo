// The rules of a sim that need no browser. Used by check-figures and render-sims.
import { basename } from 'path';

// The values to look at: the defaults, then one control at a time: a range at both ends (and in the middle when
// the default is an end), a choice at every option.
export function cases(sim) {
  const out = [{ name: 'default', values: {} }];
  for (const p of sim.params ?? []) {
    const list = p.type === 'choice'
      ? p.options.map((o) => o.value)
      : [p.min, ...(p.default === p.min || p.default === p.max ? [p.min + (p.max - p.min) / 2] : []), p.max];
    for (const v of list) if (v !== p.default) out.push({ name: `${p.id} = ${v}${p.unit ? ` ${p.unit}` : ''}`, values: { [p.id]: v } });
  }
  return out;
}

const HEX = /^#[0-9a-f]{3,8}$/i;
const isSize = (s) => Array.isArray(s) && s.length === 2 && s.every((n) => Number.isFinite(n) && n > 0);

// Problems in a result: a value that is not finite, or something that does not belong in it.
function resultIssues(v, path = 'result') {
  if (typeof v === 'number') return Number.isFinite(v) ? [] : [`${path} is ${v}`];
  if (typeof v === 'boolean') return [];
  if (typeof v === 'string') return HEX.test(v) ? [`${path} is a colour: choose colours in draw`] : [];
  if (Array.isArray(v)) return v.flatMap((x, i) => resultIssues(x, `${path}[${i}]`)).slice(0, 3);
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => resultIssues(x, `${path}.${k}`));
  return [`${path} is ${v === null ? 'null' : typeof v}: leave the key out instead`];
}

// langs: the languages the project publishes. colors: the token palette.
export function simIssues({ id, sim, Sim, file, langs, colors }) {
  const issues = [];
  if (file && basename(file, '.js') !== id) issues.push(`id "${id}" must equal the file name`);
  for (const f of ['compute', 'setup', 'draw', 'readout', 'describe']) if (typeof sim[f] !== 'function') issues.push(`${f}() is missing`);
  if (!isSize(sim.size)) issues.push('size must be [width, height]');
  if (sim.narrow !== undefined && !isSize(sim.narrow)) issues.push('narrow must be [width, height]');

  const text = (label, what) => {
    for (const l of langs) if (!(typeof label === 'object' && label ? label[l] : l === 'en' && label)) issues.push(`${what} has no "${l}" text`);
  };
  const seen = new Set();
  for (const p of sim.params ?? []) {
    const what = `param "${p.id}"`;
    if (!p.id || seen.has(p.id)) issues.push(`${what}: every param needs its own id`);
    seen.add(p.id);
    text(p.label, what);
    if (p.type === 'range') {
      if (![p.min, p.max, p.step, p.default].every(Number.isFinite)) issues.push(`${what} needs numbers for min, max, step and default`);
      else if (!(p.min < p.max && p.step > 0 && p.default >= p.min && p.default <= p.max)) issues.push(`${what}: min < max, step > 0 and a default between them`);
      else if (Math.abs((p.default - p.min) / p.step - Math.round((p.default - p.min) / p.step)) > 1e-6) issues.push(`${what}: the slider cannot stand on its default (min plus a number of steps)`);
      if (p.format) for (const l of langs) for (const v of [p.min, p.default, p.max]) if (typeof p.format(v, Sim.tr(l)) !== 'string') issues.push(`${what}: format gives no text for ${v} in "${l}"`);
    } else if (p.type === 'choice') {
      if (!p.options?.length) issues.push(`${what} has no options`);
      else if (!p.options.some((o) => o.value === p.default)) issues.push(`${what}: the default is not one of the options`);
      for (const o of p.options ?? []) text(o.label, `${what}, option "${o.value}"`);
    } else issues.push(`${what}: type must be "range" or "choice"`);
  }
  if (issues.length) return issues;

  for (const c of cases(sim)) {
    const at = `(${c.name})`;
    try {
      const values = Object.freeze(Sim.values(sim, c.values));
      const r = sim.compute(values);
      issues.push(...resultIssues(r).map((m) => `${m} ${at}`));
      if (JSON.stringify(r) !== JSON.stringify(sim.compute(values))) issues.push(`compute gives another result the second time ${at}`);
      for (const l of langs) {
        const tr = Sim.tr(l);
        if (!sim.describe(r, tr)?.trim()) issues.push(`describe is empty in "${l}" ${at}`);
        for (const item of sim.readout(r, tr)) {
          if (typeof item.label !== 'string' || typeof item.value !== 'string' || !item.label || !item.value) issues.push(`readout needs a label and a value as text in "${l}" ${at}`);
          if (item.color !== undefined && !(item.color in colors)) issues.push(`readout colour "${item.color}" is not a token name ${at}`);
        }
      }
    } catch (e) {
      issues.push(`${e.message} ${at}`);
    }
  }
  return [...new Set(issues)];
}

export const languages = (paths) => (Object.keys(paths.lessons ?? {}).length ? Object.keys(paths.lessons) : ['en']);
