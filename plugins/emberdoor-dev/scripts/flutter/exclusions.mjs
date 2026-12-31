/**
 * What analysis_options.yaml says to the analyzer. Node standard library only.
 *
 *   analysed(dir)       an answer for the pack: nothing when a file is left, unknown when none is.
 *   plugins(dir)        the same for analyzer plugins: nothing when none is named, unknown when one is.
 *   readOptions(text)   { include, exclude, plugins } of one file.
 *   globRegExp(glob)    a Dart glob as a regular expression, or null.
 *
 * `dart analyze` prints "No issues found!" and exits 0 when it read no file, and has no option that says how many
 * it read. So the exclusions are read here. The rules were observed on Dart 3.14.5: `include` is followed, every
 * list counts, each pattern starts at the folder of the options file the analyzer opens, also when an included
 * file holds it, and a pattern that matches a folder leaves out all that is in it.
 *
 * It answers 2 when no file is left, and when a list it cannot read could be the one that leaves none.
 */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { nothing, unknown } from '../shared/answer.mjs';
import { filesNamed, upwards } from '../shared/settings.mjs';
import { block, items, linesOf, unreadable } from '../shared/yaml-lite.mjs';
import { readJson, readText } from '../node-typescript/project.mjs';

const OPTIONS = 'analysis_options.yaml';
const MAX_INCLUDES = 20;

/**
 * { include, exclude, plugins } of one options file: lists, or null for one that cannot be read; plugins is true when
 * the file names a plugin, or could.
 */
export function readOptions(text) {
  if (unreadable(text)) return { include: null, exclude: null, plugins: true };
  const lines = linesOf(text);
  const include = block(lines, 'include', true);
  const analyzer = block(lines, 'analyzer', true);
  const inline = analyzer?.value ?? '';
  const part = (key) => (analyzer && !inline ? block(analyzer.lines, key) : null);
  const exclude = part('exclude');
  const hidden = !exclude && /\bexclude\b/.test([inline, ...(analyzer?.lines ?? [])].join('\n'));
  return {
    include: include ? items(include) : [], exclude: exclude ? items(exclude) : hidden ? null : [],
    plugins: Boolean(block(lines, 'plugins', true) ?? part('plugins')) || /\bplugins\b/.test(inline),
  };
}

/* ------------------------------------------------- an options file and its includes */

/** Where `package:name/file` lies, from the package list that pub get writes; null when it is not there. */
function packageFile(dir, uri) {
  const [, name, rest] = /^package:([^/]+)\/(.+)$/.exec(uri) ?? [];
  const lists = upwards(dir).map((d) => path.join(d, '.dart_tool', 'package_config.json'));
  const list = lists.find((f) => !readJson(f).missing);
  const found = list && readJson(list).doc?.packages?.find?.((p) => p?.name === name);
  if (typeof found?.rootUri !== 'string') return null;
  const folder = (uriOf) => uriOf.replace(/\/?$/, '/');
  try { return fileURLToPath(new URL(rest, new URL(folder(found.packageUri ?? 'lib/'), new URL(folder(found.rootUri), pathToFileURL(list))))); } catch { return null; }
}

/** One options file with all it includes: { patterns, plugins: [file], unread: [reason] }. */
function withIncludes(dir, first) {
  const seen = new Set();
  const out = { patterns: [], plugins: [], unread: [] };
  const queue = [first];
  while (queue.length && seen.size < MAX_INCLUDES) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const name = path.relative(dir, file).split(path.sep).join('/');
    const { text, missing, problem } = readText(file);
    if (text === undefined) { out.unread.push(missing ? `${name} is included and is not there` : problem); continue; }
    const { include, exclude, plugins } = readOptions(text);
    if (!include || !exclude) out.unread.push(`${name}: its ${include ? 'exclude' : 'include'} list has a form this check does not read`);
    if (plugins) out.plugins.push(name);
    out.patterns.push(...(exclude ?? []));
    for (const uri of include ?? []) {
      const next = uri.startsWith('package:') ? packageFile(dir, uri) : path.resolve(path.dirname(file), uri);
      if (next) queue.push(next); else out.unread.push(`${uri} is included and was not found: run pub get`);
    }
  }
  if (queue.length) out.unread.push(`more than ${MAX_INCLUDES} options files include one another`);
  return out;
}

/** A Dart glob as a regular expression, or null when it cannot be one. */
export function globRegExp(glob) {
  const text = glob.replace(/\/$/, '');
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '*' && text[i + 1] === '*') { out += '.*'; i += 1; }
    else if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === '{') out += '(?:';
    else if (c === '}') out += ')';
    else if (c === ',') out += text.lastIndexOf('{', i) > text.lastIndexOf('}', i) ? '|' : ',';
    else if (c === '[') { const end = text.indexOf(']', i + 2); if (end < 0) return null; out += `[${text.slice(i + 1, end).replace(/^!/, '^').replaceAll('\\', '\\\\')}]`; i = end; }
    else if (c === '\\') { i += 1; out += (text[i] ?? '').replace(/[^\w\s]/g, '\\$&'); }
    else out += c.replace(/[.+^$()|\]]/g, '\\$&');
  }
  try { return new RegExp(`^(?:${out})$`); } catch { return null; }
}

/** The path itself and every folder above it. */
const above = (rel) => rel.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'));

/** The analyzer leaves out what a folder with a dot holds. */
const hiddenFolder = (name) => name.startsWith('.');

export function analysed(dir) {
  const { files, problems } = filesNamed(dir, (name) => name.endsWith('.dart') || name === OPTIONS, hiddenFolder);
  const dart = files.filter((f) => f.endsWith('.dart'));
  if (!dart.length) return unknown('there is no Dart file to analyse', ...problems);
  const options = files.filter((f) => path.basename(f) === OPTIONS).map((file) => {
    const { patterns, unread } = withIncludes(dir, file);
    const read = patterns.map((p) => [p, globRegExp(p)]);
    return { base: path.dirname(file), tests: read.map(([, re]) => re).filter(Boolean), unread: [...unread, ...read.filter(([, re]) => !re).map(([p]) => `the pattern ${p} cannot be read`)] };
  });
  const inside = (base, file) => { const rel = path.relative(base, file).split(path.sep).join('/'); return rel.startsWith('../') ? null : rel; };
  const out = (file) => options.some(({ base, tests }) => { const rel = inside(base, file); return rel !== null && above(rel).some((p) => tests.some((re) => re.test(p))); });
  if (dart.every(out)) return unknown(`${OPTIONS} excludes every Dart file (${dart.length}), so dart analyze reads none and its silence proves nothing`);
  const doubts = options.flatMap((o) => o.unread);
  return doubts.length ? unknown(...doubts.map((d) => `it is not known which files are excluded: ${d}`)) : nothing;
}

/** A folder above counts too: an analyzer plugin is a program, and `dart analyze` runs pub upgrade to start it. */
export function plugins(dir) {
  const { files, problems } = filesNamed(dir, (name) => name === OPTIONS, hiddenFolder);
  const higher = upwards(dir).slice(1).map((d) => path.join(d, OPTIONS)).filter((f) => !readText(f).missing);
  const all = [...files, ...higher].map((file) => withIncludes(dir, file));
  const named = [...new Set(all.flatMap((o) => o.plugins))];
  const reasons = [...named.map((f) => `${f} names an analyzer plugin: dart analyze would run its code, and pub upgrade to fetch it`),
    ...[...new Set(all.flatMap((o) => o.unread))].map((d) => `it is not known whether an analyzer plugin is named: ${d}`), ...problems];
  return reasons.length ? unknown(...reasons) : nothing;
}
