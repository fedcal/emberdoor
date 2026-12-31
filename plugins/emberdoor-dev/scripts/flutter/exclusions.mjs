/**
 * Which Dart files analysis_options.yaml leaves to the analyzer. Node standard library only.
 *
 *   analysed(dir)       an answer for the pack: nothing when a file is left, unknown when none is.
 *   readOptions(text)   { include, exclude }, each a list, or null when its form is not one this reads.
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

import { nothing, unknown } from '../shared/answer.mjs';
import { sources } from '../shared/files.mjs';
import { readJson, readText } from '../node-typescript/project.mjs';

const OPTIONS = 'analysis_options.yaml';
const MAX_INCLUDES = 20;

/* --------------------------------------------------- the little YAML there is */

const unquote = (s) => { const t = s.trim(); const m = /^(["'])(.*)\1$/.exec(t); return m ? m[2] : t; };
/** Without its comment: a # at the start or after a space, outside quotes. */
const bare = (line) => /^((?:"[^"]*"|'[^']*'|(?<=\S)#|[^"'#]|["'])*)/.exec(line)[1].trimEnd();
const indentOf = (line) => line.length - line.trimStart().length;

/** Split a flow list at its commas, not at those inside quotes or braces. */
const flowItems = (body) => (body.match(/(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^,"'{])+/g) ?? []).map(unquote).filter(Boolean);

/** The block of `key` at the indentation `depth` or deeper: { value, lines } or null. */
function block(lines, key, top) {
  const at = lines.findIndex((l) => (top ? indentOf(l) === 0 : true) && new RegExp(`^\\s*["']?${key}["']?\\s*:(?:\\s|$)`).test(l));
  if (at < 0) return null;
  const depth = indentOf(lines[at]);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => indentOf(l) < depth || (indentOf(l) === depth && !/^\s*(?:- |\])/.test(l)));
  return { value: lines[at].slice(lines[at].indexOf(':') + 1).trim(), lines: end < 0 ? rest : rest.slice(0, end) };
}

/** The items of a list, or null when it has a form this does not read. A single value is a list of one. */
function items({ value, lines }) {
  const all = [value, ...lines.map((l) => l.trim())].join(' ').trim();
  if (value.startsWith('[')) return all.endsWith(']') ? flowItems(all.slice(1, -1)) : null;
  if (value) return lines.length || /^[{&*|>]/.test(value) ? null : [unquote(value)];
  return lines.every((l) => /^\s*- \s*\S/.test(l)) ? lines.map((l) => unquote(l.trim().slice(2))) : null;
}

/** { include, exclude } of one options file; a part that cannot be read is null. */
export function readOptions(text) {
  const lines = text.split(/\r?\n/).map(bare).filter((l) => l.trim() && !/^(?:---|\.\.\.)$/.test(l));
  const include = block(lines, 'include', true);
  const analyzer = block(lines, 'analyzer', true);
  if (analyzer?.value) return { include: include ? items(include) : [], exclude: /\bexclude\b/.test(analyzer.value) ? null : [] };
  const exclude = analyzer && block(analyzer.lines, 'exclude', false);
  const hidden = !exclude && analyzer?.lines.some((l) => /\bexclude\b/.test(l));
  return { include: include ? items(include) : [], exclude: exclude ? items(exclude) : hidden ? null : [] };
}

/* ------------------------------------------------------------- the exclusions */

/** Where `package:name/file` lies, from the package list that pub get writes; null when it is not there. */
function packageFile(dir, uri) {
  const [, name, rest] = /^package:([^/]+)\/(.+)$/.exec(uri) ?? [];
  const list = path.join(dir, '.dart_tool', 'package_config.json');
  const found = readJson(list).doc?.packages?.find?.((p) => p?.name === name);
  if (typeof found?.rootUri !== 'string') return null;
  try {
    const root = new URL(found.rootUri.replace(/\/?$/, '/'), `file://${path.dirname(list).split(path.sep).join('/').replace(/^(?!\/)/, '/')}/`);
    const file = decodeURIComponent(new URL(rest, new URL((found.packageUri ?? 'lib/').replace(/\/?$/, '/'), root)).pathname);
    return process.platform === 'win32' ? file.slice(1) : file;
  } catch { return null; }
}

/** Every pattern of an options file and of those it includes: { patterns, unread: [reason] }. */
function exclusions(dir, first) {
  const seen = new Set();
  const out = { patterns: [], unread: [] };
  const queue = [first];
  while (queue.length && seen.size < MAX_INCLUDES) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const name = path.relative(dir, file).split(path.sep).join('/');
    const { text, missing, problem } = readText(file);
    if (text === undefined) { if (file !== first) out.unread.push(missing ? `${name} is included and is not there` : problem); continue; }
    const { include, exclude } = readOptions(text);
    if (!include || !exclude) out.unread.push(`${name}: its ${include ? 'exclude' : 'include'} list has a form this check does not read`);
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

export function analysed(dir) {
  const { files, problems } = sources(dir, (name) => name.endsWith('.dart') || name === OPTIONS);
  const visible = files.map((f) => f.rel).filter((rel) => !rel.split('/').some((part) => part.startsWith('.')));
  const dart = visible.filter((rel) => rel.endsWith('.dart'));
  if (!dart.length) return unknown('there is no Dart file to analyse', ...problems);
  const options = visible.filter((rel) => rel.endsWith(OPTIONS)).map((rel) => {
    const base = path.posix.dirname(rel) === '.' ? '' : `${path.posix.dirname(rel)}/`;
    const { patterns, unread } = exclusions(dir, path.join(dir, ...rel.split('/')));
    const read = patterns.map((p) => [p, globRegExp(p)]);
    return { base, tests: read.map(([, re]) => re).filter(Boolean), unread: [...unread, ...read.filter(([, re]) => !re).map(([p]) => `the pattern ${p} cannot be read`)] };
  });
  const out = (rel) => options.some(({ base, tests }) => rel.startsWith(base) && above(rel.slice(base.length)).some((p) => tests.some((re) => re.test(p))));
  const left = dart.filter((rel) => !out(rel));
  if (!left.length) return unknown(`${OPTIONS} excludes every Dart file (${dart.length}), so dart analyze reads none and its silence proves nothing`);
  const doubts = options.flatMap((o) => o.unread);
  return doubts.length ? unknown(...doubts.map((d) => `it is not known which files are excluded: ${d}`)) : nothing;
}
