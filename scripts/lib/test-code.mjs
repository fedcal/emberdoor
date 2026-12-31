/**
 * The part of a test file that a run executes (ROADMAP §2.2). Node standard library only.
 *
 *   liveCode(text)   the text with its comments, titles and skipped tests blanked; '' when no test is left
 *
 * Skipped is what never runs on any machine: test.skip, test.todo, or `skip:` or `todo:` with true or a sentence. A
 * condition, such as `skip: process.platform === 'win32'`, runs somewhere, so it stays. What it cannot see: a test that
 * calls t.skip() in its body, and a name kept in a constant that only a skipped test uses.
 */

const fill = (s, by) => s.replace(/[^\n]/g, by);
const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|in|of|void|delete|await|yield))\s*$/;
const CALL = /(?<![\w$.])(?:test|it|describe|suite)(?:\s*\.\s*(\w+))?\s*\(/g;
const ALWAYS = /^(?:true\b|(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`[^`$]*`)\s*[,}])/;

/** The end of a string, a regular expression or a piece of a template that starts at `i`. */
function endOf(src, i, close) {
  let inClass = false;
  for (let k = i + 1; k < src.length; k += 1) {
    const c = src[k];
    if (c === '\\') k += 1;
    else if (close === '`' && c === '$' && src[k + 1] === '{') return k + 2;
    else if (c === '\n' && close !== '`') return k;
    else if (close === '/' && c === '[') inClass = true;
    else if (close === '/' && c === ']') inClass = false;
    else if (c === close && !inClass) return k + 1;
  }
  return src.length;
}

/** `code` has no comments. `mask` has no strings either, so that its brackets are those of the program. */
function scan(src) {
  let code = '';
  let mask = '';
  const braces = []; // those still open: '$' is the hole of a template
  const take = (end, asCode, asMask) => { const s = src.slice(code.length, end); code += asCode(s); mask += asMask(s); };
  const same = (s) => s;
  const literal = (i, close) => {
    const end = endOf(src, i, close);
    take(end, same, (s) => fill(s, '_'));
    if (close === '`' && src.slice(end - 2, end) === '${') braces.push('$');
  };
  while (code.length < src.length) {
    const i = code.length;
    const c = src[i];
    const two = src.slice(i, i + 2);
    if (two === '//' || two === '/*') {
      const found = src.indexOf(two === '//' ? '\n' : '*/', i + 2);
      const end = found < 0 ? src.length : found + (two === '//' ? 0 : 2);
      take(end, (s) => fill(s, ' '), (s) => fill(s, ' '));
    } else if (["'", '"', '`'].includes(c) || (c === '/' && BEFORE_REGEX.test(mask.slice(-40)))) literal(i, c);
    else if (c === '}' && braces.pop() === '$') literal(i, '`');
    else {
      if (c === '{') braces.push('{');
      take(i + 1, same, same);
    }
  }
  return { code, mask };
}

/** A call whose bracket opens at `from`: where it ends, and where its first argument does (null with only one). */
function callAt(mask, from) {
  let depth = 0;
  let first = null;
  for (let k = from; k < mask.length; k += 1) {
    if ('([{'.includes(mask[k])) depth += 1;
    else if (')]}'.includes(mask[k])) { depth -= 1; if (depth === 0) return { end: k + 1, first }; }
    else if (mask[k] === ',' && depth === 1) first ??= k;
  }
  return { end: mask.length, first };
}

/** The options of a call stand before its function. */
function alwaysSkipped(code, mask, from, end) {
  const [head] = mask.slice(from, end).split(/=>|\bfunction\b/);
  return [...head.matchAll(/\b(?:skip|todo)\s*:\s*/g)].some((m) => ALWAYS.test(code.slice(from + m.index + m[0].length, end)));
}

export function liveCode(text) {
  const { code, mask } = scan(text);
  const skipped = [];
  const titles = [];
  let live = 0;
  for (const m of mask.matchAll(CALL)) {
    if (skipped.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const from = m.index + m[0].length - 1;
    const { end, first } = callAt(mask, from);
    if (['skip', 'todo'].includes(m[1]) || alwaysSkipped(code, mask, from, end)) skipped.push([m.index, end]);
    else {
      if (first !== null) titles.push([from + 1, first]);
      live += /^(?:test|it)/.test(m[0]) ? 1 : 0;
    }
  }
  return live ? [...skipped, ...titles].reduce((s, [a, b]) => s.slice(0, a) + fill(s.slice(a, b), ' ') + s.slice(b), code) : '';
}
