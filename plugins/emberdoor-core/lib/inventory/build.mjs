/**
 * Builds the inventory: one entry for each file of the repository, and the facts found in them, each
 * with its `path:line` (ROADMAP M137). Read-only.
 *
 * The tree is untrusted. A link is an entry and is not followed; a file with a name that says it is a
 * credential is an entry and is not opened. No text of a file is kept, only names that pass
 * names.mjs, and no hash is made here: a short text can be found again from its hash. The id of git is
 * such a hash, so only a committed file that nobody changed and that can be on the reading list has it
 * (git-state.mjs). Any other file has no id, no size and no estimate of tokens beyond what the reading
 * list needs. `complete` is false when anything could not be read whole.
 */
import fs from 'node:fs';
import path from 'node:path';
import { estimateTokens } from '../emberdoor.mjs';
import { readBounded, decode } from '../scan/safe-fs.mjs';
import { scanSecrets } from '../scan/secrets-scan.mjs';
import { classOf, isCompose, isDockerfile, isYaml, languageOf, loadRules, recallsEnvironment } from './classes.mjs';
import { CouldNotMeasure, gitTop, isOutput, listFiles } from './files.mjs';
import { dotenv, dockerfile, yamlBlocks } from './env-declare.mjs';
import { envReads, composeReads, workflowReads, shellCandidates } from './env-read.mjs';
import { isReadManifest, readManifest, findModules } from './modules.mjs';
import { readingList } from './reading-list.mjs';
import { isMedia } from './media.mjs';
import { hasExtractor, interfacesOf } from './interfaces.mjs';
import { isAsRecorded, isLinkMode, linkBytes, recordTime, sameAsBlobs, isResized } from './git-state.mjs';

export { classOf, loadRules };
export const FORMAT = 5;
export const DEFAULT_MAX_FILE_BYTES = 4_000_000;
const DEADLINE_MS = 300_000;
/** How many bytes wait in memory to be laid beside git's. */
const WAITING_BYTES = 32_000_000;

export const SKIPPED = Object.freeze({
  absent: 'git knows it and it is not on disk',
  link: 'is a link, or lies behind one; not followed',
  submodule: 'is a submodule; not followed',
  'nested-repository': 'is another repository; not followed',
  'not-a-file': 'is not a regular file',
  'too-large': 'is larger than the limit for one file',
  'over-limit': 'comes after the limit of files; not opened',
  'sensitive-name': 'has the name of a credential file; not opened',
  media: 'is a picture, sound, video, font or archive; its contents are out of scope',
  'unusable-name': 'has a name this program cannot open',
  'own-output': 'is written by this command',
  unreadable: 'cannot be read',
});
/** The skips that leave the inventory not complete; the others are a decision and lose nothing unsaid. */
const NOT_COMPLETE = new Set(['unreadable', 'too-large', 'over-limit', 'unusable-name']);
/** The skips and the cut that a limit made: the inventory is then partial, and every figure in it counts the rest. */
const OF_A_LIMIT = new Set(['too-large', 'over-limit']);
export const CUT = 'holds more names than the limit for one file; the rest were not listed';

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
  if (classOf(rel, rules) !== 'environment') {
    if (rules.sensitive_.some((re) => re.test(rel))) return { reason: 'sensitive-name', stat };
    if (isMedia(path.join(root, rel), rel)) return { reason: 'media', stat };
  }
  return { reason: stat.size > maxFileBytes ? 'too-large' : null, stat };
}

const isDeployment = (rel, text) => isYaml(rel) && /^apiVersion:/m.test(text) && /^kind:/m.test(text);

/** The variables one file declares and reads: `{ declared, malformed, unread, reads, dynamic, candidates, noReader, cut }`. */
export function environmentOf(rel, text, { cls, language, rules }) {
  const none = { names: [], malformed: [], unread: [] };
  let declared = none;
  let read = { reads: [], dynamic: [] };
  let candidates = { found: [], cut: false };
  let noReader = false;
  if (cls === 'environment') declared = dotenv(text);
  else if (isDockerfile(rel)) { declared = dockerfile(text); candidates = shellCandidates(text); }
  else if (isCompose(rel)) { declared = yamlBlocks(text, ['environment']); read = composeReads(text); candidates = shellCandidates(text); }
  else if (cls === 'ci' && isYaml(rel)) { declared = yamlBlocks(text, ['env', 'variables']); read = workflowReads(text); candidates = shellCandidates(text); }
  else if (isDeployment(rel, text)) declared = yamlBlocks(text, ['env']);
  else if (language === 'shell') candidates = shellCandidates(text);
  else if (language) { const r = envReads(text, language, rules); if (r) read = r; else noReader = true; }
  return { declared: declared.names, malformed: declared.malformed, unread: declared.unread, reads: read.reads, dynamic: read.dynamic, candidates: candidates.found, noReader, cut: candidates.cut || read.cut === true };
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

/** An entry with what git said of it, and git's id where a comparison needs it. */
function withGit(entry, state) {
  if (!state) return entry;
  const { id, ...rest } = state;
  // A file over the limit keeps it too: nothing else shows other content of the same size. An environment file never does.
  const kept = entry.state === 'scanned' ? !entry.leftOut : entry.reason === 'too-large' && entry.class !== 'environment';
  return { ...entry, ...rest, ...(id && kept ? { id } : {}) };
}

/** What `status` compares: the state of an entry, and git's id where there is one. */
export const mark = (entry) => [entry.state, entry.reason, entry.git, entry.id, entry.commit, entry.resized].map((v) => v ?? '').join(':');
/** Whether a change inside the file can show in its mark. */
export const isCompared = (entry) => entry.id !== undefined || entry.commit !== undefined || entry.reason === 'absent' || entry.reason === 'own-output';

/** The state of a file that is the one git's own list names. */
const stateOf = ({ id, committed }) => (committed ? { git: 'unchanged', id } : { git: 'staged' });

/** Collects what git has to be asked about, and asks in parts: `{ set(path, state), ask(path, git, bytes), answers() }`. */
function comparer(top) {
  const states = new Map();
  let waiting = [];
  let size = 0;
  const flush = () => {
    let same;
    try { same = sameAsBlobs(top, waiting); } catch { throw new CouldNotMeasure('git could not show the files it holds'); }
    waiting.forEach((w, i) => states.set(w.path, same[i] ? stateOf(w) : { git: 'changed' }));
    waiting = [];
    size = 0;
  };
  return {
    set: (rel, state) => states.set(rel, state),
    ask(rel, { id, committed }, bytes) {
      waiting.push({ path: rel, id, committed, bytes });
      size += bytes.length;
      if (size > WAITING_BYTES) flush();
    },
    answers: () => { flush(); return states; },
  };
}

/**
 * The entries of `root`, and with `facts` also what was found in them. `status` calls it without:
 * the reading rules are the same, so the two can be compared.
 */
export function scanEntries(root, { maxFileBytes = DEFAULT_MAX_FILE_BYTES, maxFiles = Infinity } = {}) {
  const end = Date.now() + DEADLINE_MS; // the listing takes its time from the same limit
  const rules = loadRules();
  const real = fs.realpathSync(root);
  const listed = listFiles(real);
  const options = { rules, maxFileBytes, behindLink: linkFinder(real) };
  const top = listed.basis === 'git' ? gitTop(real) : null; // git runs from there, as it does for the list
  const writtenAt = top ? recordTime(top) : null;
  const compared = comparer(top);
  const failures = [...listed.unreadable];
  const entries = [];
  const facts = [];
  const manifests = new Map();
  let opened = 0;
  for (const file of listed.files) {
    if (Date.now() > end) throw new CouldNotMeasure(`stopped after ${DEADLINE_MS / 1000} seconds; nothing was written`);
    const cls = classOf(file.path, rules);
    const language = languageOf(file.path, rules);
    const base = { path: file.path, class: cls, ...(language ? { language } : {}), ...(file.kind === 'ignored-environment' ? { ignored: true } : {}), ...(file.kind === 'submodule' ? (file.git.committed ? { commit: file.git.id } : { git: 'staged' }) : {}) };
    const seen = inspect(real, file, options);
    const { stat } = seen;
    const reason = seen.reason ?? (opened >= maxFiles ? 'over-limit' : null);
    if (!reason) opened += 1;
    const full = path.join(real, file.path);
    const asRecorded = file.git?.id && reason !== 'absent' && !(reason === 'link' && !stat.isSymbolicLink()) && isAsRecorded(full, file.git.record, writtenAt);
    const got = reason ? null : readBounded(full, real, maxFileBytes);
    const skipped = reason ?? (got.status === 'ok' ? null : got.status === 'absent' ? 'absent' : 'unreadable');
    if (listed.basis === 'git' && !['absent', 'own-output', 'submodule'].includes(skipped)) {
      // A picture that was only touched is not a changed one, so its bytes are compared when they are few.
      const media = skipped === 'media' && !asRecorded && stat.size <= maxFileBytes ? readBounded(full, real, maxFileBytes) : null;
      compareWithGit(compared, file, full, { asRecorded, bytes: (got ?? media)?.buffer ?? null });
    }
    if (skipped) {
      if (NOT_COMPLETE.has(skipped)) failures.push({ path: file.path, reason: SKIPPED[skipped] });
      entries.push({ ...base, state: 'skipped', reason: skipped });
      continue;
    }
    const text = decode(got.buffer);
    const { fact, manifest, leftOut } = look({ path: file.path, cls, language, text, tracked: file.git !== undefined }, rules);
    if (manifest) manifests.set(file.path, manifest);
    if (fact.env.cut || fact.interfaces.cut || manifest?.cut) failures.push({ path: file.path, reason: CUT });
    entries.push({
      ...base, state: 'scanned', ...(cls === 'build' ? { manifest: true } : {}), ...(fact.partly ? { partlyUnderstood: true } : {}),
      ...(leftOut ? { leftOut } : { tokens: estimateTokens(text) }),
    });
    facts.push(fact);
  }
  const states = compared.answers();
  return { basis: listed.basis, ignored: listed.ignored, entries: entries.map((e) => withGit(e, states.get(e.path))), facts, manifests, failures, rules };
}

/** Records whether a file is the one git holds, or leaves the question to `compared`. */
function compareWithGit(compared, file, full, { asRecorded, bytes }) {
  if (!file.git) return compared.set(file.path, { git: 'untracked' });
  const { id, mode } = file.git;
  if (asRecorded) return compared.set(file.path, stateOf(file.git));
  const held = isLinkMode(mode) ? linkBytes(full, mode) : bytes;
  if (id && held) return compared.ask(file.path, file.git, held);
  // Bytes that are not compared: a changed size is still told apart, so that `status` sees it happen.
  return compared.set(file.path, { git: 'changed', ...(isResized(full, file.git.record) ? { resized: true } : {}) });
}

/** Whether the scanner of `emberdoor scan` finds a credential in the text. */
function hasCredential(text) {
  let found = false;
  scanSecrets({ add: () => { found = true; } }, text, {});
  return found;
}

/** What one text gives: its facts, its manifest, and why it cannot be on the reading list (null when it can). */
function look({ path: rel, cls, language, text, tracked }, rules) {
  const binary = text.includes('\0');
  const env = environmentOf(rel, text, { cls, language, rules });
  const partly = env.malformed.length > 0 || env.unread.length > 0 || (binary && language !== null);
  const leftOut = cls === 'environment' ? 'environment' : !tracked ? 'untracked' : binary ? 'binary' : hasCredential(text) ? 'credential' : null;
  // A test or an example exports to nobody, and a file with a credential gives no name at all.
  const interfaces = cls === 'source' && !binary && leftOut !== 'credential' ? interfacesOf(text, language) : { names: [], cut: false };
  return {
    fact: { path: rel, language, env, partly, interfaces },
    manifest: isReadManifest(rel) && !binary ? readManifest(rel, text) : null,
    leftOut,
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

const count = (items, key) => Object.fromEntries([...items.reduce((m, x) => m.set(x[key], (m.get(x[key]) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));

/** The whole inventory as one plain object. `complete` is false when something could not be read whole. */
export function buildInventory(root, { budget = null, maxFileBytes, maxFiles, stacksIn }) {
  const { basis, ignored, entries, facts, manifests, failures, rules } = scanEntries(root, { maxFileBytes, maxFiles });
  const { modules, problems } = findModules({ entries, manifests, stacksIn, rules });
  const scanned = entries.filter((e) => e.state === 'scanned');
  const languages = count(entries.filter((e) => e.language), 'language');
  return {
    format: FORMAT, rules: rules.version, complete: failures.length === 0, ...(entries.some((e) => OF_A_LIMIT.has(e.reason)) || failures.some((f) => f.reason === CUT) ? { partial: true } : {}), ...(maxFiles ? { maxFiles } : {}), basis, maxFileBytes: maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
    notMeasured: [
      ...(basis === 'git' ? [] : ['what git ignores, tracks or does not track', 'whether the inventory is still fresh: that takes the ids of git']),
      ...Object.keys(languages).filter((l) => !hasExtractor(l)).map((l) => `public interfaces of ${l}: no extractor`),
    ],
    interfaces: facts.flatMap((f) => f.interfaces.names.map((n) => ({ path: f.path, line: n.line, name: n.name, language: f.language, basis: 'matched' }))),
    counts: { entries: entries.length, scanned: scanned.length, skipped: entries.length - scanned.length, skippedBy: count(entries.filter((e) => e.state === 'skipped'), 'reason'), classes: count(entries, 'class'), languages, leftOut: count(entries.filter((e) => e.leftOut), 'leftOut'), partlyUnderstood: entries.filter((e) => e.partlyUnderstood).length },
    failures, ignored, modules, manifestProblems: problems,
    environment: joinVariables(facts, gapsOf(entries, failures)),
    reading: { ...readingList({ entries, modules, budget, rules, basis }), skipped: entries.filter((e) => e.state === 'skipped').map((e) => ({ path: e.path, reason: SKIPPED[e.reason] })), mayBeIncomplete: failures.length ? [notCompleteLine(failures)] : [] },
    entries,
  };
}
