/**
 * The same as lib/resolve.mjs for Python and Java, with the same rule: certain is a closed list.
 *
 * Python: a relative import; an absolute one whose first name is a regular package or a module, and none of the standard
 * library, in the importer's own source root, when that root is the top of the tree or of a project. The source root is the
 * first folder above the importer that is not a package. In any other folder without __init__.py it would be right only
 * for a file run as a script from there: in a web service that folder is a package imported from higher up. Java: a class file at the place its package says, in the
 * importer's own source root, or in src/main/java of the same module asked from src/<other>/java.
 */
import fs from 'node:fs';
import path from 'node:path';
import { join, possible, shapeOf, upwards } from './resolve.mjs';

// Python takes the folder before the file of the same name.
const moduleFile = (base, files) => (base === null ? null : ['/__init__.py', '.py', '/__init__.pyi', '.pyi'].map((e) => base + e).find((f) => files.has(f)) ?? null);
const isPackage = (dir, files) => files.has(join(dir, '__init__.py'));

/**
 * Names of the standard library (data/python-stdlib.json): the interpreter may hold the module before any file of a
 * project is looked at, and in a folder that is no root it finds its own first.
 */
const STANDARD = new Set(JSON.parse(fs.readFileSync(new URL('../data/python-stdlib.json', import.meta.url), 'utf8')).names.flatMap((row) => row.split(' ')));

/**
 * The files one Python import statement names, one record for each: the module, and every package Python loads on the
 * way to it. Outside the importer's source root a name is looked for in the folders above it, their `src` and the
 * packages of the projects of the tree. Whether those are on the module path only the run says: such a file is possible.
 */
export function resolvePython(from, { level, module, names }, files, { folders, python } = shapeOf(files)) {
  if (level === 0 && module === '__main__') return []; // the program that is running, not a file
  const steps = module === '' ? [] : module.split('.');
  const above = upwards(path.posix.dirname(from));
  if (level > above.length) return [{ reason: 'outside-root' }];
  const own = level > 0 ? above[level - 1] : above.find((d) => !isPackage(d, files)) ?? null;
  const startsIn = (b) => folders.has(join(b, steps[0])) || moduleFile(join(b, steps[0]), files) !== null;
  // Only where the first step is: a statement may name thousands of modules.
  const near = level > 0 ? [own] : [...new Set(above.flatMap((d) => [d, join(d, 'src')]))].filter(startsIn);
  const projects = level > 0 ? [] : python.filter((b) => b !== null && !near.includes(b) && startsIn(b));
  const proven = (b) => level > 0 || (b === own && (b === '.' || python.includes(b)) && !STANDARD.has(steps[0]) && (steps.length === 1 ? moduleFile(join(b, steps[0]), files) !== null : isPackage(join(b, steps[0]), files)));

  /** The module `parts` with the packages on the way to it, in folder `b`; [] when it is not there. */
  const filesOf = (b, parts) => {
    const last = parts.length ? moduleFile(join(b, parts.join('/')), files) : ['__init__.py', '__init__.pyi'].map((f) => join(b, f)).find((f) => files.has(f)) ?? null;
    if (last === null) return [];
    const onTheWay = steps.map((_, i) => moduleFile(join(b, steps.slice(0, i + 1).join('/')), files)).filter((f) => /\/__init__\.pyi?$/.test(f ?? ''));
    return [...onTheWay, last].filter((f) => f !== from);
  };
  const one = (parts) => {
    const at = (bases) => bases.map((b) => [b, filesOf(b, parts)]).filter(([b]) => moduleFile(join(b, parts.join('/') || '.'), files) !== null || (!parts.length && isPackage(b, files)));
    let hits = at(near);
    if (!hits.length) hits = at(projects);
    if (!hits.length) return null;
    // Python looks in the root of a package, not inside it, unless the file is run as a script.
    const outside = level > 0 ? hits : hits.filter(([b]) => !isPackage(b, files));
    if (outside.length === 1 && proven(outside[0][0])) return outside[0][1].map((file) => ({ file }));
    const all = (outside.length ? outside : hits).flatMap(([, f]) => f);
    return all.length ? [possible(all, STANDARD.has(steps[0]) ? 'unless Python loads its own module of that name' : 'in a folder that may not be on the module path')] : [];
  };
  const distinct = (all) => [...new Map(all.map((x) => [x.file ?? `?${x.reason}${(x.files ?? []).join('\0')}`, x])).values()];
  const lost = [{ reason: level > 0 ? 'missing' : 'not-in-tree' }];
  if (names === null) return distinct(one(steps) ?? lost);
  // `from a import b`: b is a module of the package a, or a name the file of a defines.
  const subs = names.map((n) => (n === '*' ? null : one([...steps, n])));
  const out = subs.filter(Boolean).flat();
  return distinct(subs.some((s) => s === null) || !names.length ? [...out, ...(one(steps) ?? lost)] : out);
}

/** Java files by file name, so that one import is one lookup, with the length of the longest path of each name. */
export function javaIndex(files) {
  const byName = new Map();
  const folders = new Set();
  for (const f of files) {
    if (!f.endsWith('.java')) continue;
    const base = path.posix.basename(f);
    const same = byName.get(base) ?? { paths: [], longest: 0 };
    byName.set(base, { paths: same.paths, longest: Math.max(same.longest, f.length) });
    same.paths.push(f);
    folders.add(path.posix.dirname(f));
  }
  return { byName, folders: [...folders] };
}

const endsAt = (whole, end) => whole === end || whole.endsWith(`/${end}`);
/** What comes before `end` in `whole`, `.` for nothing; null when it does not end there. */
const rootOf = (whole, end) => (whole === end ? '.' : whole.endsWith(`/${end}`) ? whole.slice(0, -end.length - 1) : null);

/**
 * The file a Java import names, by the folder-is-the-package convention. Null for the platform's own
 * `java.` names, which no project holds. `home` is the package the importer declares.
 */
export function resolveJava(from, { name, isStatic }, home, index) {
  if (name.startsWith('java.')) return null;
  const star = name.endsWith('.*');
  const parts = (star ? name.slice(0, -2) : name).split('.');
  if (isStatic && !star) parts.pop();
  if (star && !isStatic && index.folders.some((f) => endsAt(f, parts.join('/')))) return { reason: 'wildcard' };
  // A nested class is written after its outer class: `a.b.Outer.Inner` is in `a/b/Outer.java`. A shorter name with
  // no capital is a package by convention, so a file called like it proves nothing. No name has one part only:
  // Java cannot import from the unnamed package.
  const whole = parts.join('/');
  for (let n = parts.length, end = whole.length; n >= 2; end -= parts[n - 1].length + 1, n -= 1) {
    const called = index.byName.get(`${parts[n - 1]}.java`);
    // A path does not end with a longer one: else a long name asks every file of that name once for each of its parts.
    if (!called || called.longest < end + '.java'.length) continue;
    const file = `${whole.slice(0, end)}.java`;
    const hits = called.paths.filter((f) => endsAt(f, file));
    if (!hits.length) continue;
    if (n < parts.length && !/^\p{Lu}/u.test(parts[n - 1])) return { reason: 'ambiguous' };
    const own = home === null ? null : rootOf(path.posix.dirname(from), home.replaceAll('.', '/'));
    const main = own === null ? null : /^(.*\/)?src\/[^/]+\/java$/.exec(own);
    const at = (root) => (root === null ? undefined : hits.find((f) => rootOf(f, file) === root));
    const sure = at(own) ?? at(main ? `${main[1] ?? ''}src/main/java` : null);
    return sure ? { file: sure } : possible(hits, 'in another source root');
  }
  return { reason: 'not-in-tree' };
}
