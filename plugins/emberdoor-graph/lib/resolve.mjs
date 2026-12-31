/**
 * Which file of the tree a name in a source file means. Every function answers `{ file }`,
 * `{ package }` or `{ reason }`: when more than one file, or none, could be meant there is no edge,
 * and the reason is counted.
 */
import path from 'node:path';
import { builtinModules } from 'node:module';
import { matchesAny } from './glob.mjs';

/** Raised when a rule below changes: what an earlier build resolved is then not taken over (lib/incremental.mjs). */
export const RESOLVER = '1';

const BUILTINS = new Set(builtinModules);
const JS_FIRST = ['.js', '.mjs', '.cjs', '.jsx', '.json', '.ts', '.tsx', '.mts', '.cts', '.d.ts'];
const TS_FIRST = ['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
export const PACKAGE = /^((?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9_][A-Za-z0-9._-]*)(?:\/(.*))?$/;

/** Root-relative POSIX path of `target` seen from `dir`, or null when it leaves the root. */
export function join(dir, target) {
  const joined = path.posix.normalize(dir === '.' ? target : `${dir}/${target}`);
  return joined === '..' || joined.startsWith('../') || joined.startsWith('/') ? null : joined.replace(/\/$/, '');
}

/** `text` up to the first of `marks`. By search, since a `.*$` over a hostile specifier is quadratic. */
const before = (text, marks) => { const at = text.search(marks); return at === -1 ? text : text.slice(0, at); };

/**
 * What a tree is asked for besides its files: every folder, and every path without its last endings, in one
 * case. An import whose file is not there, while something of nearly that name is, may still load it.
 */
export function shapeOf(files) {
  const folders = new Set(['.']);
  const stems = new Set();
  for (const f of files) {
    for (let d = path.posix.dirname(f); !folders.has(d); d = path.posix.dirname(d)) { folders.add(d); stems.add(d.toLowerCase()); }
    const from = f.lastIndexOf('/') + 1;
    const low = f.toLowerCase();
    stems.add(low);
    for (let dot = low.indexOf('.', from + 1); dot !== -1; dot = low.indexOf('.', dot + 1)) stems.add(low.slice(0, dot));
  }
  return { folders, stems };
}

const notThere = (base, shape) => ({ reason: shape.stems.has(base.toLowerCase()) || base === '.' ? 'similar-name' : 'missing', base });

/** The file a path names, tried in the order the importer's language resolves it. */
function pick(from, base, files) {
  const order = /\.(?:[cm]?ts|tsx)$/i.test(from) ? TS_FIRST : JS_FIRST;
  const at = base === '.' ? '' : `${base}/`;
  const tries = [base, ...order.map((e) => base + e), ...order.map((e) => `${at}index${e}`)];
  const swapped = /\.([cm]?)js(x?)$/.exec(base); // TypeScript writes `./x.js` for `x.ts`
  if (swapped) tries.push(base.replace(/\.[cm]?jsx?$/, `.${swapped[1]}ts`), base.replace(/\.[cm]?jsx?$/, '.tsx'));
  return tries.find((t) => files.has(t)) ?? null;
}

/** The same for a relative path, where a folder is first asked for the main file its package.json names. */
function pickRelative(from, base, files, known) {
  const main = known.mains?.get(base);
  const hit = pick(from, base, files);
  if (main === undefined || (hit !== null && !hit.startsWith(base === '.' ? 'index.' : `${base}/index.`))) return hit;
  const target = join(base, main);
  return target === null ? null : pick(from, target, files);
}

/** The entry of a package of this tree, or one of its files; null when it is not one certain file. */
function inPackage(from, pkg, sub, files) {
  if (sub && pkg.subpaths) {
    const hits = new Set((pkg.subpaths.find(([k]) => k === sub)?.[1] ?? []).map((t) => join(pkg.dir, t)).filter((t) => t !== null && files.has(t)));
    return hits.size === 1 ? [...hits][0] : null;
  }
  if (sub) {
    const base = join(pkg.dir, sub);
    return base === null ? null : pick(from, base, files);
  }
  const hits = new Set(pkg.main.map((target) => join(pkg.dir, target)).filter((t) => t !== null).map((t) => pick(from, t, files)).filter(Boolean));
  if (hits.size === 1) return [...hits][0];
  return pkg.main.length ? null : pick(from, pkg.dir, files);
}

/** `graph.aliases`: the longest prefix the person mapped, as a root-relative path, or null. */
function aliased(specifier, aliases) {
  const prefix = Object.keys(aliases).filter((p) => specifier.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  return prefix === undefined ? null : join('.', `${aliases[prefix]}${specifier.slice(prefix.length)}`);
}

/**
 * `known` holds what the manifests of the tree say: `local`, packages by name, and `declared`, the
 * names some manifest depends on.
 */
export function resolveSpecifier(from, specifier, files, known = { local: new Map(), declared: new Set() }, aliases = {}, shape = shapeOf(files)) {
  if (specifier === null) return { reason: 'computed' };
  if (specifier === '') return { reason: 'invalid' };
  if (specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')) {
    const base = join(path.posix.dirname(from), before(specifier, /[?#]/));
    if (base === null) return { reason: 'outside-root' };
    const hit = pickRelative(from, base, files, known);
    return hit ? { file: hit } : notThere(base, shape);
  }
  const mapped = aliased(specifier, aliases);
  if (mapped !== null) {
    const hit = pickRelative(from, mapped, files, known);
    return hit ? { file: hit } : notThere(mapped, shape);
  }
  if (specifier.startsWith('/') || specifier.startsWith('#') || specifier.startsWith('@/') || specifier.startsWith('~')) return { reason: 'alias' };
  if (/^node:[a-z_/]+$/.test(specifier)) return { package: specifier };
  if (/^[A-Za-z][A-Za-z0-9+.-]+:/.test(specifier)) return { reason: 'url' };
  const m = PACKAGE.exec(specifier);
  if (!m || m[1].length > 214) return { reason: 'invalid' };
  const [, name, sub] = m;
  if (BUILTINS.has(name)) return { package: name };
  const local = known.local.get(name);
  if (local) {
    const hit = local.length === 1 && local[0].member ? inPackage(from, local[0], sub, files) : null;
    return hit ? { file: hit } : { reason: 'workspace' };
  }
  return known.declared.has(name) ? { package: name } : { reason: 'undeclared' };
}

/** Packages of the tree by name, whether a workspace lists them, and every declared dependency. */
export function manifests(records) {
  const found = records.filter((r) => r.extractor === 'json-manifest' && !r.path.endsWith('.claude-plugin/plugin.json'));
  const members = found.flatMap((r) => (r.workspaces ?? []).map((glob) => ({ dir: path.posix.dirname(r.path), glob })));
  const local = new Map();
  for (const r of found) {
    if (!r.name) continue;
    const dir = path.posix.dirname(r.path);
    const member = members.some((w) => {
      const rel = w.dir === '.' ? dir : dir.startsWith(`${w.dir}/`) ? dir.slice(w.dir.length + 1) : null;
      return rel !== null && matchesAny([w.glob.replace(/^\.\//, '').replace(/\/$/, '')], rel);
    });
    local.set(r.name, [...(local.get(r.name) ?? []), { dir, member, main: r.main ?? [], subpaths: r.subpaths ?? null }]);
  }
  const mains = new Map(found.filter((r) => typeof r.folderMain === 'string').map((r) => [path.posix.dirname(r.path), r.folderMain]));
  return { local, mains, declared: new Set(found.flatMap((r) => (r.dependencies ?? []).map((d) => d.name))) };
}

/** A path written in a document or a workflow: an existing file, root-relative or relative to it. */
export function resolveLink(from, target, files) {
  let t = before(target, /[#?]/).replace(/:\d+(?:-\d+)?$/, '');
  try { t = decodeURIComponent(t); } catch { /* not percent-encoded */ }
  if (!t || /^[A-Za-z][A-Za-z0-9+.-]+:/.test(t) || t.startsWith('/') || t.startsWith('~')) return null;
  return [join(path.posix.dirname(from), t), join('.', t)].find((p) => p !== null && p !== from && files.has(p)) ?? null;
}

/** The folder and every folder above it, `.` last. */
function upwards(dir) {
  const out = [];
  for (let d = dir; d !== '.'; d = path.posix.dirname(d)) out.push(d);
  return [...out, '.'];
}

const moduleFile = (base, files) => (base === null ? null : ['.py', '/__init__.py', '.pyi', '/__init__.pyi'].map((e) => base + e).find((f) => files.has(f)) ?? null);
const isPackage = (dir, files) => files.has(join(dir, '__init__.py'));

/**
 * The files one Python import statement names, each `{ file }` or `{ reason }`: the module, and every package
 * Python loads on the way to it. A relative import has one place to be. An absolute one is looked for in the
 * folders above the importer and their `src`, which is where a project keeps its packages. Two places that both
 * have it are `ambiguous`, and so is a name found only inside a package: Python does not look there, so
 * `import logging` beside `app/logging.py` means the library.
 */
export function resolvePython(from, { level, module, names }, files, folders = shapeOf(files).folders) {
  if (level === 0 && module === '__main__') return []; // the program that is running, not a file
  const steps = module === '' ? [] : module.split('.');
  const above = upwards(path.posix.dirname(from));
  if (level > above.length) return [{ reason: 'outside-root' }];
  const bases = level > 0 ? [above[level - 1]] : [...new Set(above.flatMap((d) => [d, join(d, 'src')]))]
    // Only where the first step is: a statement may name thousands of modules.
    .filter((b) => folders.has(join(b, steps[0])) || moduleFile(join(b, steps[0]), files) !== null);
  /** The places that have this module, as `[base, file]`. */
  const at = (parts) => (parts.length
    ? bases.map((b) => [b, moduleFile(join(b, parts.join('/')), files)])
    : [[bases[0], ['__init__.py', '__init__.pyi'].map((f) => join(bases[0], f)).find((f) => files.has(f)) ?? null]]
  ).filter(([, f]) => f !== null);
  const one = (hits) => {
    if (!hits.length) return [{ reason: level > 0 ? 'missing' : 'not-in-tree' }];
    const outside = level > 0 ? hits : hits.filter(([b]) => !isPackage(b, files));
    if (outside.length !== 1) return [{ reason: 'ambiguous' }];
    const [[base, file]] = outside;
    const onTheWay = steps.map((_, i) => moduleFile(join(base, steps.slice(0, i + 1).join('/')), files)).filter((f) => /\/__init__\.pyi?$/.test(f ?? ''));
    return [...onTheWay, file].filter((f) => f !== from).map((f) => ({ file: f }));
  };
  const distinct = (all) => [...new Map(all.map((x) => [x.file ?? `?${x.reason}`, x])).values()];
  if (names === null) return distinct(one(at(steps)));
  // `from a import b`: b is a module of the package a, or a name the file of a defines.
  const subs = names.map((n) => (n === '*' ? [] : at([...steps, n])));
  const out = subs.filter((hits) => hits.length).flatMap(one);
  return distinct(subs.some((hits) => !hits.length) || !names.length ? [...out, ...one(at(steps))] : out);
}

/** Java files by file name, so that one import is one lookup. */
export function javaIndex(files) {
  const byName = new Map();
  const folders = new Set();
  for (const f of files) {
    if (!f.endsWith('.java')) continue;
    const base = path.posix.basename(f);
    byName.set(base, [...(byName.get(base) ?? []), f]);
    folders.add(path.posix.dirname(f));
  }
  return { byName, folders: [...folders] };
}

const endsAt = (whole, end) => whole === end || whole.endsWith(`/${end}`);

/**
 * The file a Java import names, by the folder-is-the-package convention. Null for the platform's own
 * `java.` names, which no project holds.
 */
export function resolveJava({ name, isStatic }, index) {
  if (name.startsWith('java.')) return null;
  const star = name.endsWith('.*');
  const parts = (star ? name.slice(0, -2) : name).split('.');
  if (isStatic && !star) parts.pop();
  if (star && !isStatic && index.folders.some((f) => endsAt(f, parts.join('/')))) return { reason: 'wildcard' };
  // A nested class is written after its outer class: `a.b.Outer.Inner` is in `a/b/Outer.java`. A shorter name with
  // no capital is a package by convention, so a file called like it proves nothing. No name has one part only:
  // Java cannot import from the unnamed package.
  for (let n = parts.length; n >= 2; n -= 1) {
    const hits = (index.byName.get(`${parts[n - 1]}.java`) ?? []).filter((f) => endsAt(f, `${parts.slice(0, n).join('/')}.java`));
    if (hits.length) return hits.length === 1 && (n === parts.length || /^\p{Lu}/u.test(parts[n - 1])) ? { file: hits[0] } : { reason: 'ambiguous' };
  }
  return { reason: 'not-in-tree' };
}
