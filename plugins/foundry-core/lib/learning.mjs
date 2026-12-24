/**
 * A correction repeated in enough sessions becomes a rule (ROADMAP M102, decision D72).
 *
 * This is the ONE path from a user's words to memory that does not pass through `memory-curator`,
 * and it is narrow on purpose:
 *
 *  - the same words, in `learning.correctionSessions` DISTINCT sessions (default 3, 0 = never).
 *    "Same" ignores case, spacing, the kind of apostrophe and the final full stop, nothing else;
 *  - an instruction whose words LAST ("never use mocks", "from now on ..."), as lib/lasting.mjs decides.
 *    A plain "don't ...", a reaction ("that's wrong") or anything about this moment stays a candidate
 *    for the curator, and a person approves it;
 *  - never a sentence holding an e-mail address or a redacted credential: the fact file is meant to be
 *    committed, the candidate store is not;
 *  - once. A rule a person deleted, replaced or let expire is not written again. The memory keeps the
 *    refusal in `learned.jsonl`, beside the facts and committed with them, so emptying the scratch
 *    folder does not bring the rule back. It holds a hash and no words: whoever deletes a rule for
 *    what it says finds nothing left. Any fact that ever carried the title counts too.
 *
 * lib/corrections.mjs captures and counts, and still never writes a fact. This module writes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths, listFacts, writeFact, buildIndex, recordMetric } from './foundry.mjs';
import { listCandidates, removeCandidates, correctionKey } from './corrections.mjs';
import { isLasting } from './lasting.mjs';
import { checkoutInfo, highestFactNumber } from './worktrees.mjs';

const TITLE_MAX = 80; // fact.v1

const PERSONAL = [/[\w.+-]+@[\w-]+\.\w/, /\[REDACTED\]/];

/** Whether a sentence may become a rule with nobody asked: it lasts, and it names nobody. */
export const isStandingInstruction = (sentence) => isLasting(sentence) && !PERSONAL.some((r) => r.test(String(sentence)));

const hashOf = (sentence) => crypto.createHash('sha256').update(correctionKey(sentence)).digest('hex');
const learnedFile = (root) => path.join(paths(root).memory, 'learned.jsonl');

/**
 * The hashes of what was a rule once. No file means none yet. A line that cannot be read (a merge marker)
 * is skipped, the others hold. A file that cannot be opened throws: guessing "none" would undo an undo.
 */
function learnedBefore(root) {
  let text;
  try { text = fs.readFileSync(learnedFile(root), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return new Set(); throw e; }
  return new Set(text.split('\n').flatMap((l) => { try { return [JSON.parse(l).words]; } catch { return []; } }).filter((h) => typeof h === 'string'));
}

/** The sentences that have not been a rule before: saying one again is not a new candidate. */
export function notYetRules(root, sentences) {
  const done = learnedBefore(root);
  return sentences.filter((s) => !done.has(hashOf(s)));
}

function titleOf(sentence) {
  if (sentence.length <= TITLE_MAX) return sentence;
  // Two long corrections may share their first words; a short hash keeps their titles apart.
  return `${sentence.slice(0, TITLE_MAX - 12).trimEnd()}... (${hashOf(sentence).slice(0, 6)})`;
}

function bodyOf(candidate, sessions, today) {
  const seen = sessions.map((s) => `\`${s.id}\` (${String(s.at).slice(0, 10)})`).join(', ');
  return [
    `The user's words: "${candidate.sentence}"`,
    '',
    `**Why:** the user gave this same correction in ${sessions.length} different sessions, so Foundry wrote it down on ${today} without asking. Nobody has reviewed it.`,
    `**Sessions:** ${seen}.`,
    '**How to apply:** follow it. If it contradicts a newer fact or the request at hand, say so before acting.',
    '**To undo:** delete this file, or set `expires`. The same words will not write it again as long as `.foundry/memory/learned.jsonl` is kept.',
  ].join('\n');
}

/**
 * Turn every candidate that reached `minSessions` into a fact. Returns the rules written now:
 * [{ id, title, sessions: string[] }]. Writes nothing when `minSessions` is 0.
 */
export function promoteRepeated(root, minSessions, now = new Date()) {
  if (!(minSessions > 0)) return [];
  const ready = listCandidates(root).filter((c) => (c.sessions || []).length >= minSessions && isStandingInstruction(c.sentence));
  if (!ready.length) return [];

  const today = now.toISOString().slice(0, 10);
  const done = learnedBefore(root);
  const titles = new Set(listFacts(root).map((f) => String(f.title)));
  const written = [];
  const settled = [];
  for (const c of ready) {
    settled.push(correctionKey(c.sentence));
    const title = titleOf(c.sentence);
    if (done.has(hashOf(c.sentence)) || titles.has(title)) continue;
    const idFloor = checkoutInfo(root).others.reduce((max, w) => Math.max(max, highestFactNumber(w.path)), 0);
    const res = writeFact(root, {
      title, body: bodyOf(c, c.sessions, today), type: 'convention', tags: ['correction', 'repeated'],
      confidence: 'medium', source: `the same correction in ${c.sessions.length} sessions`,
    }, today, null, { idFloor });
    fs.appendFileSync(learnedFile(root), `${JSON.stringify({ words: hashOf(c.sentence), fact: res.id, on: today })}\n`);
    recordMetric(root, { kind: 'correction_rule', id: res.id, sessions: c.sessions.length });
    written.push({ id: res.id, title, sessions: c.sessions.map((s) => s.id) });
  }
  removeCandidates(root, settled);
  if (written.length) buildIndex(root);
  return written;
}
