/**
 * Which file of the tree a name in a source file means. Every function answers `{ file }`,
 * `{ package }` or `{ reason }`: when more than one file, or none, could be meant there is no edge,
 * and the reason is counted.
 */
import path from 'node:path';
import { builtinModules } from 'node:module';
import { matchesAny } from './glob.mjs';

/** Raised when a rule below changes: what an earlier build resolved is then not taken over (lib/incremental.mjs). */
export const RESOLVER = '2';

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
 * What a tree is asked for besides its files: every folder, the roots of projects, and every path without its last endings, in one
 * case. An import whose file is not there, while something of nearly that name is, may still load it.
 */
export function shapeOf(files) {
  const folders = new Set(['.']);
  const stems = new Set();
  const svelte = new Set(); // projects where `$lib` is src/lib
  const python = new Set(); // where a Python project keeps its packages
  for (const f of files) {
    for (let d = path.posix.dirname(f); !folders.has(d); d = path.posix.dirname(d)) { folders.add(d); stems.add(d.toLowerCase()); }
    const from = f.lastIndexOf('/') + 1;
    const low = f.toLowerCase();
    stems.add(low);
    if (/^svelte\.config\.[cm]?[jt]s$/.test(low.slice(from))) svelte.add(path.posix.dirname(f));
    if (/^(?:pyproject\.toml|setup\.py|setup\.cfg)$/.test(low.slice(from))) for (const d of [path.posix.dirname(f), join(path.posix.dirname(f), 'src')]) python.add(d);
    for (let dot = low.indexOf('.', from + 1); dot !== -1; dot = low.indexOf('.', dot + 1)) stems.add(low.slice(0, dot));
  }
  return { folders, stems, svelte, python: [...python] };
}

const notThere = (base, shape) => ({ reason: shape.stems.has(base.toLowerCase()) || base === '.' ? 'similar-name' : 'missing', base });

/** The file a path names, tried in the order the importer's language resolves it. */
export function findFile(from, base, files) {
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
  const hit = findFile(from, base, files);
  if (main === undefined || (hit !== null && !hit.startsWith(base === '.' ? 'index.' : `${base}/index.`))) return hit;
  const target = join(base, main);
  return target === null ? null : findFile(from, target, files);
}

/** The entry of a package of this tree, or one of its files; null when it is not one certain file. */
function inPackage(from, pkg, sub, files) {
  if (sub && pkg.subpaths) {
    const hits = new Set((pkg.subpaths.find(([k]) => k === sub)?.[1] ?? []).map((t) => join(pkg.dir, t)).filter((t) => t !== null && files.has(t)));
    return hits.size === 1 ? [...hits][0] : null;
  }
  if (sub) {
    const base = join(pkg.dir, sub);
    return base === null ? null : findFile(from, base, files);
  }
  const hits = new Set(pkg.main.map((target) => join(pkg.dir, target)).filter((t) => t !== null).map((t) => findFile(from, t, files)).filter(Boolean));
  if (hits.size === 1) return [...hits][0];
  return pkg.main.length ? null : findFile(from, pkg.dir, files);
}

/** `graph.aliases`: the longest prefix the person mapped, as a root-relative path, or null. */
function aliased(specifier, aliases) {
  const prefix = Object.keys(aliases).filter((p) => specifier.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  return prefix === undefined ? null : join('.', `${aliases[prefix]}${specifier.slice(prefix.length)}`);
}

/** The settings a file is compiled with: of the nearest tsconfig.json or jsconfig.json, and what it extends. */
function settingsFor(from, configs) {
  const dir = upwards(path.posix.dirname(from)).find((d) => configs.has(join(d, 'tsconfig.json')) || configs.has(join(d, 'jsconfig.json')));
  if (dir === undefined) return {};
  const out = {};
  const todo = [['tsconfig.json', 'jsconfig.json'].map((n) => join(dir, n)).find((f) => configs.has(f))];
  for (let i = 0; i < todo.length && i < 8; i += 1) {
    const c = configs.get(todo[i]);
    if (!c) continue;
    const at = path.posix.dirname(todo[i]);
    if (c.baseUrl !== null) out.base ??= join(at, c.baseUrl);
    if (c.paths !== null && !out.paths) { out.paths = c.paths; out.near = c.baseUrl === null ? at : join(at, c.baseUrl); }
    for (const e of c.extends) if (e.startsWith('.')) todo.push(join(at, e.endsWith('.json') ? e : `${e}.json`));
  }
  return out;
}

/** A name mapped by `$lib` of SvelteKit or by `paths` and `baseUrl` of TypeScript, when a file is there; else null. */
function configured(from, specifier, files, known, shape) {
  const at = (base, target) => { const to = base === null || base === undefined ? null : join(base, target); return to === null ? null : pickRelative(from, to, files, known); };
  if (/^\$lib(?:\/|$)/.test(specifier)) {
    const project = upwards(path.posix.dirname(from)).find((d) => shape.svelte.has(d));
    return project === undefined ? null : at(project, `src/lib${specifier.slice(4)}`);
  }
  if (!known.configs?.size || /^(?:\/|node:)/.test(specifier)) return null;
  const { base, paths = [], near = base } = settingsFor(from, known.configs);
  const best = paths.map(([pattern, targets]) => {
    const [head, tail] = pattern.split('*');
    if (tail === undefined) return pattern === specifier ? { rank: Infinity, targets, star: '' } : null;
    return specifier.length >= head.length + tail.length && specifier.startsWith(head) && specifier.endsWith(tail)
      ? { rank: head.length, targets, star: specifier.slice(head.length, specifier.length - tail.length) } : null;
  }).filter(Boolean).sort((a, b) => b.rank - a.rank)[0];
  for (const t of best?.targets ?? []) { const hit = at(near, t.replace('*', () => best.star)); if (hit) return hit; }
  return BUILTINS.has(specifier) ? null : at(base, specifier);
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
  const set = configured(from, specifier, files, known, shape);
  if (set !== null) return { file: set };
  if (specifier.startsWith('/') || specifier.startsWith('#') || specifier.startsWith('$') || specifier.startsWith('@/') || specifier.startsWith('~')) return { reason: 'alias' };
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
  const configs = new Map(records.filter((r) => r.config).map((r) => [r.path, r.config]));
  const found = records.filter((r) => r.extractor === 'json-manifest' && !r.config && !r.path.endsWith('.claude-plugin/plugin.json'));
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
  // A dependency on a folder, or on a package by another name, is that package under the name the manifest gives it.
  const byDir = new Map(found.map((r) => [path.posix.dirname(r.path), { dir: path.posix.dirname(r.path), member: true, main: r.main ?? [], subpaths: r.subpaths ?? null }]));
  const linked = found.flatMap((r) => (r.dependencies ?? []).map((d) => {
    const dir = d.folder ? join(path.posix.dirname(r.path), d.folder) : local.get(d.as)?.length === 1 ? local.get(d.as)[0].dir : null;
    return { name: d.name, to: byDir.get(dir) };
  })).filter((d) => d.to);
  for (const { name, to } of linked) local.set(name, [...(local.get(name) ?? []).filter((p) => p.dir !== to.dir), to]);
  const mains = new Map(found.filter((r) => typeof r.folderMain === 'string').map((r) => [path.posix.dirname(r.path), r.folderMain]));
  return { local, mains, configs, declared: new Set(found.flatMap((r) => (r.dependencies ?? []).map((d) => d.name))) };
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
export function resolvePython(from, { level, module, names }, files, { folders, python } = shapeOf(files)) {
  if (level === 0 && module === '__main__') return []; // the program that is running, not a file
  const steps = module === '' ? [] : module.split('.');
  const above = upwards(path.posix.dirname(from));
  if (level > above.length) return [{ reason: 'outside-root' }];
  const near = level > 0 ? [above[level - 1]] : [...new Set(above.flatMap((d) => [d, join(d, 'src')]))]
    // Only where the first step is: a statement may name thousands of modules.
    .filter((b) => folders.has(join(b, steps[0])) || moduleFile(join(b, steps[0]), files) !== null);
  // Else another package of the monorepo, when one project alone has it in a folder of that name.
  const whole = steps.join('/');
  const holds = (b) => moduleFile(join(b, whole), files) !== null || (names ?? []).some((n) => n !== '*' && moduleFile(join(b, `${whole}/${n}`), files) !== null);
  const bases = level > 0 || near.some(holds) ? near : python.filter((b) => b !== null && folders.has(join(b, steps[0])) && holds(b));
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
  const whole = parts.join('/');
  for (let n = parts.length, end = whole.length; n >= 2; end -= parts[n - 1].length + 1, n -= 1) {
    const named = index.byName.get(`${parts[n - 1]}.java`);
    if (!named) continue;
    const name = `${whole.slice(0, end)}.java`;
    const hits = named.filter((f) => endsAt(f, name));
    if (hits.length) return hits.length === 1 && (n === parts.length || /^\p{Lu}/u.test(parts[n - 1])) ? { file: hits[0] } : { reason: 'ambiguous' };
  }
  return { reason: 'not-in-tree' };
}
