/**
 * Which file of the tree a name in a source file means. Every function answers `{ file }`,
 * `{ package }` or `{ reason }`: when more than one file, or none, could be meant there is no edge,
 * and the reason is counted.
 */
import path from 'node:path';
import { builtinModules } from 'node:module';
import { matchesAny } from './glob.mjs';

const BUILTINS = new Set(builtinModules);
const JS_FIRST = ['.js', '.mjs', '.cjs', '.jsx', '.json', '.ts', '.tsx', '.mts', '.cts', '.d.ts'];
const TS_FIRST = ['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
export const PACKAGE = /^((?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9_][A-Za-z0-9._-]*)(?:\/(.*))?$/;

/** Root-relative POSIX path of `target` seen from `dir`, or null when it leaves the root. */
export function join(dir, target) {
  const joined = path.posix.normalize(dir === '.' ? target : `${dir}/${target}`);
  return joined === '..' || joined.startsWith('../') || joined.startsWith('/') ? null : joined.replace(/\/$/, '');
}

/** The file a path names, tried in the order the importer's language resolves it. */
function pick(from, base, files) {
  const order = /\.(?:[cm]?ts|tsx)$/i.test(from) ? TS_FIRST : JS_FIRST;
  const at = base === '.' ? '' : `${base}/`;
  const tries = [base, ...order.map((e) => base + e), ...order.map((e) => `${at}index${e}`)];
  const swapped = /\.([cm]?)js(x?)$/.exec(base); // TypeScript writes `./x.js` for `x.ts`
  if (swapped) tries.push(base.replace(/\.[cm]?jsx?$/, `.${swapped[1]}ts`), base.replace(/\.[cm]?jsx?$/, '.tsx'));
  return tries.find((t) => files.has(t)) ?? null;
}

/** The entry of a package of this tree, or one of its files; null when it is not one certain file. */
function inPackage(from, pkg, sub, files) {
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
export function resolveSpecifier(from, specifier, files, known = { local: new Map(), declared: new Set() }, aliases = {}) {
  if (specifier === null) return { reason: 'computed' };
  if (specifier === '') return { reason: 'invalid' };
  if (specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')) {
    const base = join(path.posix.dirname(from), specifier.replace(/[?#].*$/, ''));
    if (base === null) return { reason: 'outside-root' };
    const hit = pick(from, base, files);
    return hit ? { file: hit } : { reason: 'missing', base };
  }
  const mapped = aliased(specifier, aliases);
  if (mapped !== null) {
    const hit = pick(from, mapped, files);
    return hit ? { file: hit } : { reason: 'missing', base: mapped };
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
    local.set(r.name, [...(local.get(r.name) ?? []), { dir, member, main: r.main ?? [] }]);
  }
  return { local, declared: new Set(found.flatMap((r) => (r.dependencies ?? []).map((d) => d.name))) };
}

/** A path written in a document or a workflow: an existing file, root-relative or relative to it. */
export function resolveLink(from, target, files) {
  let t = target.replace(/[#?].*$/, '').replace(/:\d+(?:-\d+)?$/, '');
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

/**
 * The files one Python import statement names, each `{ file }` or `{ reason }`. A relative import has one
 * place to be. An absolute one is looked for in the folders above the importer and their `src`, which
 * is where a project keeps its packages; two places that both have it are `ambiguous`.
 */
export function resolvePython(from, { level, module, names }, files) {
  if (level === 0 && module === '__main__') return []; // the program that is running, not a file
  const steps = module === '' ? [] : module.split('.');
  let bases;
  if (level > 0) {
    const folders = upwards(path.posix.dirname(from));
    if (level > folders.length) return [{ reason: 'outside-root' }];
    bases = [folders[level - 1]];
  } else {
    bases = upwards(path.posix.dirname(from)).flatMap((d) => [d, join(d, 'src')]);
  }
  const at = (more) => {
    const parts = [...steps, ...more];
    if (!parts.length) return level > 0 ? new Set(['__init__.py', '__init__.pyi'].map((f) => join(bases[0], f)).filter((f) => files.has(f))) : new Set();
    const hits = bases.map((b) => [b, moduleFile(join(b, parts.join('/')), files)]).filter(([, f]) => f !== null && f !== from);
    // An absolute import does not look inside a package (a folder with __init__.py) unless a file there is run by itself.
    const outside = level === 0 ? hits.filter(([b]) => !files.has(join(b, '__init__.py'))) : [];
    return new Set((outside.length ? outside : hits).map(([, f]) => f));
  };
  const one = (hits) => (hits.size === 1 ? { file: [...hits][0] } : { reason: hits.size ? 'ambiguous' : level > 0 ? 'missing' : 'not-in-tree' });
  if (names === null) return [one(at([]))];
  // `from a import b`: b is a module of the package a, or a name the file of a defines.
  const subs = names.map((n) => (n === '*' ? new Set() : at([n])));
  const out = subs.filter((hits) => hits.size).map(one);
  return subs.some((hits) => !hits.size) || !names.length ? [...out, one(at([]))] : out;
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
  // A nested class is written after its outer class: `a.b.Outer.Inner` is in `a/b/Outer.java`.
  for (let n = parts.length; n >= 1; n -= 1) {
    const hits = (index.byName.get(`${parts[n - 1]}.java`) ?? []).filter((f) => endsAt(f, `${parts.slice(0, n).join('/')}.java`));
    if (hits.length) return hits.length === 1 ? { file: hits[0] } : { reason: 'ambiguous' };
  }
  return { reason: 'not-in-tree' };
}
