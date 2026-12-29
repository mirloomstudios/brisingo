// A small reader for the SVG files of the figure lab: enough for the rules that need no browser.
// It gives the elements in the order of the file, each with its attributes, parent, text and place in the file.

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITY[e] ?? m;
  return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
});

export function elements(svg) {
  const out = [];
  let open = null;
  for (const { 0: token, index } of svg.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[?!][^>]*>|<\/[^>]+>|<[^\s/>]+(?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?>|[^<]+/g)) {
    if (/^<[?!](?!\[CDATA)/.test(token)) continue;
    if (token.startsWith('</')) { if (open) open.close = index; open = open?.parent ?? null; continue; }
    if (token[0] !== '<' || token.startsWith('<![CDATA[')) {
      const text = token[0] === '<' ? token.slice(9, -3) : decode(token);
      for (let e = open; e; e = e.parent) e.text += text;
      continue;
    }
    const e = { tag: token.match(/^<([^\s/>]+)/)[1], attrs: {}, parent: open, text: '', start: index, inner: index + token.length, close: index + token.length };
    for (const [, name, , a, b] of token.matchAll(/\s([^\s=>/]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) e.attrs[name] = decode(a ?? b);
    out.push(e);
    if (!token.endsWith('/>')) open = e;
  }
  return out;
}

export const inside = (e, tag) => { for (let p = e.parent; p; p = p.parent) if (p.tag === tag) return true; return false; };
export const words = (s) => s.replace(/\s+/g, ' ').trim();
