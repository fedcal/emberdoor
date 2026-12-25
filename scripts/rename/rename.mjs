#!/usr/bin/env node
/**
 * Rename the product, from one map (scripts/rename/map.json). Node standard library only.
 *
 *   node rename.mjs --inventory [--json] [--root <dir>]   count every match by class and kind
 *   node rename.mjs             [--root <dir>]            preview: what would change, writes nothing
 *   node rename.mjs --apply     [--root <dir>]            rewrite and move tracked files
 *   node rename.mjs --check     [--root <dir>]            exit 1 when an old name is left that should not be
 *
 * One function, classify(), decides every match. The inventory counts its answers, the rewrite
 * applies them and the check reports what the rewrite would still do, so the three cannot disagree.
 * It reads the files git tracks and leaves commits, branches and the index to the caller.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from '../lib/entry.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function loadMap(file = path.join(HERE, 'map.json')) {
  const source = fs.readFileSync(file, 'utf8');
  const { to } = JSON.parse(source);
  if (!/^[a-z][a-z0-9]*$/.test(to)) throw new Error(`the new name must be lower-case letters and digits: ${to}`);
  const raw = JSON.parse(source.replaceAll('$to', to).replaceAll('$To', to[0].toUpperCase() + to.slice(1)));
  const published = raw.publishedSchemas.map((s) => s.replace(/\./g, '\\.')).join('|');
  const re = (s, flags = 'g') => new RegExp(s.replace('$PUBLISHED', published), flags);
  return {
    ...raw,
    word: new RegExp(raw.from, 'gi'),
    neverTouch: raw.neverTouch.map((s) => re(s, '')),
    compatPaths: raw.compatPaths.map((s) => re(s, '')),
    keepLines: raw.keepLines.map((k) => ({ path: re(k.path, ''), re: re(k.re, '') })),
    requires: raw.requires.map((r) => ({ ...r, path: re(r.path, '') })),
    historyPaths: raw.historyPaths.map((s) => re(s, '')),
    historySections: raw.historySections.map((s) => ({ path: re(s.path, ''), from: re(s.from, 'm') })),
    rules: raw.rules.map((r) => ({ ...r, re: re(r.re, r.flags ?? 'gm'), path: r.path ? re(r.path, '') : null })),
    keepSegments: raw.paths.keep.map((s) => re(s, '')),
    articleSkipPath: re(raw.articles.skipPath, ''),
    articleSkipLine: re(raw.articles.skipLine, ''),
    edits: raw.edits.map((e) => ({ ...e, path: re(e.path, '') })),
    frozenPath: new RegExp(`^plugins/[a-z]+-core/schemas/(?:${published})\\.schema\\.json$`),
  };
}

const sameCase = (found, to) => {
  if (found === found.toUpperCase()) return to.toUpperCase();
  if (found[0] === found[0].toUpperCase()) return to[0].toUpperCase() + to.slice(1);
  return to;
};

/** First words of a stub written by stubs.mjs: such a file belongs at the old path. */
export const STUB_MARK = '// Stub at an old path.';
const isStub = (text) => /^(?:#![^\n]*\n)?\/\/ Stub at an old path\./.test(text);

const isBinary = (buf) => buf.subarray(0, 8000).includes(0);
const any = (list, s) => list.some((r) => r.test(s));

/** Where the history part of a file starts, or Infinity. */
function historyStart(rel, text, map) {
  if (any(map.historyPaths, rel)) return 0;
  for (const s of map.historySections) {
    if (!s.path.test(rel)) continue;
    const m = s.from.exec(text);
    if (m) return m.index;
  }
  return Infinity;
}

/** JSON Schema keys that change what a document must contain. */
const inAcceptedValue = (line) => /"(?:enum|const|pattern|default)"/.test(line);

/**
 * Every match of the old name in `text`: [{ index, found, class, kind, rule }], in order. A match
 * under a rule that replaces a whole address also has `span`, what to replace, and `with`.
 */
export function classify(rel, text, map) {
  const hits = [...text.matchAll(map.word)].map((m) => ({ index: m.index, found: m[0] }));
  if (!hits.length) return hits;
  const cut = historyStart(rel, text, map);
  const frozen = map.frozenPath.test(rel);
  const kept = map.keepLines.filter((k) => k.path.test(rel));
  const pending = new Map(hits.map((h) => [h.index, h]));
  const decide = (h, cls, kind, rule) => { Object.assign(h, { class: cls, kind, rule }); pending.delete(h.index); };

  for (const h of hits) {
    const lineStart = text.lastIndexOf('\n', h.index) + 1;
    const line = text.slice(lineStart, (text.indexOf('\n', h.index) + 1 || text.length + 1) - 1);
    if (any(map.neverTouch, rel)) decide(h, 'compat', 'file the script never writes', 'never-touch');
    else if (any(map.compatPaths, rel)) decide(h, 'compat', 'compatibility module or upgrade page', 'compat-path');
    else if (frozen) decide(h, inAcceptedValue(line) ? 'vnext' : 'frozen', 'schema file', 'published-schema');
    else if (kept.some((k) => k.re.test(line))) decide(h, 'history', 'line about the old name itself', 'keep-line');
  }
  for (const rule of map.rules) {
    if (!pending.size) break;
    if (rule.path && !rule.path.test(rel)) continue;
    for (const m of text.matchAll(rule.re)) {
      const end = m.index + m[0].length;
      for (const h of [...pending.values()]) {
        if (h.index < m.index || h.index + h.found.length > end) continue;
        decide(h, rule.class, rule.kind, rule.id);
        if (rule.with !== undefined) Object.assign(h, { span: [m.index, end], with: rule.with });
      }
    }
  }
  // History wins over "rename", never over third party or compat, which stay as they are anyway.
  for (const h of hits) if (h.index >= cut && h.class === 'rename') h.class = 'history';
  return hits;
}

/** "a Foundry gate" -> "an Emberdoor gate", in an English line, when the new name starts with a vowel. */
function fixArticle(before, rel, line, map) {
  if (!/^[aeiou]/.test(map.to)) return before;
  const m = /(^|[^\w'’-])([Aa])( [`"'*_[(]*)$/.exec(before);
  if (!m || map.articleSkipPath.test(rel) || map.articleSkipLine.test(line)) return before;
  return `${before.slice(0, m.index)}${m[1]}${m[2]}n${m[3]}`;
}

function marketplaceRenames(text, map) {
  const doc = JSON.parse(text);
  const renames = { ...doc.renames };
  for (const short of map.releasedPlugins) {
    const [old, now] = [`${map.from}-${short}`, `${map.to}-${short}`];
    if (!(old in renames) && doc.plugins.some((p) => p.name === now)) renames[old] = now;
  }
  if (JSON.stringify(renames) === JSON.stringify(doc.renames ?? {})) return text;
  return `${JSON.stringify({ ...doc, renames }, null, 2)}\n`;
}

/** The new text of a file. Pure: same path, text and map, same answer. */
export function rewrite(rel, text, map) {
  let out = '';
  let at = 0;
  for (const h of classify(rel, text, map)) {
    if (h.class !== 'rename') continue;
    const lineStart = text.lastIndexOf('\n', h.index) + 1;
    const lineEnd = text.indexOf('\n', h.index);
    const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd);
    const [from, end] = h.span ?? [h.index, h.index + h.found.length];
    out += text.slice(at, from);
    if (!h.span) out = fixArticle(out, rel, line, map);
    out += h.with ?? sameCase(h.found, map.to);
    at = end;
  }
  out += text.slice(at);
  if (any(map.neverTouch, rel)) return text;
  const newRel = renamePath(rel, map);
  for (const e of map.edits) {
    if (!e.path.test(newRel)) continue;
    out = e.do === 'marketplace-renames' ? marketplaceRenames(out, map) : out.replaceAll(e.from, () => e.to);
  }
  return out;
}

/** The new path of a file. */
export function renamePath(rel, map) {
  if (/^scripts\/rename\//.test(rel)) return rel;
  return rel.split('/').map((seg) => (any(map.keepSegments, seg) ? seg : seg.replace(map.word, (f) => sameCase(f, map.to)))).join('/');
}

/**
 * Tracked files, as [relative path, absolute path], links and submodules left out. With `others`,
 * also the files git does not track yet and does not ignore: a file just moved is one of them until
 * `git add`, and a check that skipped it would call an unchecked tree clean.
 */
export function trackedFiles(root, { others = false } = {}) {
  const list = ['-C', root, 'ls-files', '-z', '--cached', ...(others ? ['--others', '--exclude-standard'] : [])];
  const out = execFileSync('git', list, { encoding: 'utf8', maxBuffer: 1 << 28 });
  return [...new Set(out.split('\0'))].filter(Boolean).map((rel) => [rel, path.join(root, rel)])
    .filter(([, abs]) => { try { return fs.lstatSync(abs).isFile(); } catch { return false; } });
}

/** Files the new name needs and the tree lacks: [{ rel, to, text }]. */
const missingFiles = (root, map) => map.creates
  .filter((c) => fs.existsSync(path.join(root, c.beside)) && !fs.existsSync(path.join(root, c.path)))
  .map((c) => ({ rel: c.path, to: c.path, text: c.text ?? fs.readFileSync(path.join(HERE, c.from), 'utf8') }));

/**
 * What the rename does to a tree: { files, matches, binary, blocked, read }. Writes nothing.
 * `blocked` names the files that must read the old name from the compatibility module first.
 */
export function plan(root, map, options) {
  const files = missingFiles(root, map);
  const matches = [];
  const binary = [];
  const blocked = [];
  const tracked = trackedFiles(root, options);
  for (const [rel, abs] of tracked) {
    const to = renamePath(rel, map);
    const buf = fs.readFileSync(abs);
    if (isBinary(buf)) {
      if (map.word.test(rel)) binary.push(rel);
      map.word.lastIndex = 0;
      if (to !== rel) files.push({ rel, to, text: null });
      continue;
    }
    const text = buf.toString('utf8');
    if (!Buffer.from(text, 'utf8').equals(buf)) { binary.push(rel); continue; }
    if (isStub(text)) continue;
    blocked.push(...map.requires.filter((r) => r.path.test(rel) && !text.includes(r.has)).map((r) => `${rel}: ${r.why}`));
    for (const h of classify(rel, text, map)) matches.push({ rel, line: text.slice(0, h.index).split('\n').length, ...h });
    const next = rewrite(rel, text, map);
    if (next !== text || to !== rel) files.push({ rel, to, text: next === text ? null : next });
  }
  return { files, matches, binary, blocked, read: tracked.length };
}

/** Apply a plan. Refuses the whole move when a target exists already or a file is blocked. */
export function apply(root, { files, blocked = [] }) {
  if (blocked.length) throw new Error(`nothing was written:\n  ${blocked.join('\n  ')}`);
  const clash = files.filter((f) => f.to !== f.rel && fs.existsSync(path.join(root, f.to)));
  if (clash.length) throw new Error(`both names exist, nothing was written: ${clash.map((f) => f.to).join(', ')}`);
  const dirs = new Set();
  for (const f of files) {
    const from = path.join(root, f.rel);
    const to = path.join(root, f.to);
    if (f.text !== null) {
      fs.mkdirSync(path.dirname(from), { recursive: true });
      fs.writeFileSync(from, f.text);
    }
    if (to === from) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    dirs.add(path.dirname(from));
  }
  for (let d of [...dirs].sort((a, b) => b.length - a.length)) {
    while (d !== root && fs.existsSync(d) && !fs.readdirSync(d).length) { fs.rmdirSync(d); d = path.dirname(d); }
  }
}

export function countBy(matches, keys) {
  const out = {};
  for (const m of matches) { const k = keys.map((x) => m[x]).join(' | '); out[k] = (out[k] || 0) + 1; }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

function main(argv) {
  const flag = (f) => argv.includes(f);
  const at = argv.indexOf('--root');
  const root = path.resolve(at === -1 ? path.join(HERE, '..', '..') : argv[at + 1]);
  const known = new Set(['--inventory', '--json', '--apply', '--check', '--root']);
  const bad = argv.filter((a, i) => !(known.has(a) || (at !== -1 && i === at + 1)));
  if (bad.length) { console.error(`unknown argument: ${bad.join(' ')}`); return 2; }
  const map = loadMap();
  const p = plan(root, map, { others: flag('--check') });
  if (!p.read) { console.error(`no tracked file could be read in ${root}`); return 2; }

  if (flag('--inventory')) {
    const result = { total: p.matches.length, files: new Set(p.matches.map((m) => m.rel)).size,
      byClass: countBy(p.matches, ['class']), byKind: countBy(p.matches, ['class', 'kind']),
      pathsRenamed: p.files.filter((f) => f.to !== f.rel).length, skippedBinary: p.binary };
    if (flag('--json')) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(`${result.total} matches in ${result.files} files; ${result.pathsRenamed} files change path`);
      for (const [k, n] of Object.entries(result.byClass)) console.log(`${String(n).padStart(7)}  ${k}`);
      console.log('');
      for (const [k, n] of Object.entries(result.byKind)) console.log(`${String(n).padStart(7)}  ${k}`);
    }
    return 0;
  }
  if (flag('--check')) {
    const left = p.matches.filter((m) => m.class === 'rename');
    for (const m of left.slice(0, 50)) console.error(`${m.rel}:${m.line}: old name (${m.kind})`);
    for (const f of p.files.filter((x) => x.to !== x.rel).slice(0, 50)) console.error(`${f.rel}: old name in the path`);
    for (const b of p.blocked) console.error(b);
    if (p.files.length || left.length || p.blocked.length) {
      console.error(`rename check: ${left.length} old names and ${p.files.length} files still to change`);
      return 1;
    }
    console.log(`rename check: clean, ${p.read} files read; ${p.matches.length} old names kept on purpose (${Object.entries(countBy(p.matches, ['class'])).map(([k, n]) => `${k} ${n}`).join(', ')})`);
    return 0;
  }
  const moved = p.files.filter((f) => f.to !== f.rel).length;
  const edited = p.files.filter((f) => f.text !== null).length;
  if (!flag('--apply')) {
    console.log(`preview: ${edited} files would be rewritten and ${moved} moved; nothing was written. Use --apply.`);
    return 0;
  }
  try { apply(root, p); } catch (e) { console.error(e.message); return 1; }
  console.log(`rewrote ${edited} files, moved ${moved}`);
  if (p.files.length) {
    console.log('Now regenerate, in this order:');
    for (const r of map.regenerate) console.log(`  ${r.cwd ? `(cd ${r.cwd} && ${r.run.join(' ')})` : r.run.join(' ')}   # ${r.why}`);
  }
  return 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
