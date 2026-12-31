/**
 * The modules of a workspace: every folder that holds the marker file of a stack, with its entry
 * points, tests and declared commands. Each fact has a `path:line` and a basis: `declared` when a
 * manifest says it, `matched` when a file name does. A script is named and its text is not kept.
 * Pure; no I/O.
 */
import path from 'node:path';
import { packageName, scriptName } from './names.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const parentOf = (rel) => { const d = path.posix.dirname(rel); return d === '.' ? '' : d; };
const join = (dir, target) => { const p = path.posix.normalize(dir ? `${dir}/${target}` : target); return p === '..' || p.startsWith('../') || p.startsWith('/') ? null : p.replace(/^\.\//, '').replace(/\/$/, ''); };

/** The manifests this file reads. Their text is parsed while the tree is scanned and then dropped. */
export const isReadManifest = (rel) => /(?:^|\/)(?:package\.json|pyproject\.toml|Makefile)$/.test(rel);

/** `(key, after) => line`: where a key of a JSON text is written, from line `after` on. The text is read once. */
function keyLines(text) {
  const at = new Map();
  let line = 1;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') line += 1;
    if (text[i] !== '"') continue;
    const start = i;
    for (i += 1; i < text.length && text[i] !== '"'; i += 1) if (text[i] === '\\') i += 1;
    let next = i + 1;
    while (next < text.length && ' \t\r\n'.includes(text[next])) next += 1;
    if (text[next] !== ':') continue;
    const key = text.slice(start, i + 1);
    if (at.has(key)) at.get(key).push(line); else at.set(key, [line]);
  }
  return (key, after = 1) => at.get(JSON.stringify(key))?.find((n) => n >= after) ?? after;
}

const MAX_TARGETS = 200;

function packageJson(text) {
  let doc;
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return { error: 'is not valid JSON' }; }
  if (!isObject(doc)) return { error: 'is not a JSON object' };
  const lineOf = keyLines(text);
  const targets = [];
  let cut = false;
  const visit = (value, line, depth) => {
    if (targets.length >= MAX_TARGETS) { cut = true; return; }
    if (typeof value === 'string') { if (!value.includes('*')) targets.push({ target: value, line }); }
    else if (value && typeof value === 'object') { if (depth < 8) Object.values(value).forEach((v) => visit(v, line, depth + 1)); else cut = true; }
  };
  for (const key of ['main', 'module', 'browser', 'bin', 'exports']) if (doc[key] !== undefined) visit(doc[key], lineOf(key), 0);
  const at = lineOf('scripts');
  const scripts = Object.keys(isObject(doc.scripts) ? doc.scripts : {}).filter((n) => scriptName(n)).map((name) => ({ name, line: lineOf(name, at) }));
  const name = packageName(doc.name);
  return { name: name && { value: name, line: lineOf('name') }, targets, scripts, cut };
}

/** Three tables of pyproject.toml, line by line: the names of the package and of its commands. */
function pyproject(text) {
  const out = { name: null, targets: [], scripts: [] };
  let table = '';
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    const head = /^\[([A-Za-z0-9_.\s"-]+)\]\s*(?:#.*)?$/.exec(line);
    if (head) { table = head[1].replace(/[\s"]/g, ''); continue; }
    if (line.startsWith('[')) { table = ''; continue; }
    const pair = /^["']?([A-Za-z0-9_.-]{1,100})["']?\s*=\s*(["'])([^"']{0,300})\2\s*(?:#.*)?$/.exec(line);
    if (!pair) continue;
    if ((table === 'project' || table === 'tool.poetry') && pair[1] === 'name') {
      const name = packageName(pair[3]);
      if (name) out.name = { value: name, line: i + 1 };
    } else if (['project.scripts', 'project.gui-scripts', 'tool.poetry.scripts'].includes(table)) {
      out.targets.push({ module: pair[3].split(':')[0].trim(), line: i + 1 });
      if (scriptName(pair[1])) out.scripts.push({ name: pair[1], line: i + 1, kind: 'run' });
    }
  }
  return out;
}

/** The targets of a Makefile: a name at the start of a line, before a colon that is not an assignment. */
function makefile(text) {
  const scripts = [];
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const name = /^([A-Za-z][A-Za-z0-9._-]{0,60}):(?!:?=)/.exec(line)?.[1];
    if (name && scriptName(name)) scripts.push({ name, line: i + 1 });
  }
  return { name: null, targets: [], scripts };
}

/** What a manifest says, or `{ error }` with no text of the file in it. */
export function readManifest(rel, text) {
  if (rel.endsWith('Makefile')) return makefile(text);
  return rel.endsWith('package.json') ? packageJson(text) : pyproject(text);
}

/** The file of the tree a declared target means, or null. */
function resolve(dir, t, files) {
  if (t.module !== undefined) {
    if (!/^[A-Za-z_][\w.]*$/.test(t.module)) return null;
    const at = t.module.replaceAll('.', '/');
    return ['', 'src/'].flatMap((s) => [`${s}${at}.py`, `${s}${at}/__init__.py`]).map((p) => join(dir, p)).find((p) => files.has(p)) ?? null;
  }
  const base = join(dir, t.target);
  if (base === null) return null;
  return [base, `${base}.js`, `${base}.mjs`, `${base}.cjs`, `${base}.ts`, `${base}/index.js`, `${base}/index.ts`].find((p) => files.has(p)) ?? null;
}

const DECLARES_COMMANDS = 'package.json';

/**
 * `entries` are the inventory entries, `manifests` maps a path to readManifest(). Returns
 * `{ modules, problems }`, modules in path order; `.` is the root of the repository.
 */
export function findModules({ entries, manifests, stacksIn, rules }) {
  const files = new Set(entries.filter((e) => e.state === 'scanned').map((e) => e.path));
  const byDir = new Map();
  for (const rel of files) {
    const dir = parentOf(rel);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push(path.posix.basename(rel));
  }
  const modules = new Map();
  for (const dir of [...byDir.keys()].sort()) {
    const stacks = stacksIn(byDir.get(dir));
    if (stacks.length) modules.set(dir, { path: dir || '.', name: null, stacks: stacks.map((s) => ({ id: s.id, path: join(dir, s.file), line: 1, basis: 'matched' })), entryPoints: [], missingEntryPoints: [], tests: [], commands: [], notMeasured: [] });
  }
  const problems = [];
  const ownerOf = (rel) => { for (let dir = parentOf(rel); ; dir = parentOf(dir)) { if (modules.has(dir)) return dir; if (dir === '') return null; } };
  const kinds = Object.entries(rules.scriptKinds).map(([kind, p]) => [kind, new RegExp(p)]);

  for (const [rel, m] of manifests) {
    const module = modules.get(parentOf(rel));
    if (!module) continue;
    if (m.error) { problems.push({ path: rel, reason: m.error }); module.notMeasured.push(`${path.posix.basename(rel)} ${m.error}`); continue; }
    if (m.name && !module.name) module.name = { value: m.name.value, path: rel, line: m.name.line, basis: 'declared' };
    for (const t of m.targets) {
      const file = resolve(parentOf(rel), t, files);
      if (!file) module.missingEntryPoints.push({ path: rel, line: t.line });
      else if (!module.entryPoints.some((e) => e.file === file)) module.entryPoints.push({ file, path: rel, line: t.line, basis: 'declared' });
    }
    for (const s of m.scripts) {
      const kind = s.kind ?? kinds.find(([, re]) => re.test(s.name))?.[0];
      if (kind) module.commands.push({ kind, script: s.name, path: rel, line: s.line, basis: 'declared' });
    }
  }

  const conventions = Object.entries(rules.entryPoints).flatMap(([stack, list]) => list.map((p) => [stack, new RegExp(p)]));
  for (const e of entries) {
    if (e.state !== 'scanned') continue;
    const dir = ownerOf(e.path);
    if (dir === null) continue;
    const module = modules.get(dir);
    if (e.class === 'test' && e.language) module.tests.push({ path: e.path, line: 1, basis: 'matched' });
    const inside = dir ? e.path.slice(dir.length + 1) : e.path;
    if (conventions.some(([stack, re]) => module.stacks.some((s) => s.id === stack) && re.test(inside)) && !module.entryPoints.some((x) => x.file === e.path)) {
      module.entryPoints.push({ file: e.path, path: e.path, line: 1, basis: 'matched' });
    }
  }
  for (const [dir, module] of modules) {
    for (const s of module.stacks) {
      if (path.posix.basename(s.path) !== DECLARES_COMMANDS) module.notMeasured.push(`commands of ${s.id}: only the scripts of ${DECLARES_COMMANDS}, the commands of pyproject.toml and the targets of a Makefile are read`);
      if (!rules.entryPoints[s.id] && !manifests.has(join(dir, path.posix.basename(s.path)))) module.notMeasured.push(`entry points of ${s.id}: no rule for this stack`);
    }
  }
  return { modules: [...modules.values()], problems };
}
