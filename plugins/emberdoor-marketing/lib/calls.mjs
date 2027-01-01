// Where JavaScript is code, where it is a comment and where it is text inside quotes. Not a parser:
// a quote ends at the end of its line, so an apostrophe in a page's text spoils one line at most.

import { withoutComments } from './comments.mjs';

/** { code: comments blanked, bare: comments and the content of strings blanked }, offsets unchanged. */
export function scan(source) {
  const code = [...source];
  const bare = [...source];
  let quote = '';
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quote) {
      if (c === '\\') { bare[i] = ' '; if (i + 1 < source.length) bare[i + 1] = ' '; i += 1; }
      else if (c === quote || (c === '\n' && quote !== '`')) quote = '';
      else if (c !== '\n') bare[i] = ' ';
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '/' && source[i + 1] !== '/' && source[i + 1] !== '*' && /(^|[(=,:;!&|?{}[\n]|return)[ \t]*$/.test(source.slice(Math.max(0, i - 12), i))) {
      // A regular expression: what it holds is not code, and a quote in it opens nothing.
      let set = false;
      for (i += 1; i < source.length && source[i] !== '\n' && (set || source[i] !== '/'); i += 1) {
        if (source[i] === '\\') { bare[i] = ' '; i += 1; } else if (source[i] === '[') set = true; else if (source[i] === ']') set = false;
        if (i < source.length) bare[i] = ' ';
      }
    }
    else if (c === '/' && (source[i + 1] === '/' || source[i + 1] === '*')) {
      const block = source[i + 1] === '*';
      const found = source.indexOf(block ? '*/' : '\n', i + 2);
      const end = found < 0 ? source.length : found + (block ? 2 : 0);
      for (; i < end; i += 1) if (source[i] !== '\n') { code[i] = ' '; bare[i] = ' '; }
      i -= 1;
    }
  }
  return { code: code.join(''), bare: bare.join('') };
}

/** The pieces of a file that hold code: all of a script; of a page, its scripts and event attributes. */
export function sources(file, text) {
  if (!/\.(html?|vue|svelte|astro)$/i.test(file)) return [scan(text)];
  const page = withoutComments(text);
  const scripts = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => scan(m[1]));
  const rest = page.replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, ' ');
  const inline = /\.html?$/i.test(file) ? [...rest.matchAll(/\son\w+\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2]) : [rest];
  return [...scripts, ...inline.map((t) => ({ code: t, bare: t }))];
}

/** Every property name of the object literal that opens at `from`, at any depth. */
export function keys({ code, bare }, from) {
  const out = [];
  const stack = [];
  for (let i = from; i < bare.length; i += 1) {
    const c = bare[i];
    if ('{[('.includes(c)) stack.push(c);
    else if ('}])'.includes(c)) stack.pop();
    if (!stack.length) break;
    if (stack.at(-1) !== '{' || (c !== '{' && c !== ',' && c !== '}')) continue;
    if (c === '}') continue;
    const key = /^\s*(?:(['"])([\w$.-]+)\1|([A-Za-z_$][\w$]*))\s*(?=[:,}(])/.exec(code.slice(i + 1));
    if (key) out.push(key[2] ?? key[3]);
  }
  return out;
}
