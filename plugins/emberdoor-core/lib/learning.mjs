/**
 * A correction repeated in enough sessions becomes a rule (ROADMAP M102, decision D72).
 *
 * This is the ONE path from a user's words to memory that does not pass through `memory-curator`,
 * and it is narrow on purpose:
 *
 *  - the same words, in `learning.correctionSessions` DISTINCT sessions (default 0 = never: a person turns it on).
 *    "Same" ignores case, spacing, the kind of apostrophe and the final full stop, nothing else;
 *  - a harmless preference of language, format, naming or tool, built only from the closed lists of
 *    lib/harmless.mjs. Every other sentence stays a candidate, and a person decides;
 *  - once. A rule a person deleted, replaced or let expire is not written again. The memory keeps the
 *    refusal in `learned.jsonl`, beside the facts and committed with them, so emptying the scratch
 *    folder does not bring the rule back. It holds a hash and no words: whoever deletes a rule for
 *    what it says finds nothing left. Any fact that ever carried the title counts too.
 *
 * `learned.jsonl` is trusted only when all of it can be read. A broken line may be the refusal of the
 * very rule about to be written, so nothing is written until a person repairs the file. A hash with no
 * trace of a rule behind it refuses nothing silently: its words stay a candidate, and doctor names it.
 *
 * lib/corrections.mjs captures and counts, and still never writes a fact. This module writes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths, listFacts, writeFact, buildIndex, recordMetric } from './emberdoor.mjs';
import { listCandidates, removeCandidates, correctionKey } from './corrections.mjs';
import { mayBecomeRule } from './harmless.mjs';
import { checkoutInfo, highestFactNumber } from './worktrees.mjs';
import { runGit } from './safe-git.mjs';
import { readInside, safeAppend } from './safe-write.mjs';
import { STATE_DIRS } from './names.mjs';

const TITLE_MAX = 80; // fact.v1
const GIT_TIMEOUT_MS = 3000;
/** The file of the refusals, as a person is told where it is: in the state folder this project has. */
export const learnedName = (root) => path.relative(root, learnedFile(root)).split(path.sep).join('/');

const hashOf = (sentence) => crypto.createHash('sha256').update(correctionKey(sentence)).digest('hex');
const learnedFile = (root) => path.join(paths(root).memory, 'learned.jsonl');

/** What was a rule once: { status: 'absent' | 'ok' | 'could-not-measure', reason?, entries: [{ words, fact, on }] }. */
export function refusals(root) {
  const LEARNED = learnedName(root);
  const unopened = (why) => ({ status: 'could-not-measure', reason: `${LEARNED} could not be opened (${why})`, entries: [] });
  let text;
  try {
    fs.lstatSync(learnedFile(root));
    text = readInside(root, learnedFile(root)); // null: a link that leads out, or no plain file
  } catch (e) {
    return e.code === 'ENOENT' ? { status: 'absent', entries: [] } : unopened(e.code ?? e.message);
  }
  if (text === null) return unopened('a link, or not a regular file');
  const read = text.split('\n').map((line, i) => ({ line, n: i + 1 })).filter(({ line }) => line.trim()).map(({ line, n }) => {
    try {
      const entry = JSON.parse(line);
      return /^[0-9a-f]{64}$/.test(entry?.words) ? { entry } : { broken: n };
    } catch { return { broken: n }; }
  });
  const broken = read.filter((r) => r.broken).map((r) => r.broken);
  if (broken.length) return { status: 'could-not-measure', reason: `${LEARNED} cannot be read at line ${broken.join(', ')}`, entries: [] };
  return { status: 'ok', entries: read.map((r) => r.entry) };
}

const HIS_WORDS = /The user's words: "(.*)"$/gm;
const holds = (text, words) => [...String(text).matchAll(HIS_WORDS)].some((m) => hashOf(m[1]) === words);

function inMetrics(root, words) {
  return ['events.jsonl', 'events.1.jsonl'].some((name) => {
    let text;
    try { text = fs.readFileSync(path.join(paths(root).metrics, name), 'utf8'); } catch { return false; } // no log: the other two traces decide
    return text.split('\n').some((l) => l.includes(words) && l.includes('"correction_rule"'));
  });
}
function inHistory(root, { fact, words }) {
  if (!/^fact-\d+$/.test(fact)) return false;
  try {
    // --no-textconv: `log -p` would start a converter the project names (lib/safe-git.mjs). --submodule=short: nor one of a submodule.
    const out = runGit(root, ['log', '--all', '--no-color', '--no-ext-diff', '--no-textconv', '--submodule=short', '-p', '--format=', '--', ...STATE_DIRS.map((dir) => `:(glob)**/${dir}/memory/facts/${fact}.md`)], { timeoutMs: GIT_TIMEOUT_MS });
    return holds(out, words);
  } catch { return false; } // no git, no history: the other two traces decide
}

/**
 * Whether there was such a rule: the fact is there, this machine wrote it, or the git history has it. A line
 * that somebody added by hand has none of the three, and must not silence a correction unseen.
 */
const isExplained = (root, entry) => listFacts(root).some((f) => holds(f.body, entry.words)) || inMetrics(root, entry.words) || inHistory(root, entry);

/** The refusals with no trace of the rule they refuse. */
export const unexplained = (root) => refusals(root).entries.filter((e) => !isExplained(root, e));

/** The entry that refuses this sentence, or undefined. Only what may become a rule can have been refused as one. */
const refusalOf = (sentence, entries) => (mayBecomeRule(sentence) ? entries.find((e) => e.words === hashOf(sentence)) : undefined);

/** The sentences to keep as candidates: all but those of a rule that was refused, with its trace. */
export function notRefused(root, sentences) {
  const { entries } = refusals(root);
  return sentences.filter((s) => { const e = refusalOf(s, entries); return !e || !isExplained(root, e); });
}

function titleOf(sentence) {
  if (sentence.length <= TITLE_MAX) return sentence;
  // Two long corrections may share their first words; a short hash keeps their titles apart.
  return `${sentence.slice(0, TITLE_MAX - 12).trimEnd()}... (${hashOf(sentence).slice(0, 6)})`;
}

function bodyOf(candidate, sessions, today, learned) {
  const seen = sessions.map((s) => `\`${s.id}\` (${String(s.at).slice(0, 10)})`).join(', ');
  return [
    `The user's words: "${candidate.sentence}"`,
    '',
    `**Why:** the user gave this same correction in ${sessions.length} different sessions, so Emberdoor wrote it down on ${today} without asking. Nobody has reviewed it.`,
    `**Sessions:** ${seen}.`,
    '**How to apply:** follow it. If it contradicts a newer fact or the request at hand, say so before acting.',
    `**To undo:** delete this file, or set \`expires\`. The same words will not write it again as long as \`${learned}\` is kept.`,
  ].join('\n');
}

/** One line in one write at the end of the file, on a line of its own even when an editor removed the last newline. */
function appendRefusal(root, entry) {
  const before = readInside(root, learnedFile(root)) ?? '';
  safeAppend(root, learnedFile(root), `${before && !before.endsWith('\n') ? '\n' : ''}${JSON.stringify(entry)}\n`);
}

/** The fact and the line that will refuse it later: both, or neither. */
function writeRule(root, c, title, today) {
  const idFloor = checkoutInfo(root).others.reduce((max, w) => Math.max(max, highestFactNumber(w.path)), 0);
  const res = writeFact(root, {
    title, body: bodyOf(c, c.sessions, today, learnedName(root)), type: 'convention', tags: ['correction', 'repeated'],
    confidence: 'medium', source: `the same correction in ${c.sessions.length} sessions`,
  }, today, null, { idFloor });
  const words = hashOf(c.sentence);
  try { appendRefusal(root, { words, fact: res.id, on: today }); } catch (e) {
    if (res.action === 'created') fs.rmSync(res.file, { force: true });
    throw e;
  }
  recordMetric(root, { kind: 'correction_rule', id: res.id, words, sessions: c.sessions.length });
  return { id: res.id, title, sessions: c.sessions.map((s) => s.id) };
}

/**
 * Turn every candidate that reached `minSessions` and may become a rule into a fact. Returns the rules
 * written now: [{ id, title, sessions: string[] }]. Writes nothing when `minSessions` is 0, and throws,
 * having written nothing, when a rule is due and the refusals cannot be read.
 */
export function promoteRepeated(root, minSessions, now = new Date()) {
  if (!(minSessions > 0)) return [];
  const ready = listCandidates(root).filter((c) => (c.sessions || []).length >= minSessions && mayBecomeRule(c.sentence));
  if (!ready.length) return [];
  const known = refusals(root);
  if (known.status === 'could-not-measure') throw new Error(`${known.reason}. It may refuse this rule, so nothing was written; repair the file`);

  const today = now.toISOString().slice(0, 10);
  const titles = new Set(listFacts(root).map((f) => String(f.title)));
  const written = [];
  const settled = [];
  for (const c of ready) {
    const refusal = refusalOf(c.sentence, known.entries);
    if (refusal && !isExplained(root, refusal)) continue; // it stays a candidate, for a person
    const title = titleOf(c.sentence);
    if (!refusal && !titles.has(title)) written.push(writeRule(root, c, title, today));
    settled.push(correctionKey(c.sentence));
  }
  removeCandidates(root, settled);
  if (written.length) buildIndex(root);
  return written;
}
