/**
 * Builds the inventory: one entry for each file of the repository, and the facts found in them, each
 * with its `path:line` (ROADMAP M137). Read-only.
 *
 * The tree is untrusted. A link is an entry and is not followed; a file with a name that says it is a
 * credential is an entry and is not opened. No text of a file is kept, only names that pass
 * names.mjs. A file has a size and a hash here only when safety.mjs knows it to be safe, because the
 * hash of a short text can be guessed back; any other file is looked through for names and listed by
 * path. `complete` is false when anything could not be read whole.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { estimateTokens } from '../emberdoor.mjs';
import { readBounded, decode } from '../scan/safe-fs.mjs';
import { classOf, isCompose, isDockerfile, isYaml, languageOf, loadRules } from './classes.mjs';
import { CouldNotMeasure, isOutput, listFiles } from './files.mjs';
import { dotenv, dockerfile, yamlBlocks } from './env-declare.mjs';
import { envReads, composeReads, workflowReads, shellCandidates } from './env-read.mjs';
import { isReadManifest, readManifest, findModules } from './modules.mjs';
import { readingList } from './reading-list.mjs';
import { recallsEnvironment, whyNotRead } from './safety.mjs';

export { classOf, loadRules };
export const FORMAT = 2;
export const DEFAULT_MAX_FILE_BYTES = 1_000_000;
const DEADLINE_MS = 300_000;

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
/** The skips that leave the inventory not complete; the others are a decision and lose nothing unsaid. */
const NOT_COMPLETE = new Set(['unreadable', 'too-large', 'unusable-name']);
const CUT = 'holds more names than the limit for one file; the rest were not listed';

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
  if (kind === 'submodule' || kind === 'nested-repository' || kind === 'unusable-name') return { reason: kind };
  if (isOutput(rel)) return { reason: 'own-output' };
  let stat;
  try { stat = fs.lstatSync(path.join(root, rel)); } catch (e) { return { reason: e.code === 'ENOENT' || e.code === 'ENOTDIR' ? 'absent' : 'unreadable' }; }
  if (stat.isSymbolicLink() || behindLink(rel)) return { reason: 'link', stat };
  if (!stat.isFile()) return { reason: 'not-a-file', stat };
  if (rules.sensitive_.some((re) => re.test(rel)) && classOf(rel, rules) !== 'environment') return { reason: 'sensitive-name', stat };
  return { reason: stat.size > maxFileBytes ? 'too-large' : null, stat };
}

const isDeployment = (rel, text) => isYaml(rel) && /^apiVersion:/m.test(text) && /^kind:/m.test(text);

/** The variables one file declares and reads: `{ declared, malformed, unread, reads, dynamic, candidates, literalDefault, noReader, cut }`. */
export function environmentOf(rel, text, { cls, language, rules }) {
  const none = { names: [], malformed: [], unread: [] };
  let declared = none;
  let read = { reads: [], dynamic: [], literalDefault: false };
  let candidates = { found: [], cut: false };
  let noReader = false;
  if (cls === 'environment') declared = dotenv(text);
  else if (isDockerfile(rel)) { declared = dockerfile(text); candidates = shellCandidates(text); }
  else if (isCompose(rel)) { declared = yamlBlocks(text, ['environment']); read = composeReads(text); candidates = shellCandidates(text); }
  else if (cls === 'ci' && isYaml(rel)) { declared = yamlBlocks(text, ['env', 'variables']); read = workflowReads(text); candidates = shellCandidates(text); }
  else if (isDeployment(rel, text)) declared = yamlBlocks(text, ['env']);
  else if (language === 'shell') candidates = shellCandidates(text);
  else if (language) { const r = envReads(text, language, rules); if (r) read = r; else noReader = true; }
  return { declared: declared.names, malformed: declared.malformed, unread: declared.unread, reads: read.reads, dynamic: read.dynamic, literalDefault: read.literalDefault, candidates: candidates.found, noReader, cut: candidates.cut || read.cut === true };
}

/** Joins the declarations and the reads of every file into one list of names. `gaps`: what was not read. */
function joinVariables(files, gaps) {
  const names = new Map();
  const of = (name) => { if (!names.has(name)) names.set(name, { name, declaredIn: [], readIn: [] }); return names.get(name); };
  for (const f of files) for (const d of f.env.declared) of(d.name).declaredIn.push({ path: f.path, line: d.line, value: d.value });
  const declared = new Set(names.keys());
  for (const f of files) {
    const seen = new Set(f.env.reads.map((r) => `${r.name}\0${r.line}`));
    const found = [...f.env.reads, ...f.env.candidates.filter((c) => declared.has(c.name) && !seen.has(`${c.name}\0${c.line}`))];
    for (const r of found) of(r.name).readIn.push({ path: f.path, line: r.line });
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
    ...gaps,
  ].filter(Boolean);
  return {
    variables: list,
    undeclared: list.filter((v) => !v.declaredIn.length).map((v) => v.name),
    unused: list.filter((v) => !v.readIn.length).map((v) => v.name),
    mayBeIncomplete: incomplete,
    dynamicReads, malformed, unread,
  };
}

/** What `status` compares: the hash of a safe file, and for any other its state and its two times. */
export function mark(entry) {
  return entry.sha256 ?? [entry.state, entry.reason ?? entry.notRead, entry.mtimeMs, entry.ctimeMs, entry.commit].map((v) => v ?? '').join(':');
}

/**
 * The entries of `root`, and with `facts` also what was found in them. `status` calls it without:
 * the reading rules are the same, so the two can be compared.
 */
export function scanEntries(root, { maxFileBytes = DEFAULT_MAX_FILE_BYTES } = {}) {
  const end = Date.now() + DEADLINE_MS; // the listing takes its time from the same limit
  const rules = loadRules();
  const real = fs.realpathSync(root);
  const listed = listFiles(real);
  const options = { rules, maxFileBytes, behindLink: linkFinder(real) };
  const failures = [...listed.unreadable];
  const entries = [];
  const facts = [];
  const manifests = new Map();
  for (const file of listed.files) {
    if (Date.now() > end) throw new CouldNotMeasure(`stopped after ${DEADLINE_MS / 1000} seconds; nothing was written`);
    const cls = classOf(file.path, rules);
    const language = languageOf(file.path, rules);
    const base = { path: file.path, class: cls, ...(language ? { language } : {}), ...(file.kind === 'ignored-environment' ? { ignored: true } : {}), ...(file.commit ? { commit: file.commit } : {}) };
    const { reason, stat } = inspect(real, file, options);
    const when = stat ? { mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs } : {};
    const got = reason ? null : readBounded(path.join(real, file.path), real, maxFileBytes);
    const skipped = reason ?? (got.status === 'ok' ? null : got.status === 'absent' ? 'absent' : 'unreadable');
    if (skipped) {
      if (NOT_COMPLETE.has(skipped)) failures.push({ path: file.path, reason: SKIPPED[skipped] });
      entries.push({ ...base, state: 'skipped', reason: skipped, ...when });
      continue;
    }
    const text = decode(got.buffer);
    const { fact, manifest, notRead } = look({ path: file.path, cls, language, text, linked: stat.nlink > 1 }, rules);
    if (manifest) manifests.set(file.path, manifest);
    if (fact.env.cut || manifest?.cut) failures.push({ path: file.path, reason: CUT });
    entries.push({
      ...base, state: 'scanned', ...(cls === 'build' ? { manifest: true } : {}), ...(fact.partly ? { partlyUnderstood: true } : {}),
      ...(notRead ? { notRead, ...when } : { bytes: got.buffer.length, tokens: estimateTokens(text), sha256: sha256(got.buffer) }),
    });
    facts.push(fact);
  }
  return { basis: listed.basis, ignored: listed.ignored, entries, facts, manifests, failures, rules };
}

/** What one text gives: its facts, its manifest, and why it is listed by path only (null when it is safe). */
function look({ path: rel, cls, language, text, linked }, rules) {
  const binary = text.includes('\0');
  const env = environmentOf(rel, text, { cls, language, rules });
  const partly = env.malformed.length > 0 || env.unread.length > 0 || (binary && language !== null);
  return {
    fact: { path: rel, language, env, partly },
    manifest: isReadManifest(rel) && !binary ? readManifest(rel, text) : null,
    notRead: whyNotRead({ path: rel, cls, text, binary, env, partly, linked }, rules),
  };
}

/** What the two lists of variables cannot know, one line each; empty when everything was read. */
function gapsOf(entries, failures) {
  const closed = entries.filter((e) => e.class === 'environment' && e.state === 'skipped' && ['link', 'not-a-file', 'nested-repository'].includes(e.reason)).length;
  const unknown = entries.filter((e) => e.class === 'other' && e.state === 'scanned' && recallsEnvironment(e.path)).length;
  return [
    failures.length ? notCompleteLine(failures) : '',
    closed ? `${closed} environment file(s) not opened` : '',
    unknown ? `${unknown} file(s) whose name recalls an environment and that no reader here knows` : '',
  ].filter(Boolean);
}
const notCompleteLine = (failures) => `${failures.length} path(s) not read whole`;

const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const count = (items, key) => Object.fromEntries([...items.reduce((m, x) => m.set(x[key], (m.get(x[key]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));

/** The whole inventory as one plain object. `complete` is false when something could not be read whole. */
export function buildInventory(root, { budget = null, maxFileBytes, stacksIn }) {
  const { basis, ignored, entries, facts, manifests, failures, rules } = scanEntries(root, { maxFileBytes });
  const { modules, problems } = findModules({ entries, manifests, stacksIn, rules });
  const scanned = entries.filter((e) => e.state === 'scanned');
  const languages = count(entries.filter((e) => e.language), 'language');
  const notRead = entries.filter((e) => e.notRead);
  return {
    format: FORMAT, rules: rules.version, complete: failures.length === 0, basis, maxFileBytes: maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
    notMeasured: [
      ...(basis === 'git' ? [] : ['what git ignores, tracks or does not track']),
      `public interfaces of ${Object.keys(languages).join(', ') || 'any language'}: no extractor yet`,
    ],
    counts: { entries: entries.length, scanned: scanned.length, skipped: entries.length - scanned.length, skippedBy: count(entries.filter((e) => e.state === 'skipped'), 'reason'), classes: count(entries, 'class'), languages, notRead: count(notRead, 'notRead'), partlyUnderstood: entries.filter((e) => e.partlyUnderstood).length },
    failures, ignored, modules, manifestProblems: problems,
    environment: joinVariables(facts, gapsOf(entries, failures)),
    reading: { ...readingList({ entries, modules, budget, rules }), mayBeIncomplete: failures.length ? [notCompleteLine(failures)] : [] },
    entries,
  };
}
