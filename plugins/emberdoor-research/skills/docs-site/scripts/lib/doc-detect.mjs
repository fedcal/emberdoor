/**
 * Which documents a project has, what format each is in and which format it should be in (ROADMAP
 * M137, REQ-ADOPT-007, -008, -012). The list of files is the one of `emberdoor inventory`: nothing is
 * walked here. A file's text is read as text and nothing of it is ever run, a Sphinx conf.py included.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readDocument } from './markdown.mjs';

export class CouldNotMeasure extends Error {}

const MAX_BYTES = 4_000_000;
const EXTENSIONS = {
  md: 'markdown', mdx: 'markdown', markdown: 'markdown', rst: 'restructuredtext', adoc: 'asciidoc', asciidoc: 'asciidoc',
  html: 'html', htm: 'html', org: 'org', wiki: 'mediawiki', mediawiki: 'mediawiki', docx: 'word-processor', doc: 'word-processor',
  odt: 'word-processor', rtf: 'word-processor', txt: 'plain-text', pdf: 'pdf',
};
export const FORMATS = [...new Set(Object.values(EXTENSIONS))];
const MAGIC = { pdf: /^%PDF-/, 'word-processor': /^(PK|\xd0\xcf\x11\xe0|\{\\rtf)/ };
const SIGNALS = [
  ['markdown', /^#{1,6} \S/], ['markdown', /\[[^\]\n]+\]\([^)\n]+\)/],
  ['restructuredtext', /^\.\. ([a-z-]+::|_[^:\n]+:)/],
  ['asciidoc', /^include::|^\[source[,\]]|^={2,6} [^=\n]*[^=\s]\s*$/],
  ['org', /^#\+(TITLE|BEGIN_|AUTHOR)/i],
  ['mediawiki', /^(={2,6}) [^=\n]+ \1\s*$/],
  ['html', /^\s*<(!doctype html|html)\b/i],
];
const PROTECTED = [
  [/(^|\/)(vendor|vendored|third[-_]party|node_modules)\//i, 'vendored or third-party'],
  [/(^|\/)(fixtures?|__fixtures__|testdata|tests?|__tests__)\//i, 'a test fixture'],
  [/(^|\/)(licen[cs]e|copying)([-_.][^/]*)?$/i, 'a licence or a notice'],
  // "notice" and "copyright" also start the names of ordinary pages: bare, with an extension, or in capitals.
  [/(^|\/)(notice|copyright)(\.[a-z]+)?$/i, 'a licence or a notice'],
  [/(^|\/)(NOTICE|COPYRIGHT)[-_][^/]*$/, 'a licence or a notice'],
];
const GENERATED = /@generated|do not edit|auto-?generated|this file is generated/i;

const posix = path.posix;
const extensionOf = (p) => posix.extname(p).slice(1).toLowerCase();
const isDocument = (e) => (Object.hasOwn(EXTENSIONS, extensionOf(e.path))
  ? !['build', 'data', 'environment'].includes(e.class)
  : ['document', 'decision-record'].includes(e.class) || (e.class === 'licence' && !extensionOf(e.path)));

export const globToRegExp = (glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/|\*\*|\*|\?/g, (m) => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[m])}$`);

/** The bytes of one regular file inside the project, or null. A link is never followed. */
export function readText(root, rel) {
  const full = path.join(root, rel);
  try {
    const stat = fs.lstatSync(full);
    if (!stat.isFile() || stat.size > MAX_BYTES) return null;
    const inside = path.relative(fs.realpathSync(root), fs.realpathSync(full));
    if (inside.startsWith('..') || path.isAbsolute(inside)) return null;
    return fs.readFileSync(full);
  } catch { return null; }
}

/** `{ format, evidence, ambiguous }` of one file from its name and its bytes. */
export function formatOf(rel, buffer) {
  const ext = extensionOf(rel);
  const format = EXTENSIONS[ext] ?? 'plain-text';
  const evidence = [ext ? `extension .${ext}` : 'no extension'];
  if (MAGIC[format]) {
    const ok = MAGIC[format].test(buffer.subarray(0, 8).toString('latin1'));
    return { format, evidence: [...evidence, ok ? 'first bytes of that format' : 'first bytes are not of that format'], ambiguous: !ok };
  }
  const found = new Map();
  for (const [i, line] of readDocument(buffer.toString('utf8')).prose.split('\n').entries()) {
    for (const [name, re] of SIGNALS) if (!found.has(name) && re.test(line)) found.set(name, i + 1);
  }
  evidence.push(...[...found].map(([name, line]) => `${name} markup at line ${line}`));
  if (format === 'html' && /\{\{|<%/.test(buffer.toString('utf8'))) return { format, evidence: [...evidence, 'holds template syntax'], ambiguous: true };
  return { format, evidence, ambiguous: found.size > 0 && !found.has(format) };
}

export function protection(rel, entry, text, settings) {
  if (entry.class === 'licence') return 'a licence or a notice';
  const rule = PROTECTED.find(([re]) => re.test(rel));
  if (rule) return rule[1];
  if (text && GENERATED.test(text.toString('utf8').split('\n', 5).join('\n'))) return 'generated';
  if (settings.never.some((g) => globToRegExp(g).test(rel))) return 'named in research.documents.never';
  return settings.protectedPaths.some((g) => globToRegExp(g).test(rel)) ? 'on a protected path' : null;
}

/** What documentation tools declare: `{ scope, format, by }`. Their files are read, never run. */
function declarations(root, entries) {
  const out = [];
  const join = (dir, sub) => posix.normalize(posix.join(dir, sub)).replace(/\/$/, '');
  for (const e of entries.filter((x) => x.state === 'scanned')) {
    const name = posix.basename(e.path);
    const dir = posix.dirname(e.path);
    const text = () => readText(root, e.path)?.toString('utf8') ?? '';
    const add = (scope, format) => out.push({ scope, format, by: e.path });
    if (/^mkdocs\.ya?ml$/.test(name)) add(join(dir, /^docs_dir:\s*['"]?([\w./-]+)/m.exec(text())?.[1] ?? 'docs'), 'markdown');
    else if (name === 'conf.py') {
      const body = text();
      // Written as a text, a list or a table; with both formats named it declares neither.
      const suffix = /^source_suffix\s*=\s*(\{[^}]*\}|\[[^\]]*\]|[^\n]*)/m.exec(body)?.[1] ?? '';
      const [md, rst] = [/['"]\.md['"]/.test(suffix), /['"]\.rst['"]/.test(suffix)];
      if (/^\s*(extensions|html_theme|source_suffix|master_doc|root_doc)\b/m.test(body) && !(md && rst)) add(dir, md ? 'markdown' : 'restructuredtext');
    } else if (name === 'antora.yml') add(dir, 'asciidoc');
    else if (/^docusaurus\.config\.[cm]?[jt]s$/.test(name)) add(join(dir, 'docs'), 'markdown');
    else if (/(^|\/)\.vitepress\/config\.[cm]?[jt]s$/.test(e.path)) add(posix.dirname(dir), 'markdown');
  }
  return out;
}

const within = (rel, scope) => scope === '.' || rel.startsWith(`${scope}/`);

/** `{ documents, scopes, conflicts, targetFor }`. Each document has its format, evidence, scope and protection. */
export function detect(root, inventory, settings) {
  const declared = declarations(root, inventory.entries);
  const names = [...new Set([...declared.map((d) => d.scope), ...Object.keys(settings.scopes), '.'])].sort((a, b) => b.length - a.length);
  const documents = inventory.entries.filter(isDocument).map((e) => {
    const buffer = ['link', 'submodule', 'nested-repository', 'sensitive-name', 'absent'].includes(e.reason) ? null : readText(root, e.path);
    const seen = buffer ? formatOf(e.path, buffer) : { format: EXTENSIONS[extensionOf(e.path)] ?? 'plain-text', evidence: ['not opened'], ambiguous: true };
    return { path: e.path, ...seen, scope: names.find((s) => within(e.path, s)), protected: protection(e.path, e, buffer, settings), entry: e };
  });
  const conflicts = [];
  const scopes = new Map([...new Set(documents.map((d) => d.scope))].sort().map((scope) => {
    const mine = declared.filter((d) => d.scope === scope);
    if (new Set(mine.map((d) => d.format)).size > 1) {
      conflicts.push({ scope, declarations: mine });
      return [scope, { format: null, step: 'declarations disagree', evidence: mine.map((d) => `${d.by} declares ${d.format}`).join('; ') }];
    }
    return [scope, targetOf(scope, documents, mine[0], settings)];
  }));
  /** The target of a path no document has yet; its scope may have no document either. */
  const targetFor = (rel) => {
    const scope = names.find((s) => within(rel, s));
    const mine = declared.filter((d) => d.scope === scope);
    if (scopes.has(scope) || new Set(mine.map((d) => d.format)).size < 2) return scopes.get(scope) ?? targetOf(scope, documents, mine[0], settings);
    return { format: null, step: 'declarations disagree', evidence: mine.map((d) => `${d.by} declares ${d.format}`).join('; ') };
  };
  return { documents, scopes, conflicts, targetFor };
}

/** The first of four steps that gives an answer: setting, declaration, majority, Markdown. */
function targetOf(scope, documents, declared, settings) {
  const set = settings.scopes[scope] ?? settings.format;
  if (set) return { format: set, step: 'setting', evidence: settings.scopes[scope] ? `research.documents.scopes["${scope}"]` : 'research.documents.format' };
  if (declared) return { format: declared.format, step: 'declaration', evidence: `${declared.by} declares ${declared.format}` };
  const counted = documents.filter((d) => d.scope === scope && !d.ambiguous && !d.protected);
  const tally = FORMATS.map((f) => [f, counted.filter((d) => d.format === f).length]).find(([, n]) => n * 2 > counted.length);
  if (tally) return { format: tally[0], step: 'majority', evidence: `${tally[1]} of ${counted.length} documents are ${tally[0]}` };
  return { format: 'markdown', step: 'default', evidence: `no format has more than half of the ${counted.length} documents` };
}
