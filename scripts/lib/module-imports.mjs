/**
 * validate-assets gate: every static import between two modules of this repository finds its file and its names.
 *
 * A merge can join, with no conflict, a file that no longer exports a name with one that still imports it. The
 * program then ends before its first line, with exit 1: the exit of a check that found something. The text is read
 * and nothing is run.
 *
 * Not seen: `import()` and paths made at run time, `space.name` after `import * as space`, the names of a module
 * that is not `.mjs`, and packages. Folders called `fixtures` hold broken files on purpose and are not read.
 * Returns the drift-gate shape of scripts/validate-assets.mjs: { status, errors, unmeasured }.
 */
import fs from 'node:fs';
import path from 'node:path';

import { tokenize } from '../../plugins/emberdoor-graph/lib/lex.mjs';

const FOLDERS = ['plugins', 'scripts', 'site/scripts', 'desktop', 'evals'];
const LEFT_OUT = new Set(['node_modules', 'fixtures', 'dist', '.git']);
const DECLARED = new Set(['const', 'let', 'var']);
const OPEN = new Set(['{', '(', '[']);
const CLOSE = new Set(['}', ')', ']']);

/** `{ a, b as c }` opening at `k`: the pairs [name there, name here], and the place after it. */
function clause(tk, k) {
  const pairs = [];
  let j = k + 1;
  let words = [];
  const close = () => { if (words.length) pairs.push([words[0], words.at(-1)]); words = []; };
  for (; j < tk.length && tk[j].v !== '}'; j += 1) { if (tk[j].t === 'punct' && tk[j].v === ',') close(); else words.push(tk[j].v); }
  close();
  return { pairs, end: j + 1 };
}

/** The names a declaration gives, from the token after `const`. A pattern gives every word in it: too many, never too few. */
function declared(tk, k) {
  const names = [];
  let depth = 0;
  let naming = true; // before the `=` of this declarator
  for (let j = k; j < tk.length; j += 1) {
    const { t, v } = tk[j];
    if (t === 'punct' && OPEN.has(v)) depth += 1;
    else if (t === 'punct' && CLOSE.has(v)) depth -= 1;
    else if (depth === 0 && t === 'punct' && v === ';') break;
    else if (depth === 0 && t === 'id' && j > k && (v === 'export' || v === 'import')) break;
    else if (depth === 0 && t === 'punct' && v === '=') naming = false;
    else if (depth === 0 && t === 'punct' && v === ',') naming = true;
    else if (naming && t === 'id') names.push(v);
  }
  return names;
}

/**
 * What one module asks for and gives: `{ imports: [{ from, line, names }], names, stars }`, or `{ error }`.
 * `stars` are the modules whose names it gives on with `export *`.
 */
export function readModule(text) {
  const { tokens: tk, error } = tokenize(text);
  if (error) return { error };
  const imports = [];
  const names = new Set();
  const stars = [];
  const is = (k, v) => tk[k]?.t !== 'str' && tk[k]?.v === v;
  const ask = (k, wanted) => { if (is(k, 'from') && tk[k + 1]?.t === 'str') imports.push({ from: tk[k + 1].v, line: tk[k + 1].line, names: wanted }); };

  const importAt = (k) => {
    if (tk[k + 1]?.t === 'str') { imports.push({ from: tk[k + 1].v, line: tk[k].line, names: [] }); return; }
    if (is(k + 1, '(') || is(k + 1, '.')) return;
    const wanted = [];
    let j = k + 1;
    if (tk[j]?.t === 'id') { wanted.push('default'); j += is(j + 1, ',') ? 2 : 1; }
    if (is(j, '*')) j += 3;
    else if (is(j, '{')) { const c = clause(tk, j); wanted.push(...c.pairs.map(([there]) => there)); j = c.end; }
    ask(j, wanted);
  };
  const exportAt = (k) => {
    let j = k + 1;
    if (is(j, '*')) {
      if (is(j + 1, 'as')) { names.add(tk[j + 2]?.v); ask(j + 3, []); } else { ask(j + 1, []); if (tk[j + 2]?.t === 'str') stars.push(tk[j + 2].v); }
    } else if (is(j, '{')) {
      const c = clause(tk, j);
      for (const [, here] of c.pairs) names.add(here);
      ask(c.end, c.pairs.map(([there]) => there));
    } else if (is(j, 'default')) names.add('default');
    else if (DECLARED.has(tk[j]?.v)) for (const n of declared(tk, j + 1)) names.add(n);
    else {
      if (is(j, 'async')) j += 1;
      j += is(j + 1, '*') ? 2 : 1; // past `function`, `function *` or `class`
      names.add(tk[j]?.v);
    }
  };

  let depth = 0;
  tk.forEach(({ t, v }, k) => {
    if (t === 'punct' && OPEN.has(v)) depth += 1;
    else if (t === 'punct' && CLOSE.has(v)) depth -= 1;
    else if (t === 'id' && depth === 0 && !is(k - 1, '.')) { if (v === 'import') importAt(k); else if (v === 'export') exportAt(k); }
  });
  return { imports, names, stars };
}

const isRelative = (from) => /^\.\.?\//.test(from);
/** Pages whose server gives them the folder on the right under the address on the left. */
const SERVED = [['plugins/emberdoor-office/page/lib/', 'plugins/emberdoor-office/lib/']];
export function targetOf(file, from) {
  const at = path.posix.join(path.posix.dirname(file), from.replace(/[?#].*$/, ''));
  const [asked, real] = SERVED.find(([address]) => at.startsWith(address)) ?? ['', ''];
  return real + at.slice(asked.length);
}

function walk(root, rel, out) {
  if (!fs.existsSync(path.join(root, rel))) return out;
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const at = `${rel}/${e.name}`;
    if (e.isDirectory()) { if (!LEFT_OUT.has(e.name)) walk(root, at, out); } else if (e.isFile() && e.name.endsWith('.mjs')) out.push(at);
  }
  return out;
}

export function checkModuleImports({ root }) {
  const errors = [];
  const unmeasured = [];
  const files = FOLDERS.flatMap((dir) => walk(root, dir, []));
  const modules = new Map();
  for (const file of files) {
    const read = readModule(fs.readFileSync(path.join(root, file), 'utf8'));
    if (read.error) unmeasured.push(`the imports of ${file}: ${read.error}`); else modules.set(file, read);
  }
  /** Does this module give the name? True also when nobody can say: it passes on a package or a file not read here. */
  const gives = (file, name, seen = new Set()) => {
    const m = modules.get(file);
    if (!m) return true;
    if (seen.has(file)) return false;
    seen.add(file);
    return m.names.has(name) || (name !== 'default' && m.stars.some((from) => !isRelative(from) || gives(targetOf(file, from), name, seen)));
  };
  let checked = 0;
  for (const [file, { imports }] of modules) {
    for (const { from, line, names } of imports.filter((i) => isRelative(i.from))) {
      const target = targetOf(file, from);
      checked += 1;
      if (!modules.has(target) && !fs.existsSync(path.join(root, target))) errors.push(`${file}:${line} imports ${target}, which does not exist`);
      else for (const name of names.filter((n) => !gives(target, n))) errors.push(`${file}:${line} imports "${name}" from ${target}, which does not export it: the program would end with exit 1 before its first line`);
    }
  }
  if (!checked) unmeasured.push('no import between two modules was found');
  return { status: errors.length ? 'drift' : unmeasured.length ? 'unmeasured' : 'clean', errors, unmeasured, importsChecked: checked, filesScanned: files.length };
}
