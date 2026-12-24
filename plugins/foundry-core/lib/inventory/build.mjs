/**
 * Builds the inventory: one entry for each file of the repository, and the facts found in them, each
 * with its `path:line` (ROADMAP M137). Read-only.
 *
 * The tree is untrusted. A link is an entry and is not followed; a file with a name that says it is a
 * credential is an entry and is not opened. No text of a file is kept, only names that pass
 * names.mjs. A file that holds a value has no size and no hash here, because a hash of a short text
 * can be guessed back.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { estimateTokens } from '../foundry.mjs';
import { readBounded, decode } from '../scan/safe-fs.mjs';
import { scanSecrets } from '../scan/secrets-scan.mjs';
import { CouldNotMeasure, listFiles } from './files.mjs';
import { dotenv, dockerfile, yamlBlocks } from './env-declare.mjs';
import { envReads, composeReads, workflowReads, shellCandidates } from './env-read.mjs';
import { isReadManifest, readManifest, findModules } from './modules.mjs';
import { readingList } from './reading-list.mjs';

const RULES_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'inventory-rules.json');
export const FORMAT = 1;
export const DEFAULT_MAX_FILE_BYTES = 1_000_000;
const DEADLINE_MS = 300_000;
const BINARY_PROBE = 8192;
const OUTPUT = /^\.foundry\/inventory\//;

export const SKIPPED = Object.freeze({
  absent: 'git knows it and it is not on disk',
  link: 'is a link, or lies behind one; not followed',
  submodule: 'is a submodule; not followed',
  'nested-repository': 'is another repository; not followed',
  'not-a-file': 'is not a regular file',
  'too-large': 'is larger than the limit for one file',
  'sensitive-name': 'has the name of a credential file; not opened',
  'unusable-name': 'has a name this program cannot open',
  'own-output': 'is written by this command',
  unreadable: 'cannot be read',
});

let rulesCache = null;
export function loadRules() {
  if (!rulesCache) {
    const raw = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));
    rulesCache = {
      ...raw,
      classes_: raw.classes.map(([name, list, kind]) => [name, list.map((p) => new RegExp(p, kind === 'exact-case' ? '' : 'i'))]),
      sensitive_: raw.sensitiveNames.map((p) => new RegExp(p, 'i')),
      byExtension_: new Map(Object.entries(raw.languages).flatMap(([lang, exts]) => exts.map((e) => [e, lang]))),
    };
  }
  return rulesCache;
}

const languageOf = (rel, rules) => rules.byExtension_.get(/\.([A-Za-z0-9]+)$/.exec(rel)?.[1].toLowerCase()) ?? null;
export function classOf(rel, rules = loadRules()) {
  return rules.classes_.find(([, list]) => list.some((re) => re.test(rel)))?.[0] ?? (languageOf(rel, rules) ? 'source' : 'other');
}

/** Whether a folder on the way to `rel` is a link; answers are kept, because folders repeat. */
function linkFinder(root) {
  const known = new Map([['.', false]]);
  const behind = (dir) => {
    if (!known.has(dir)) {
      let link = false;
      try { link = fs.lstatSync(path.join(root, dir)).isSymbolicLink(); } catch { /* not there: the file says so */ }
      known.set(dir, link || behind(path.posix.dirname(dir)));
    }
    return known.get(dir);
  };
  return (rel) => behind(path.posix.dirname(rel));
}

/** The state of one path before its content is opened: `{ reason, stat }`, `reason` null when it may be. */
function inspect(root, { path: rel, kind }, { rules, maxFileBytes, behindLink }) {
  if (kind === 'submodule' || kind === 'nested-repository') return { reason: kind };
  if (rel.includes('\uFFFD')) return { reason: 'unusable-name' };
  if (OUTPUT.test(rel)) return { reason: 'own-output' };
  let stat;
  try { stat = fs.lstatSync(path.join(root, rel)); } catch (e) { return { reason: e.code === 'ENOENT' || e.code === 'ENOTDIR' ? 'absent' : 'unreadable' }; }
  if (stat.isSymbolicLink() || behindLink(rel)) return { reason: 'link', stat };
  if (!stat.isFile()) return { reason: 'not-a-file', stat };
  if (rules.sensitive_.some((re) => re.test(rel)) && classOf(rel, rules) !== 'environment') return { reason: 'sensitive-name', stat };
  return { reason: stat.size > maxFileBytes ? 'too-large' : null, stat };
}

const isCompose = (rel) => /(^|\/)(docker-)?compose[^/]*\.ya?ml$/i.test(rel);
const isDockerfile = (rel) => /(^|\/)([^/]*\.)?(dockerfile|containerfile)(\.[^/]*)?$/i.test(rel);
const isYaml = (rel) => /\.ya?ml$/i.test(rel);
const isDeployment = (rel, text) => isYaml(rel) && /^apiVersion:/m.test(text) && /^kind:/m.test(text);

/** The variables one file declares and reads: `{ declared, malformed, unread, reads, dynamic, candidates, literalDefault, noReader }`. */
export function environmentOf(rel, text, { cls, language, rules }) {
  const none = { names: [], malformed: [], unread: [] };
  let declared = none;
  let read = { reads: [], dynamic: [], literalDefault: false };
  let candidates = [];
  let noReader = false;
  if (cls === 'environment') declared = dotenv(text);
  else if (isDockerfile(rel)) { declared = dockerfile(text); candidates = shellCandidates(text); }
  else if (isCompose(rel)) { declared = yamlBlocks(text, ['environment']); read = composeReads(text); candidates = shellCandidates(text); }
  else if (cls === 'ci' && isYaml(rel)) { declared = yamlBlocks(text, ['env', 'variables']); read = workflowReads(text); candidates = shellCandidates(text); }
  else if (isDeployment(rel, text)) declared = yamlBlocks(text, ['env']);
  else if (language === 'shell') candidates = shellCandidates(text);
  else if (language) { const r = envReads(text, language, rules); if (r) read = r; else noReader = true; }
  return { declared: declared.names, malformed: declared.malformed, unread: declared.unread, reads: read.reads, dynamic: read.dynamic, literalDefault: read.literalDefault, candidates, noReader };
}

function hasCredential(text) {
  let found = false;
  scanSecrets({ add: () => { found = true; } }, text, {});
  return found;
}

/** Joins the declarations and the reads of every file into one list of names. */
function joinVariables(files) {
  const names = new Map();
  const of = (name) => { if (!names.has(name)) names.set(name, { name, declaredIn: [], readIn: [] }); return names.get(name); };
  for (const f of files) for (const d of f.env.declared) of(d.name).declaredIn.push({ path: f.path, line: d.line, value: d.value });
  const declared = new Set(names.keys());
  for (const f of files) {
    for (const r of f.env.reads) of(r.name).readIn.push({ path: f.path, line: r.line });
    for (const c of f.env.candidates) {
      if (declared.has(c.name) && !of(c.name).readIn.some((r) => r.path === f.path && r.line === c.line)) of(c.name).readIn.push({ path: f.path, line: c.line });
    }
  }
  const list = [...names.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
  const lines = (key) => files.flatMap((f) => f.env[key].map((line) => ({ path: f.path, line })));
  const dynamicReads = lines('dynamic');
  const malformed = lines('malformed');
  const unread = lines('unread');
  const noReader = [...new Set(files.filter((f) => f.env.noReader).map((f) => f.language))].sort();
  const incomplete = [
    dynamicReads.length ? `${dynamicReads.length} read(s) whose name is made at run time or that pass the whole environment on` : '',
    malformed.length || unread.length ? `${malformed.length + unread.length} declaration line(s) that could not be read` : '',
    noReader.length ? `no reader for ${noReader.join(', ')}` : '',
  ].filter(Boolean);
  return {
    variables: list,
    undeclared: list.filter((v) => !v.declaredIn.length).map((v) => v.name),
    unused: list.filter((v) => !v.readIn.length).map((v) => v.name),
    mayBeIncomplete: incomplete,
    dynamicReads, malformed, unread,
  };
}

/** What `status` compares: everything of an entry that changes when the file does. */
export function mark(entry) {
  return entry.sha256 ?? `${entry.state}:${entry.reason ?? ''}:${entry.mtimeMs ?? ''}`;
}

/**
 * The entries of `root`, and with `facts` also what was found in them. `status` calls it without:
 * the reading rules are the same, so the two can be compared.
 */
export function scanEntries(root, { maxFileBytes = DEFAULT_MAX_FILE_BYTES } = {}) {
  const rules = loadRules();
  const real = fs.realpathSync(root);
  const listed = listFiles(real);
  const end = Date.now() + DEADLINE_MS;
  const options = { rules, maxFileBytes, behindLink: linkFinder(real) };
  const failures = [...listed.unreadable];
  const entries = [];
  const facts = [];
  const manifests = new Map();
  for (const file of listed.files) {
    if (Date.now() > end) throw new CouldNotMeasure(`stopped after ${DEADLINE_MS / 1000} seconds; nothing was written`);
    const cls = classOf(file.path, rules);
    const language = languageOf(file.path, rules);
    const base = { path: file.path, class: cls, ...(language ? { language } : {}), ...(file.kind === 'ignored-environment' ? { ignored: true } : {}) };
    const { reason, stat } = inspect(real, file, options);
    const when = stat ? { mtimeMs: stat.mtimeMs } : {};
    const skip = (why) => { entries.push({ ...base, state: 'skipped', reason: why, ...when }); };
    if (reason === 'unreadable') failures.push({ path: file.path, reason: SKIPPED.unreadable });
    if (reason) { skip(reason); continue; }
    const got = readBounded(path.join(real, file.path), real, maxFileBytes);
    if (got.status !== 'ok') {
      if (got.status !== 'absent') failures.push({ path: file.path, reason: SKIPPED.unreadable });
      skip(got.status === 'absent' ? 'absent' : 'unreadable');
      continue;
    }
    const text = decode(got.buffer);
    if (got.buffer.subarray(0, BINARY_PROBE).includes(0) && text.includes('\0')) {
      entries.push({ ...base, state: 'scanned', binary: true, bytes: got.buffer.length, sha256: sha256(got.buffer) });
      continue;
    }
    const env = environmentOf(file.path, text, { cls, language, rules });
    const holdsValue = env.literalDefault || env.unread.length > 0 || env.malformed.length > 0 || env.declared.some((d) => d.value === 'present') || hasCredential(text);
    const manifest = isReadManifest(file.path) ? readManifest(file.path, text) : null;
    if (manifest) manifests.set(file.path, manifest);
    entries.push({
      ...base, state: 'scanned', ...(cls === 'build' ? { manifest: true } : {}),
      // Neither a size nor a hash of a file that holds a value: both say something about it.
      ...(holdsValue ? { holdsValue: true, ...when } : { bytes: got.buffer.length, tokens: estimateTokens(text), sha256: sha256(got.buffer) }),
    });
    facts.push({ path: file.path, language, env });
  }
  return { basis: listed.basis, ignored: listed.ignored, entries, facts, manifests, failures, rules };
}

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const count = (items, key) => Object.fromEntries([...items.reduce((m, x) => m.set(x[key], (m.get(x[key]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));

/** The whole inventory as one plain object. `complete` is false when a file could not be read. */
export function buildInventory(root, { budget = null, maxFileBytes, stacksIn }) {
  const { basis, ignored, entries, facts, manifests, failures, rules } = scanEntries(root, { maxFileBytes });
  const { modules, problems } = findModules({ entries, manifests, stacksIn, rules });
  const scanned = entries.filter((e) => e.state === 'scanned');
  const languages = count(entries.filter((e) => e.language), 'language');
  return {
    format: FORMAT, rules: rules.version, complete: failures.length === 0, basis, maxFileBytes: maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
    notMeasured: [
      ...(basis === 'git' ? [] : ['what git ignores, tracks or does not track']),
      `public interfaces of ${Object.keys(languages).join(', ') || 'any language'}: no extractor yet`,
    ],
    counts: { entries: entries.length, scanned: scanned.length, skipped: entries.length - scanned.length, skippedBy: count(entries.filter((e) => e.state === 'skipped'), 'reason'), classes: count(entries, 'class'), languages },
    failures, ignored, modules, manifestProblems: problems,
    environment: joinVariables(facts),
    reading: readingList({ entries, modules, budget, rules }),
    entries,
  };
}
