#!/usr/bin/env node
/**
 * doc-normalise — bring the existing documents of a project into one format (ROADMAP M137).
 *
 *   node doc-normalise.mjs detect|plan|apply [--root <dir>] [--json]
 *   node doc-normalise.mjs constructs
 *
 * Needs the inventory: run `emberdoor inventory build` first. `detect` changes nothing; `plan` changes
 * no document and writes only its record beside the inventory. `apply` writes what the last plan
 * showed, makes no commit, and writes nothing when a document is uncommitted or changed since the plan.
 *
 * EXIT CODES  0 done, or nothing to change · 1 a document could not be converted or a conversion lost
 * something · 2 could not measure or refused: no inventory, no plan, disagreeing declarations.
 * With `names`, `layout` or `frontMatter` in research.documents, documents are also renamed, moved and given
 * their missing keys, with the links and the build and site files that name them (REQ-ADOPT-023).
 * With `converter` or `modelPass`, a document that is left whole gets a second try by pandoc or by a model, off by default;
 * the plan says who made each text, and `plan --model` is the only call that sends a document (REQ-ADOPT-022).
 * Node >= 22, standard library only. No file of the project is executed. git is asked one question,
 * whether it ignores a new name (`check-ignore`, which reads ignore files and runs nothing of the project).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { stateBase, stateName } from '../../../lib/state-folders.mjs';
import { startedDirectly } from '../../../lib/entry.mjs';
import { runGitWhole } from '../../../lib/safe-git.mjs';
import { checkAnchors, checkLinks, readLinks, treeOf } from './lib/consistency-checks.mjs';
import { CouldNotMeasure, detect, protection, readText } from './lib/doc-detect.mjs';
import { assistSettings, estimateLines, helpers } from './lib/doc-assist.mjs';
import { foundByName, isSiteFile, movesOf, namedWithoutEnding, pathMap, referencesIn, retarget, structureOf, tiedToFolder, withKeys } from './lib/doc-structure.mjs';
import { CONVERTERS, TABLES, attempt, headingStyle, lineEnds, lossOf, outsideCode, restyleHeadings } from './lib/doc-convert.mjs';

const USAGE = 'usage: node doc-normalise.mjs detect|plan|apply [--root <dir>] [--json] [--model] | constructs';
const posix = path.posix;
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const show = (s) => String(s).replace(/[\x00-\x1f\x7f-\x9f]/g, '?');

export const constructsPage = () => `# Constructs that are converted\n\nPrinted by \`node doc-normalise.mjs constructs\` from the tables the converters read. A document with\nany other construct is left whole, and the plan names it and its line.\n${Object.entries(TABLES).map(([format, table]) => `\n## ${format}\n\n| Id | Construct |\n|---|---|\n${table.map((c) => `| ${c.id} | ${c.what.replace(/\|/g, '\\|')} |`).join('\n')}\n`).join('')}`;

function readJson(file, missing) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { throw new CouldNotMeasure(missing); }
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new CouldNotMeasure(`${path.basename(file)} is not valid JSON`); }
}

function settingsOf(root) {
  const file = path.join(stateBase(root), 'config.json');
  const cfg = fs.existsSync(file) ? readJson(file, 'the configuration cannot be read') : {};
  const d = cfg.research?.documents ?? {};
  const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  for (const [key, allowed] of [['format', ['markdown', 'restructuredtext', 'asciidoc']], ['headings', ['atx', 'setext']]]) {
    if (d[key] !== undefined && !allowed.includes(d[key])) throw new CouldNotMeasure(`research.documents.${key} must be one of ${allowed.join(', ')}`);
  }
  return { format: d.format, headings: d.headings, scopes: d.scopes ?? {}, never: strings(d.never), protectedPaths: strings(cfg.protectedPaths), structure: structureOf(d), assist: assistSettings(d) };
}

/** Whether the file is the one the last commit holds, judged from the id the inventory kept. */
function isCommitted(entry, bytes) {
  if (entry.git !== 'unchanged' || !entry.id) return false;
  return crypto.createHash(entry.id.length === 64 ? 'sha256' : 'sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex') === entry.id;
}

const escaped = (text) => text.replace(/[.+*?^${}()|[\]\\]/g, '\\$&');

/**
 * The first line that still names the document, or null. `texts` are all the scanned files as they
 * would be after the run. A name is the file's name, written plainly or percent-encoded; in a
 * reStructuredText file also the bare name a `toctree` or a `:doc:` role writes.
 */
function namedBy(texts, rel) {
  const name = posix.basename(rel);
  const stem = name.slice(0, name.length - posix.extname(name).length);
  const full = new RegExp(`(?<![\\w.-])(${escaped(name)}|${escaped(encodeURIComponent(name))})(?![\\w-])`);
  const bare = new RegExp(`:doc:\`[^\`]*(?<![\\w-])${escaped(stem)}>?\`|^\\s+(?:[^<\\n]*<)?(?:[\\w./-]*/)?${escaped(stem)}>?\\s*$`);
  for (const [file, text] of texts) {
    if (file === rel) continue;
    const toc = /\.rst$/i.test(file) && /^\.\. toctree::|:doc:`/m.test(text);
    const at = text.split('\n').findIndex((l) => full.test(l) || (toc && bare.test(l)));
    if (at >= 0) return `${file}:${at + 1}`;
  }
  return null;
}

const lstat = (file) => { try { return fs.lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** The first folder on the way to `rel` that is a link or a file, or null. */
export function linkedParent(root, rel) {
  const parts = rel.split('/').slice(0, -1);
  for (let n = 1; n <= parts.length; n += 1) {
    const dir = parts.slice(0, n).join('/');
    const stat = lstat(path.join(root, dir));
    if (stat && !stat.isDirectory()) return dir;
  }
  return null;
}

/** 'no' only when git says so; anything else is a doubt. */
function ignored(root, rel) {
  try {
    runGitWhole(root, ['check-ignore', '-q', '--no-index', '--', rel], { timeoutMs: 20_000 });
    return 'yes';
  } catch (e) {
    return e.status === 1 ? 'no' : 'unknown';
  }
}

/** Why a new name cannot be taken, or null. A link counts as something there, dangling or not. */
export function blocked(root, to, from) {
  if (linkedParent(root, to)) return `a folder on the way to ${to} is a link`;
  if (lstat(path.join(root, to))) return from && from !== to && from.toLowerCase() === to.toLowerCase() ? `only the case of ${to} differs, and this disk does not tell the two apart; use \`git mv\`` : `${to} already exists`;
  const answer = ignored(root, to);
  if (answer === 'yes') return `git ignores ${to}, so the next commit would lose the document`;
  return answer === 'unknown' ? `git could not say whether it ignores ${to}` : null;
}

/** Rewrites the links of a Markdown text, outside its code. */
const rewriteLinks = (text, map) => outsideCode(text, /(\]\(\s*<?|^ {0,3}\[[^\]]+\]:[ \t]*<?)([^\s()<>]+)/g, (_, a, target) => a + map(target));

/** The broken links and anchors of a tree of these paths, by the document consistency check. */
function broken(paths, texts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-normalise-'));
  try {
    for (const rel of paths) {
      const full = path.join(dir, rel);
      try {
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, texts.get(rel) ?? '');
      } catch { /* a name this disk cannot hold is then a broken link on both sides */ }
    }
    const held = new Set(paths);
    const tree = treeOf([...texts].filter(([name]) => held.has(name)));
    const links = readLinks(dir, tree);
    return [...checkLinks(links), ...checkAnchors(tree, links)];
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** The same document by the helpers the project turned on, the first whose output holds everything; else `result`. */
function assisted(result, helps, doc, source, finish) {
  const said = [];
  let waits = false;
  for (const h of helps) {
    const made = h.make(doc, source.replaceAll('\r\n', '\n'));
    if (made.waits) { waits = true; continue; }
    const out = made.no ? { no: made.no } : finish(made);
    if (out.text !== undefined) return { ...out, by: h.by };
    said.push(out.no ?? `the output of ${h.by} was discarded: content would be lost at ${out.lost}`);
  }
  return { left: [result.left, ...said].join('; '), waits };
}

/** One document converted: `{ text }`, `{ left }` with the reason, or `{ lost }`. */
function convert(doc, source, style, moves, converters, helps = []) {
  const run = doc.format === 'markdown' ? () => ({ text: restyleHeadings(source, style), consumed: [] }) : () => converters[doc.format](source);
  // A converted document takes the heading style of the project, so that a second plan is empty,
  // and keeps its line ends.
  const ends = lineEnds(source);
  if (ends === null) return { left: 'its line ends are mixed, so it is not rewritten' };
  const result = attempt(() => {
    if (doc.format === 'markdown') return run();
    const out = converters[doc.format](source.replaceAll('\r\n', '\n'));
    return { ...out, text: restyleHeadings(out.text, style).replaceAll('\n', ends) };
  });
  const map = retarget(doc.path, moves);
  const left = result.outside && { left: `outside the published list: ${result.outside.construct} at line ${result.outside.line}` };
  if (left) return assisted(left, helps, doc, source, (made) => finished({ ...made, text: restyleHeadings(made.text, style).replaceAll('\n', ends) }, doc, source, map));
  return finished(result, doc, source, map);
}

/** The links of a converted text led to their new places, and the text measured against the document. */
function finished(result, doc, source, map) {
  const text = rewriteLinks(result.text, map);
  const loss = lossOf(source, { ...result, text }, doc.format, map);
  // The text without the links that were rewritten: what is left may still name a moved document.
  const rest = rewriteLinks(result.text, (target) => (map(target) === target ? target : ''));
  return loss ? { lost: `${doc.path}:${loss.line}: ${loss.what}` } : { text, rest, consumed: [...(result.markup ?? []), ...result.consumed.flatMap((c) => c.words.map((w) => `${w} (line ${c.line})`))] };
}

/** A message of the consistency check, comparable across the rename of a document. */
const key = (file, message) => `${file} ${message.replace(/\.rst\b/g, '.md')}`;
/** The message about a link as it reads once the link is rewritten. */
function afterMoves(file, message, moves) {
  const m = /^(.*?)( does not exist$|: no heading or id in )(.*)$/.exec(message);
  if (!m) return message;
  const name = /^(.*)( has that anchor)$/.exec(m[3]);
  return retarget(file, moves)(m[1]) + m[2] + (name ? (moves.get(name[1]) ?? name[1]) + name[2] : m[3]);
}

/** Adds to `moves` the names and folders the project asked for, and to `stays` why a document does not take them. */
function addStructure({ root, settings, scopes, candidates, moves, stays, sources }) {
  const wanted = new Map();
  for (const d of candidates) {
    const now = moves.get(d.path) ?? d.path;
    const to = movesOf(now, settings.structure);
    const known = foundByName(d.path);
    if (known && (to !== now || settings.structure.frontMatter.length)) stays.set(d.path, `found by its name (${known}), so it is not renamed, moved or given a key`);
    else if (to !== now) wanted.set(d, to);
  }
  const taken = (to) => [...wanted.values()].filter((t) => t.toLowerCase() === to.toLowerCase()).length > 1;
  const names = [...scopes.keys()].sort((a, b) => b.length - a.length);
  const structural = new Set();
  for (const [d, to] of wanted) {
    const scope = scopes.get(names.find((s) => s === '.' || to.startsWith(`${s}/`)) ?? d.scope);
    const tied = d.format === 'markdown' && posix.dirname(to) !== posix.dirname(d.path) ? tiedToFolder(sources.get(d.path)) : null;
    const why = taken(to) ? `another document would take the name ${to}`
      : scope.format !== 'markdown' ? `the target of the scope of ${to} is ${scope.format ?? 'not settled'}`
        : tied ? `it holds ${tied}` : blocked(root, to, d.path);
    if (why) stays.set(d.path, `not moved to ${to}: ${why}`);
    else { moves.set(d.path, to); structural.add(d.path); }
  }
  return structural;
}

/** The text of bytes that are UTF-8, or null: what cannot be written back as it was is never rewritten. */
export function utf8(bytes) {
  if (bytes.includes(0)) return null; // UTF-16 and binary
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

function inventoryOf(root) {
  const inventory = readJson(path.join(stateBase(root), 'inventory', 'inventory.json'), 'there is no inventory; run `emberdoor inventory build`');
  if (!Array.isArray(inventory.entries)) throw new CouldNotMeasure('the inventory has no entries');
  return inventory;
}

/** `{ format, step, evidence }` for a document that is to stand at `rel`, there or not. */
export const targetFor = (root, rel) => detect(root, inventoryOf(root), settingsOf(root)).targetFor(rel);

/** Everything a run would do. Reads only. */
export function plan(root, { converters = CONVERTERS, send = false } = {}) {
  const inventory = inventoryOf(root);
  const settings = settingsOf(root);
  const { documents, scopes, conflicts } = detect(root, inventory, settings);
  const bytesOf = new Map(documents.map((d) => [d.path, readText(root, d.path)]).filter(([, b]) => b));
  const sources = new Map([...bytesOf].map(([file, b]) => [file, utf8(b)]).filter(([, t]) => t !== null));
  const markdown = documents.filter((d) => d.format === 'markdown' && sources.has(d.path));
  const styles = markdown.map((d) => headingStyle(sources.get(d.path))).filter(Boolean);
  const style = settings.headings ?? (styles.filter((s) => s === 'setext').length * 2 > styles.length ? 'setext' : 'atx');
  const styleStep = settings.headings ? 'setting' : styles.length ? 'majority' : 'default';

  const helps = helpers(root, settings.assist, { send, folder: (name) => ownFile(root, path.join(path.dirname(planFile(root)), name)) });
  const waiting = new Map();
  const left = new Map();
  const leave = (doc, reason, unconvertible = false) => left.set(doc.path, { path: doc.path, format: doc.format, reason, unconvertible });
  const candidates = documents.filter((d) => {
    const target = scopes.get(d.scope).format;
    if (d.protected) leave(d, d.protected);
    else if (!target) leave(d, 'the declarations of its scope disagree');
    else if (bytesOf.has(d.path) && !sources.has(d.path)) leave(d, 'it is not UTF-8 text, so it is never rewritten; save it as UTF-8 first', true);
    else if (d.ambiguous) leave(d, `ambiguous: ${d.evidence.join(', ')}`, true);
    else if (target !== 'markdown') { if (d.format !== target) leave(d, `the target of its scope is ${target}, not Markdown`); }
    else if (d.entry.leftOut === 'credential') leave(d, 'it holds what looks like a secret, so it is neither shown nor rewritten', true);
    else if (d.format !== 'markdown' && !converters[d.format]) leave(d, `no converter for ${d.format}`, true);
    else return true;
    return false;
  });
  const renamed = (d) => (/\.mdx?$/i.test(d.path) ? d.path : `${d.path.slice(0, d.path.length - posix.extname(d.path).length)}.md`);
  const moves = new Map();
  for (const d of candidates.filter((c) => renamed(c) !== c.path)) {
    const why = blocked(root, renamed(d));
    if (why) leave(d, why, true);
    else moves.set(d.path, renamed(d));
  }
  const stays = new Map();
  const structural = addStructure({ root, settings, scopes, candidates: candidates.filter((c) => !left.has(c.path)), moves, stays, sources });
  /** Takes back a name or a folder; a converted document keeps the ending of its new format. */
  const unmove = (d, why) => {
    stays.set(d.path, `not moved to ${moves.get(d.path)}: ${why}`);
    structural.delete(d.path);
    if (renamed(d) === d.path) moves.delete(d.path); else moves.set(d.path, renamed(d));
  };

  const texts = new Map(markdown.map((d) => [d.path, sources.get(d.path)]));
  const paths = inventory.entries.map((e) => e.path);
  const sites = inventory.entries.filter((e) => e.state === 'scanned' && e.leftOut !== 'credential' && isSiteFile(e.path) && !documents.some((d) => d.path === e.path) && !protection(e.path, e, null, settings));
  // What every scanned file says now; a changed document says something else after the run.
  const scanned = inventory.entries.filter((e) => e.state === 'scanned' && e.path !== movedFile(root));
  const now = new Map(scanned.map((e) => [e.path, readText(root, e.path)?.toString('utf8') ?? '']));
  let changes;
  let lost;
  // A document that cannot be converted keeps its name, so the links to it are computed again.
  for (;;) {
    changes = [];
    lost = [];
    let again = false;
    for (const d of candidates.filter((c) => !left.has(c.path))) {
      const source = sources.get(d.path);
      const result = convert(d, source, style, moves, converters, helps);
      if (result.waits) waiting.set(d.path, { path: d.path, tokens: d.entry.tokens ?? 0 });
      if (result.lost) lost.push(result.lost);
      else if (result.left) { leave(d, result.left, true); again = moves.delete(d.path) || again; }
      else {
        const keyed = settings.structure.frontMatter.length && !foundByName(d.path) ? withKeys(result.text, settings.structure.frontMatter) : { text: result.text, added: [] };
        if (keyed.left) stays.set(d.path, `no key was added: ${keyed.left}`);
        const { text = result.text, added = [] } = keyed;
        if (text !== source || moves.has(d.path)) changes.push({ from: d.path, to: moves.get(d.path) ?? d.path, format: d.format, source, text, rest: result.rest, by: result.by, added, moved: structural.has(d.path), consumed: result.consumed, entry: d.entry });
      }
    }
    if (again) continue;
    const placed = new Map([...moves].filter(([from]) => structural.has(from)));
    for (const e of placed.size ? sites : []) {
      const bytes = readText(root, e.path);
      const source = bytes && utf8(bytes);
      const found = source ? referencesIn(e.path, source, placed, new Set(paths)) : { count: 0 };
      if (!found.count) continue;
      bytesOf.set(e.path, bytes);
      changes.push({ from: e.path, to: e.path, format: 'reference', source, text: found.text, rest: found.rest, count: found.count, added: [], consumed: [], entry: e });
    }
    // A document that any file still names, after the run, keeps its name: a doubt means it stays.
    const then = new Map(now);
    for (const c of changes) then.set(c.from, c.rest);
    for (const [from] of moves) {
      const by = namedBy(then, from) ?? (structural.has(from) ? namedWithoutEnding(then, from) : null);
      if (!by) continue;
      const d = candidates.find((c) => c.path === from);
      if (structural.has(from)) { unmove(d, `a file still names it, at ${by}`); again = true; continue; }
      leave(d, `a file still names it, at ${by}`);
      moves.delete(from);
      again = true;
    }
    if (again) continue;
    const already = new Set(broken(paths, texts).map((f) => key(moves.get(f.file) ?? f.file, afterMoves(f.file, f.message, moves))));
    const after = new Map([...texts].filter(([file]) => !moves.has(file)));
    for (const c of changes) if (c.format !== 'reference') after.set(c.to, c.text);
    // The check reads Markdown only, so a link of another format that led nowhere is looked up here.
    const ledNowhere = (f) => {
      const source = changes.find((c) => c.to === f.file && c.format !== 'markdown');
      const target = / does not exist$/.test(f.message) && f.message.replace(/ does not exist$/, '').split(/[#?]/)[0];
      if (!source || !target) return false;
      const at = posix.normalize(posix.join(posix.dirname(source.from), target));
      return !paths.some((p) => p === at || (moves.get(p) === at) || p.startsWith(`${at}/`));
    };
    const fresh = broken(paths.map((p) => moves.get(p) ?? p), after).filter((f) => !already.has(key(f.file, f.message)) && !ledNowhere(f));
    const culprits = changes.filter((c) => c.format !== 'reference' && fresh.some((f) => f.file === c.to || f.message.includes(posix.basename(c.to))));
    if (!culprits.length) break;
    for (const c of culprits) {
      const broke = `${fresh[0].file}:${fresh[0].line} ${fresh[0].message}`;
      if (c.moved) { unmove(candidates.find((d) => d.path === c.from), `it would break a link: ${broke}`); continue; }
      leave({ path: c.from, format: c.format }, `converting it would break a link: ${broke}`, true);
      moves.delete(c.from);
    }
  }
  if (!documents.length) throw new CouldNotMeasure('the inventory lists no document, so nothing was measured');
  for (const c of changes) Object.assign(c, { before: sha(c.source), after: sha(c.text), committed: isCommitted(c.entry, bytesOf.get(c.from)) });
  return { waiting: [...waiting.values()], documents, conflicts, changes, lost, moves, stays, left: [...left.values()], scopes: Object.fromEntries(scopes), headings: { style, step: styleStep } };
}

/** `password: value` and its like, which the scanner may not know: the value is not printed. */
const SECRET_WORD = /((?:password|passwd|pwd|passphrase|secret|token|api[-_ ]?key)[\w-]*["'`*_]{0,3}[ \t]*(?::=|=>|==|[:=])[`*_]{0,3}[ \t]*|\bBearer[ \t]+)(?!\[masked\]|Bearer\b)("[^"]*"|'[^']*'|(?:Bearer[ \t]+)?\S+)/gi;

/**
 * The changed lines, old then new, and every one of them. The shortest form is worked out when the
 * changed part is small enough; a longer one is printed as all of the old and then all of the new.
 */
function diff(a, b) {
  const x = a.split(/\r?\n/);
  const y = b.split(/\r?\n/);
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head += 1;
  let tail = 0;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail += 1;
  const [old, now] = [x.slice(head, x.length - tail), y.slice(head, y.length - tail)];
  let masked = 0;
  const hide = (text) => text.replace(SECRET_WORD, (m, word) => { masked += 1; return `${word}[masked]`; });
  const line = (mark) => (text) => `${mark} ${hide(text).split('\t').map(show).join('\t')}`;
  const said = (rows) => (masked ? [...rows, `  (${masked} value(s) after a word like password or token are masked here; the file keeps them)`] : rows);
  const out = a.includes('\r\n') ? ['  (CRLF line ends)'] : [];
  if (old.length * now.length > 4e6) return said([...out, ...old.map(line('-')), ...now.map(line('+'))]);
  const t = Array.from({ length: old.length + 1 }, () => new Uint32Array(now.length + 1));
  for (let i = old.length - 1; i >= 0; i -= 1) for (let j = now.length - 1; j >= 0; j -= 1) t[i][j] = old[i] === now[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  for (let i = 0, j = 0; i < old.length || j < now.length;) {
    if (i < old.length && j < now.length && old[i] === now[j]) { i += 1; j += 1; } else if (j >= now.length || (i < old.length && t[i + 1][j] >= t[i][j + 1])) out.push(line('-')(old[i++]));
    else out.push(line('+')(now[j++]));
  }
  return said(out);
}

const planFile = (root) => path.join(stateBase(root), 'inventory', 'doc-plan.json');

/** Where the old and the new path of every moved document are kept; it is committed with the documents. */
const mapFile = (root) => path.join(stateBase(root), 'moved-documents.json');
const movedFile = (root) => path.relative(root, mapFile(root)).split(path.sep).join('/');

/** The record of the plan or the path map, refused when it or a folder above it is a link: a repository can carry one. */
function ownFile(root, file = planFile(root)) {
  const rel = path.relative(root, file).split(path.sep).join('/');
  const stat = lstat(file);
  if (linkedParent(root, rel) || (stat && !stat.isFile())) throw new CouldNotMeasure(`${rel} or a folder above it is a link, so it is not read or written`);
  return file;
}

function writeWhole(file, text) {
  const tmp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, text, { flag: 'wx' });
  fs.renameSync(tmp, file);
}

const record = (p) => p.changes.map(({ from, to, before, after }) => ({ from, to, before, after }));
const exitOf = (p) => (p.conflicts.length ? 2 : p.lost.length || p.left.some((l) => l.unconvertible) ? 1 : 0);

function planLines(p) {
  const out = estimateLines(p.waiting.map((w) => ({ ...w, path: show(w.path) })), false);
  out.push(...Object.entries(p.scopes).map(([scope, t]) => `scope ${show(scope)}: ${t.format ?? 'no target'} (step: ${t.step}; ${show(t.evidence)})`));
  out.push(`headings: ${p.headings.style} (step: ${p.headings.step})`);
  for (const c of p.changes) {
    if (c.format === 'reference') out.push(`update  ${show(c.from)}: ${c.count} reference${c.count === 1 ? '' : 's'}`);
    if (c.moved) out.push(`move    ${show(c.from)} -> ${show(c.to)}`);
    for (const a of c.added) out.push(`add key ${a.key} to ${show(c.from)}: ${a.value === null ? 'no value, for a person to write' : `${JSON.stringify(show(a.value))}, its first heading`}`);
    if (c.format !== 'markdown' && c.format !== 'reference') out.push(`convert ${show(c.from)} (${c.format}) -> ${show(c.to)} (markdown)${c.by ? ` BY ${c.by.toUpperCase()}: read it before you apply it` : ''}`);
    else if (!c.moved && !c.added.length && c.format === 'markdown') out.push(`convert ${show(c.from)} (markdown) -> ${show(c.to)} (markdown)`);
    if (!c.committed) out.push(`  NOT COMMITTED: apply will refuse ${show(c.from)}`);
    if (c.format !== 'reference') out.push(`consumed markup: ${c.consumed.join(', ') || 'no word'}`);
    out.push(...(c.source.endsWith('\n') === c.text.endsWith('\n') ? [] : [`  (the end of the file ${c.text.endsWith('\n') ? 'gains' : 'loses'} its line end)`]), ...(c.committed ? diff(c.source, c.text) : ['  diff not shown: it is not a committed file that the secret scanner passed']));
  }
  for (const [file, why] of p.stays) out.push(`stay    ${show(file)}: ${show(why)}`);
  const listed = new Set([...p.changes.map((c) => c.from), ...p.left.map((l) => l.path)]);
  out.push(...p.documents.filter((d) => !listed.has(d.path) && !p.stays.has(d.path)).map((d) => `keep    ${show(d.path)} (${d.format}): already as its scope asks`));
  out.push(...p.left.map((l) => `left    ${show(l.path)} (${l.format}): ${show(l.reason)}`), ...p.lost.map((l) => `LOST    ${show(l)}`));
  if (Object.values(p.scopes).some((t) => t.step === 'majority' && t.format !== 'markdown')) {
    out.push('To convert everything, set in config.json: "research": { "documents": { "format": "markdown" } }');
  }
  out.push(`${p.changes.length} document(s) to change, ${p.left.length} left as they are.`);
  return out;
}

/** What stands in the way of writing one change, or null. Nothing is written while any change has one. */
function obstacle(root, c) {
  const stat = lstat(path.join(root, c.from));
  if (!stat?.isFile() || linkedParent(root, c.from)) return `${c.from}: it is no longer a plain file`;
  const why = c.to === c.from ? null : blocked(root, c.to, c.from);
  if (why) return `${c.from}: ${why}`;
  try {
    fs.accessSync(path.join(root, c.from), fs.constants.W_OK);
    let dir = path.dirname(path.join(root, c.to));
    while (!lstat(dir)) dir = path.dirname(dir); // apply makes the folders that are missing
    fs.accessSync(dir, fs.constants.W_OK);
  } catch { return `${c.from}: the file or its folder cannot be written`; }
  return sha(fs.readFileSync(path.join(root, c.from))) === c.before ? null : `${c.from}: it changed since the plan`;
}

/**
 * Puts one new text in its place. The old file is moved aside first and compared again there, so a
 * save made since the check is found and put back, never overwritten or deleted.
 */
function swap(root, c, tmp, rename) {
  const from = path.join(root, c.from);
  const to = path.join(root, c.to);
  const held = `${from}.${crypto.randomBytes(6).toString('hex')}.orig`;
  fs.renameSync(from, held);
  const stop = (code) => { if (!lstat(from)) fs.renameSync(held, from); throw Object.assign(new Error(code), { code }); };
  if (sha(fs.readFileSync(held)) !== c.before) stop('CHANGED');
  if (lstat(to)) stop('EEXIST'); // saved under either name meanwhile
  try { rename(tmp, to); } catch (e) { stop(e.code ?? 'EIO'); }
  // Anything written into the old file through a handle still open is kept beside it.
  if (sha(fs.readFileSync(held)) === c.before) fs.unlinkSync(held);
}

/** Every new text is written aside first; only when all of them are does a document change. */
function writeAll(root, changes, rename) {
  const staged = [];
  const done = [];
  let at = null;
  try {
    for (const c of changes) {
      const tmp = path.join(root, `${c.to}.${crypto.randomBytes(6).toString('hex')}.tmp`);
      staged.push({ c, tmp });
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      fs.writeFileSync(tmp, c.text, { flag: 'wx', mode: fs.lstatSync(path.join(root, c.from)).mode });
    }
    for (const { c, tmp } of staged) {
      at = c;
      swap(root, c, tmp, rename);
      done.push(c);
    }
    return null;
  } catch (e) {
    for (const { tmp } of staged) fs.rmSync(tmp, { force: true });
    return { code: /^[A-Z_0-9]{1,40}$/.test(e?.code ?? '') ? e.code : 'internal error', done, at };
  }
}

/** A path as one word of a shell command. */
const quoted = (p) => (/^[\w./-]+$/.test(p) ? p : `'${show(p).replaceAll("'", "'\\''")}'`);

function halfWay({ code, done, at }) {
  const why = code === 'CHANGED' || code === 'EEXIST' ? [`${show(at.from)} changed while the run was writing, and was left as it is now.`] : [];
  if (!done.length) return { code: 2, lines: [`could-not-measure: a document could not be written (${code}).`, ...why, 'Nothing was written.'] };
  const fresh = done.filter((c) => c.to !== c.from).map((c) => quoted(c.to));
  return {
    code: 1,
    lines: [`stopped half way (${code}): some documents changed and some did not.`, ...why, `To go back: git restore -- ${done.map((c) => quoted(c.from)).join(' ')}`,
      ...(fresh.length ? [`and new files to delete: ${fresh.join(' ')}`] : [])],
  };
}

export function apply(root, { rename = fs.renameSync, ...options } = {}) {
  ownFile(root);
  const planned = readJson(planFile(root), 'there is no plan; run `doc-normalise.mjs plan` and read it');
  const p = plan(root, options);
  const no = (code, lines) => ({ code, lines: [...lines, 'Nothing was written.'] });
  if (p.lost.length) return no(1, p.lost.map((l) => `content would be lost: ${show(l)}`));
  if (p.conflicts.length) return no(2, ['could-not-measure: two declarations disagree']);
  if (JSON.stringify(planned.changes) !== JSON.stringify(record(p))) return no(2, ['could-not-measure: a document or a setting changed since the plan; run plan again']);
  const dirty = p.changes.filter((c) => !c.committed);
  if (dirty.length) return no(2, dirty.map((c) => `refused: ${show(c.from)} is uncommitted or untracked; commit it and build the inventory again`));
  const obstacles = p.changes.map((c) => obstacle(root, c)).filter(Boolean);
  if (obstacles.length) return no(2, obstacles.map((o) => `refused: ${show(o)}`));
  const placed = p.changes.some((c) => c.moved);
  const map = placed ? ownFile(root, mapFile(root)) : null;
  const known = map && lstat(map) ? readJson(map, 'the path map cannot be read').moved : {};
  if (known === null || typeof known !== 'object' || Object.values(known).some((v) => typeof v !== 'string')) return no(2, [`could-not-measure: ${movedFile(root)} is not a map of paths`]);
  const failed = writeAll(root, p.changes, rename);
  if (failed) return halfWay(failed);
  if (map) writeWhole(map, `${JSON.stringify({ about: 'Old path to new path of each document that doc-normalise moved.', moved: pathMap(known, p.moves) }, null, 2)}\n`);
  return {
    code: exitOf(p),
    lines: [...p.changes.map((c) => `written ${show(c.to)}`), ...(map ? [`written ${movedFile(root)}: the old and the new path of each document`] : []), `${p.changes.length} document(s) changed. No commit was made.`, ...p.left.filter((l) => l.unconvertible).map((l) => `not converted ${show(l.path)}: ${show(l.reason)}`)],
  };
}

export function main(argv, { out = console.log, errOut = console.error } = {}) {
  let args;
  try { args = parseArgs({ args: argv, allowPositionals: true, options: { root: { type: 'string' }, json: { type: 'boolean' }, model: { type: 'boolean' } } }); } catch { errOut(USAGE); return 2; }
  const [what, ...extra] = args.positionals;
  if (extra.length || !['detect', 'plan', 'apply', 'constructs'].includes(what)) { errOut(USAGE); return 2; }
  if (args.values.model && what !== 'plan') { errOut(USAGE); return 2; }
  if (what === 'constructs') { out(constructsPage().trimEnd()); return 0; }
  const root = path.resolve(args.values.root ?? '.');
  try {
    if (what === 'apply') {
      const result = apply(root);
      (result.code === 2 ? errOut : out)(result.lines.join('\n'));
      return result.code;
    }
    let p = plan(root);
    if (args.values.model) {
      if (!settingsOf(root).assist.model) throw new CouldNotMeasure('the model pass is off; the owner turns it on with "research": { "documents": { "modelPass": true } }');
      (args.values.json ? errOut : out)(estimateLines(p.waiting.map((w) => ({ ...w, path: show(w.path) })), true).join('\n') || 'model pass: no document waits for it');
      p = plan(root, { send: true });
    }
    if (what === 'detect') {
      const rows = p.documents.map(({ path: file, format, evidence, ambiguous, scope }) => ({ path: file, format: ambiguous ? 'ambiguous' : format, evidence, scope }));
      out(args.values.json ? JSON.stringify(rows, null, 2) : rows.map((r) => `${r.format.padEnd(16)} ${show(r.path)}  (${show(r.evidence.join(', '))})`).join('\n'));
      return 0;
    }
    if (p.conflicts.length) errOut(p.conflicts.map((c) => `could-not-measure: scope ${show(c.scope)}: ${c.declarations.map((d) => `${show(d.by)} declares ${d.format}`).join(' and ')}`).join('\n'));
    writeWhole(ownFile(root), `${JSON.stringify({ changes: record(p) }, null, 1)}\n`);
    out(args.values.json ? JSON.stringify({ ...p, documents: undefined, moves: undefined, stays: Object.fromEntries(p.stays), changes: record(p) }, null, 2) : planLines(p).join('\n'));
    return exitOf(p);
  } catch (e) {
    errOut(`could-not-measure: ${e instanceof CouldNotMeasure ? show(e.message) : `stopped (${/^[A-Z_0-9]{1,40}$/.test(e?.code ?? '') ? e.code : 'internal error'})`} [state folder ${stateName(root)}]`);
    return 2;
  }
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
