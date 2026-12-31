// Emberdoor: what in a stylesheet works against a small screen. Apache-2.0. Node >= 22, no dependency.
//
// Works on declarations with their line, from extractDeclarations(css, { lines: true }).

const MAX = /max-(device-)?width|width\s*<=?|(?<![\w-])\d[\w.]*\s*>=?\s*width/;
const MIN = /min-(device-)?width|width\s*>=?|(?<![\w-])\d[\w.]*\s*<=?\s*width/;
const EDGE = ['top', 'bottom'];
const plain = (d) => d.conditions.every((c) => c.startsWith('@supports'));

/** How many different width queries start from the small side and from the large one, and how many ask the container. */
export function countQueries(declarations) {
  const all = [...new Set(declarations.flatMap((d) => d.conditions))];
  const page = all.filter((c) => !c.startsWith('@'));
  const only = (re, other) => page.filter((c) => re.test(c) && !other.test(c)).length;
  return { min: only(MIN, MAX), max: only(MAX, MIN), both: page.filter((c) => MIN.test(c) && MAX.test(c)).length, container: all.filter((c) => c.startsWith('@container')).length };
}

/** A rule for every width that a later query for small widths takes back. */
export function undoneBases(declarations) {
  const out = [];
  for (const [i, d] of declarations.entries()) {
    if (d.name.startsWith('--') || !d.conditions.some((c) => !c.startsWith('@') && MAX.test(c) && !MIN.test(c))) continue;
    const base = declarations.slice(0, i).findLast((b) => b.selector === d.selector && b.name === d.name && b.conditions.length === 0);
    if (base && base.value !== d.value) out.push({ line: base.line, rule: 'base-undone', text: `${base.selector} { ${base.name}: ${base.value} } is undone for small screens on line ${d.line}: write the small value here and add the large one in a min-width query` });
  }
  return out;
}

/** Full heights in `vh`: on a phone that is the window without the bars of the browser, so the end is under them. */
export function fullHeights(declarations) {
  return declarations.filter((d) => /^(min-)?(height|block-size)$/.test(d.name) && /(?<![\w.])100vh\b/i.test(d.value))
    .filter((d) => !declarations.some((o) => o !== d && o.selector === d.selector && o.name === d.name && /(?<![\w.])100[sd]vh\b/i.test(o.value)))
    .map((d) => ({ line: d.line, rule: 'full-height', text: `${d.selector} { ${d.name}: ${d.value} }: on a phone 100vh is taller than what is seen while the bars of the browser show. Add ${d.name}: ${d.value.replace(/100vh/i, '100dvh')} after it, or 100svh` }));
}

const zero = (v) => /^0(px|rem|em|%)?$/.test(v?.trim() ?? '');

/** Bars fixed to the top or bottom edge that do not keep clear of a notch or of the home bar. */
export function edgeBars(declarations) {
  const out = [];
  for (const selector of new Set(declarations.filter((d) => d.name === 'position' && /^(fixed|sticky)$/.test(d.value.trim()) && plain(d)).map((d) => d.selector))) {
    const own = declarations.filter((d) => d.selector === selector);
    const of = (name) => own.filter((d) => d.name === name && plain(d)).at(-1);
    const inset = of('inset')?.value.trim().split(/\s+/);
    const sides = inset ? { top: inset[0], bottom: inset[2] ?? inset[0] } : {};
    const touching = EDGE.filter((side) => zero(of(side)?.value ?? of(`inset-block-${side === 'top' ? 'start' : 'end'}`)?.value ?? sides[side]));
    if (touching.length === 2) continue; // a layer over the whole window, not a bar
    for (const side of touching) if (!own.some((d) => d.value.includes(`safe-area-inset-${side}`))) out.push({ line: own.find((d) => d.name === 'position').line, rule: 'safe-area', side, text: `${selector} is fixed to the ${side} edge and does not use env(safe-area-inset-${side}): add it to the padding. The inset is zero without viewport-fit=cover in the viewport tag` });
  }
  return out;
}
