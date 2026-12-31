// Which of the known ways to open a connection a source text uses (ROADMAP M89). The ways are one closed
// list, `ways` in data/records-inventory.json; nothing here names one. It reads names, it does not follow
// values: a name put together from pieces, or an import whose address is computed, is not seen.

const BEFORE_REGEX = /(?:^|[(,=:[!&|?{};+\-*%~^>]|\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield))$/;

/** The text with comments, strings and regular expressions blanked; the code inside `${…}` stays. */
export function codeOf(text) {
  let out = '';
  const templates = []; // how many braces are open in each `${…}` around this place
  const skipTo = (from, end) => { let i = from; while (i < text.length && text[i] !== '\n' && text[i] !== end) i += text[i] === '\\' ? 2 : 1; return i; };
  let i = 0;
  const template = () => { // from inside a template to its end, or to the next `${`
    while (i < text.length) {
      if (text[i] === '\\') { i += 2; continue; }
      if (text[i] === '`') { i += 1; out += '`'; return; }
      if (text[i] === '$' && text[i + 1] === '{') { i += 2; out += '${'; templates.push(0); return; }
      if (text[i] === '\n') out += '\n';
      i += 1;
    }
  };
  while (i < text.length) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    if (two === '//') { const end = text.indexOf('\n', i); i = end < 0 ? text.length : end; continue; }
    if (two === '/*') { const end = text.indexOf('*/', i + 2); i = end < 0 ? text.length : end + 2; out += ' '; continue; }
    if (c === '"' || c === "'") { i = skipTo(i + 1, c); if (text[i] === c) i += 1; out += `${c}${c}`; continue; }
    if (c === '`') { i += 1; out += '`'; template(); continue; }
    if (c === '/' && BEFORE_REGEX.test(out.slice(-12).trimEnd())) {
      let k = i + 1;
      let inClass = false;
      while (k < text.length && text[k] !== '\n' && (inClass || text[k] !== '/')) { if (text[k] === '\\') k += 1; else if (text[k] === '[') inClass = true; else if (text[k] === ']') inClass = false; k += 1; }
      if (text[k] === '/') { i = k + 1; out += '/ /'; continue; }
    }
    if (templates.length && c === '{') templates[templates.length - 1] += 1;
    if (templates.length && c === '}') {
      if (templates.at(-1) === 0) { templates.pop(); i += 1; out += '}'; template(); continue; }
      templates[templates.length - 1] -= 1;
    }
    out += c;
    i += 1;
  }
  return out;
}

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const Q = '[\'"`]';

/** Is `name` loaded, in any spelling, and is it more than the functions of it that open nothing? */
export function loads(text, name, pure = []) {
  const own = literal(name);
  const spelled = `(?:node:)?${own}`;
  const forms = [
    new RegExp(`\\b(?:import|export)\\s*([^'"\`;]*?)\\bfrom\\s*${Q}${spelled}${Q}`, 'g'),
    new RegExp(`\\bimport\\s*${Q}${spelled}${Q}()`, 'g'),
    new RegExp(`\\b(?:import|require|getBuiltinModule|createRequire\\([^)]*\\))\\s*\\(\\s*${Q}${spelled}${Q}()`, 'g'),
    new RegExp(`\\w\\s*\\(\\s*${Q}node:${own}${Q}()`, 'g'), // `load('node:net')`, whatever `load` is
  ];
  return forms.some((re) => [...text.matchAll(re)].some(([, names]) => {
    const list = /^\s*\{([^}]*)\}\s*$/.exec(names ?? '')?.[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    return !list || !list.every((n) => pure.includes(n));
  }));
}

/**
 * The names of the ways this text uses, sorted.
 * @param {{modules: string[], pure: Record<string, string[]>, globals: string[], electron: string[]}} ways
 * @param {{electron?: boolean}} at  is it a file of the desktop application?
 */
export function waysIn(text, ways, { electron = false } = {}) {
  const code = codeOf(text);
  const found = ways.modules.filter((m) => loads(text, m, ways.pure[m] ?? []));
  for (const name of ways.globals) {
    const n = literal(name);
    const holder = '\\b(?:globalThis|window|self|global|navigator)\\s*(?:\\?\\.)?\\s*';
    if (new RegExp(`(?<![\\w$.#])${n}\\b(?!-)|(?<=\\.\\.\\.)${n}\\b|${holder}\\.?\\s*${n}\\b`).test(code)
      || new RegExp(`${holder}\\[\\s*${Q}${n}${Q}`).test(text)) found.push(name);
  }
  if (electron) for (const name of ways.electron) if (new RegExp(`(?<![\\w$-])${literal(name)}\\b(?!-)`).test(code)) found.push(`electron.${name}`);
  return [...new Set(found)].sort();
}
