/**
 * Which file of the tree a name in a source file means. The answer is one of
 *
 *   { file }                              certain: it becomes an edge, `[matched]`
 *   { package }                           a package that is not in the tree, by name
 *   { reason: 'possible', files, why }    it may be one of these files: shown and counted, never an edge
 *   { reason }                            nothing found, or nothing to look for
 *
 * CERTAIN IS A CLOSED LIST. For JavaScript and TypeScript: a relative path, and a prefix of `graph.aliases`, when one
 * file alone fits it; `paths` and `baseUrl` of the nearest tsconfig when it extends and references nothing; a package of
 * the tree that the importer's own package.json declares by folder or as `workspace:`; a name in the `imports` of that
 * package.json that maps to one file. Python and Java: lib/resolve-langs.mjs. Whatever else finds a file is possible. A
 * new form goes there too, unless nothing outside the files read can change what it means.
 */
import path from 'node:path';
import { builtinModules } from 'node:module';

/** Raised when a rule below changes: what an earlier build resolved is then not taken over (lib/incremental.mjs). */
export const RESOLVER = '4';

const BUILTINS = new Set(builtinModules);
const JS_FIRST = ['.js', '.mjs', '.cjs', '.jsx', '.json', '.ts', '.tsx', '.mts', '.cts', '.d.ts'];
const TS_FIRST = ['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
export const PACKAGE = /^((?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9_][A-Za-z0-9._-]*)(?:\/(.*))?$/;

/** Root-relative POSIX path of `target` seen from `dir`, or null when it leaves the root. */
export function join(dir, target) {
  const joined = path.posix.normalize(dir === '.' ? target : `${dir}/${target}`);
  return joined === '..' || joined.startsWith('../') || joined.startsWith('/') ? null : joined.replace(/\/$/, '');
}

/** The folder and every folder above it, `.` last. */
export function upwards(dir) {
  const out = [];
  for (let d = dir; d !== '.'; d = path.posix.dirname(d)) out.push(d);
  return [...out, '.'];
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
export const possible = (files, why) => ({ reason: 'possible', files: [...new Set(files)], why });
const isTs = (f) => /\.(?:[cm]?ts|tsx)$/i.test(f);

const PLATFORM = /\.(?:ios|android|native|web|windows|macos)(?=\.(?:[cm]?[jt]sx?|json)$)/;
const byTree = new WeakMap();
/** `Button.ios.tsx`, `Button.android.tsx`: a bundler of React Native takes them for `./Button`, by the platform it builds for. */
function forPlatforms(prefix, files) {
  if (!byTree.has(files)) {
    const map = new Map();
    for (const f of files) if (PLATFORM.test(f)) { const plain = f.replace(PLATFORM, '').replace(/\.[^.]+$/, ''); map.set(plain, [...(map.get(plain) ?? []), f]); }
    byTree.set(files, map);
  }
  return byTree.get(files).get(prefix) ?? [];
}

/** Every file a path may name, the likeliest first; more than one when only a tool's settings would say which. */
function fitting(from, base, files) {
  const ts = isTs(from);
  const there = (list) => list.filter((f) => files.has(f));
  const swapped = /\.([cm]?)jsx?$/.exec(base); // TypeScript writes `./x.js` for `x.ts`
  const twins = swapped ? there([base.replace(/\.[cm]?jsx?$/, `.${swapped[1]}ts`), base.replace(/\.[cm]?jsx?$/, '.tsx')]) : [];
  if (files.has(base)) return ts ? [base, ...twins] : [base];
  if (twins.length) return twins;
  const beside = (prefix) => {
    const all = there((ts ? TS_FIRST : JS_FIRST).map((e) => prefix + e));
    // Every tool takes code before data, and a declaration is never what JavaScript loads.
    const code = all.filter((f) => !f.endsWith('.json') && (ts || !f.endsWith('.d.ts')));
    const some = forPlatforms(prefix, files);
    return [...(code.length ? code : all), ...some];
  };
  const files1 = base === '.' ? [] : beside(base);
  return files1.length ? files1 : beside(base === '.' ? 'index' : `${base}/index`);
}

/** The likeliest file a path names, or null. */
export const findFile = (from, base, files) => fitting(from, base, files)[0] ?? null;

/** The same for a relative path, where a folder is first asked for the main file its package.json names. */
function fittingRelative(from, base, files, known) {
  const main = known.mains.get(base);
  const hits = fitting(from, base, files);
  if (main === undefined || (hits.length && !hits[0].startsWith(base === '.' ? 'index.' : `${base}/index.`))) return hits;
  const target = join(base, main);
  return target === null ? [] : fitting(from, target, files);
}

const certain = (hits, base = '') => {
  if (hits.length > 1) return possible(hits, 'several files fit');
  const only = PLATFORM.exec(hits[0]);
  return only && !base.includes(only[0]) ? possible(hits, 'a file for one platform') : { file: hits[0] };
};

/** Files of a package of this tree: its entry, or the one `sub` names. */
function inPackage(from, pkg, sub, files) {
  const at = (target) => { const base = join(pkg.dir, target); return base === null ? [] : fitting(from, base, files); };
  if (sub && pkg.subpaths) return (pkg.subpaths.find(([k]) => k === sub)?.[1] ?? []).map((t) => join(pkg.dir, t)).filter((t) => t !== null && files.has(t));
  if (sub) return at(sub);
  return pkg.main.length ? [...new Set(pkg.main.flatMap(at))] : fitting(from, pkg.dir, files);
}

/** `graph.aliases`: the longest prefix the person mapped, as a root-relative path, or null. */
function aliased(specifier, aliases) {
  const prefix = Object.keys(aliases).filter((p) => specifier.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  return prefix === undefined ? null : join('.', `${aliases[prefix]}${specifier.slice(prefix.length)}`);
}

/**
 * What the nearest tsconfig.json or jsconfig.json maps names to: `{ alone, bases, maps }`. When it extends or references
 * another, or cannot be read, which setting wins is TypeScript's to say: all of them are kept, and none is certain.
 */
function settingsFor(dir, files, known) {
  if (known.settings.has(dir)) return known.settings.get(dir);
  const first = upwards(dir).flatMap((d) => ['tsconfig.json', 'jsconfig.json'].map((n) => join(d, n))).find((f) => files.has(f));
  const chain = [];
  const todo = first === undefined ? [] : [first];
  for (let i = 0; i < todo.length && i < 20; i += 1) {
    const c = known.configs.get(todo[i]);
    if (!c) continue;
    chain.push({ ...c, at: path.posix.dirname(todo[i]) });
    for (const e of c.extends) {
      const to = e.startsWith('.') ? join(path.posix.dirname(todo[i]), e.endsWith('.json') ? e : `${e}.json`) : null;
      if (to !== null && !todo.includes(to)) todo.push(to);
    }
  }
  const alone = chain.length === 1 && chain[0].alone;
  const bases = [...new Set(chain.filter((c) => c.baseUrl !== null).map((c) => join(c.at, c.baseUrl)).filter((b) => b !== null))];
  const maps = chain.filter((c) => c.paths).map((c) => ({ paths: c.paths, near: alone && bases.length ? bases : [...new Set([c.at, ...bases])] }));
  const out = { alone, bases, maps };
  known.settings.set(dir, out);
  return out;
}

/** The targets the best pattern of `paths` gives for a name, with `*` filled in. */
function mapped(specifier, paths) {
  let best = null;
  for (const [pattern, targets] of paths) {
    const star = pattern.indexOf('*');
    if (star === -1) { if (pattern === specifier) return targets; continue; }
    const tail = pattern.length - star - 1;
    if (specifier.length < star + tail || (best && best.star >= star) || !specifier.startsWith(pattern.slice(0, star)) || !specifier.endsWith(pattern.slice(star + 1))) continue;
    best = { star, targets, fill: specifier.slice(star, specifier.length - tail) };
  }
  // TypeScript allows one `*` in a target.
  const filled = (target) => { const star = target.indexOf('*'); return star === -1 ? target : target.slice(0, star) + best.fill + target.slice(star + 1); };
  return best ? best.targets.map(filled) : [];
}

/** A name that `$lib` of SvelteKit, or `paths` and `baseUrl` of TypeScript, may map to a file of the tree; else null. */
function configured(from, specifier, files, known, shape) {
  const at = (dir, target) => { const to = join(dir, target); return to === null ? [] : fittingRelative(from, to, files, known); };
  if (/^\$lib(?:\/|$)/.test(specifier)) {
    const project = upwards(path.posix.dirname(from)).find((d) => shape.svelte.has(d));
    const hits = project === undefined ? [] : at(project, `src/lib${specifier.slice(4)}`);
    return hits.length ? possible(hits, '$lib of SvelteKit') : null;
  }
  if (!known.configs.size || /^(?:\/|node:)/.test(specifier)) return null;
  const { alone, bases, maps } = settingsFor(path.posix.dirname(from), files, known);
  const plain = BUILTINS.has(specifier) ? [] : bases.flatMap((b) => at(b, specifier));
  if (!alone) {
    const hits = [...maps.flatMap(({ paths, near }) => mapped(specifier, paths).flatMap((t) => near.flatMap((b) => at(b, t)))), ...plain];
    return hits.length ? possible(hits, 'by a tsconfig that is not alone') : null;
  }
  const targets = maps.flatMap(({ paths, near }) => mapped(specifier, paths).map((t) => near.flatMap((b) => at(b, t))));
  const hits = targets.find((h) => h.length) ?? plain;
  if (!hits.length) return null;
  // The compiler takes the file; what runs plain JavaScript may take an installed package of that name.
  return isTs(from) || !known.declared.has(PACKAGE.exec(specifier)?.[1]) ? certain(hits) : possible(hits, 'by a tsconfig, beside a package of that name');
}

/** The package.json a file belongs to, or undefined. One that cannot be read declares nothing. */
const ownPackage = (from, known) => { const dir = upwards(path.posix.dirname(from)).find((d) => known.manifests.has(join(d, 'package.json'))); return known.manifests.get(dir === undefined ? '' : join(dir, 'package.json')); };

/** `import '#db'`: the `imports` field of the importer's own package.json. */
function internal(from, specifier, files, known) {
  const own = ownPackage(from, known);
  if (!own) return { reason: 'alias' };
  const exact = own.internal.find(([k]) => k === specifier)?.[1];
  const targets = exact ?? mapped(specifier, own.internal);
  const hits = targets.map((t) => join(own.dir, t)).filter((t) => t !== null && files.has(t));
  if (!hits.length) return { reason: 'alias', owner: own.dir };
  return exact && targets.length === 1 ? { file: hits[0] } : possible(hits, 'by the imports of package.json');
}

/** A bare name: a package of the tree, an installed one, or nothing anybody declares. */
function named(from, name, sub, files, known) {
  const own = ownPackage(from, known);
  const asked = own?.asks.get(name);
  const byName = (n) => { const all = known.local.get(n) ?? []; return all.length === 1 ? all[0] : null; };
  const linked = asked?.folder !== undefined ? known.manifests.get(join(join(own.dir, asked.folder) ?? '..', 'package.json')) : asked?.as !== undefined ? byName(asked.as) : null;
  if (linked) {
    const hits = inPackage(from, linked, sub, files);
    return hits.length ? certain(hits) : { reason: 'workspace', owner: linked.dir };
  }
  const others = [...(known.local.get(name) ?? []), ...(asked ? [] : known.linked.get(name) ?? [])];
  if (others.length) {
    const hits = others.flatMap((p) => inPackage(from, p, sub, files));
    return hits.length ? possible(hits, 'a package of the tree by that name') : { reason: 'workspace', owner: others[0].dir };
  }
  return known.declared.has(name) ? { package: name } : { reason: 'undeclared' };
}

/** `known` is what `manifests` read. */
export function resolveSpecifier(from, specifier, files, known = manifests([]), aliases = {}, shape = shapeOf(files)) {
  if (specifier === null) return { reason: 'computed' };
  if (specifier === '') return { reason: 'invalid' };
  const relative = specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../');
  const to = relative ? join(path.posix.dirname(from), before(specifier, /[?#]/)) : aliased(specifier, aliases);
  if (to !== null) {
    const hits = fittingRelative(from, to, files, known);
    return hits.length ? certain(hits, to) : notThere(to, shape);
  }
  if (relative) return { reason: 'outside-root' };
  const set = configured(from, specifier, files, known, shape);
  if (set !== null) return set;
  if (specifier.startsWith('#')) return internal(from, specifier, files, known);
  if (specifier.startsWith('/') || specifier.startsWith('$') || specifier.startsWith('@/') || specifier.startsWith('~')) return { reason: 'alias' };
  if (/^node:[a-z_/]+$/.test(specifier)) return { package: specifier };
  if (/^[A-Za-z][A-Za-z0-9+.-]+:/.test(specifier)) return { reason: 'url' };
  const m = PACKAGE.exec(specifier);
  if (!m || m[1].length > 214) return { reason: 'invalid' };
  return BUILTINS.has(m[1]) ? { package: m[1] } : named(from, m[1], m[2], files, known);
}

/** What the package.json and tsconfig files of the tree say, by path and by name. */
export function manifests(records) {
  const json = records.filter((r) => r.extractor === 'json-manifest');
  const found = json.filter((r) => !r.config && !r.path.endsWith('.claude-plugin/plugin.json'));
  const packages = found.map((r) => ({ path: r.path, name: r.name, dir: path.posix.dirname(r.path), main: r.main ?? [], subpaths: r.subpaths ?? null, internal: r.internal ?? [], asks: new Map((r.dependencies ?? []).map((d) => [d.name, d])) }));
  const grouped = (pairs) => { const out = new Map(); for (const [k, v] of pairs) if (!(out.get(k) ?? []).includes(v)) out.set(k, [...(out.get(k) ?? []), v]); return out; };
  const local = grouped(packages.filter((p) => p.name).map((p) => [p.name, p]));
  const byPath = new Map(packages.map((p) => [p.path, p]));
  return {
    local,
    manifests: byPath,
    configs: new Map(json.filter((r) => r.config).map((r) => [r.path, r.config])),
    settings: new Map(),
    // The names some manifest gives to a package of the tree. For any other package that name may mean something else.
    linked: grouped(packages.flatMap((p) => [...p.asks.values()].map((d) => [d.name, d.folder !== undefined ? byPath.get(join(join(p.dir, d.folder) ?? '..', 'package.json')) : local.get(d.as)?.[0]])).filter(([, p]) => p)),
    mains: new Map(found.filter((r) => typeof r.folderMain === 'string').map((r) => [path.posix.dirname(r.path), r.folderMain])),
    declared: new Set(json.flatMap((r) => (r.dependencies ?? []).map((d) => d.name))),
  };
}

/** A path written in a document or a workflow: an existing file, root-relative or relative to it. */
export function resolveLink(from, target, files) {
  let t = before(target, /[#?]/).replace(/:\d+(?:-\d+)?$/, '');
  try { t = decodeURIComponent(t); } catch { /* not percent-encoded */ }
  if (!t || /^[A-Za-z][A-Za-z0-9+.-]+:/.test(t) || t.startsWith('/') || t.startsWith('~')) return null;
  return [join(path.posix.dirname(from), t), join('.', t)].find((p) => p !== null && p !== from && files.has(p)) ?? null;
}
