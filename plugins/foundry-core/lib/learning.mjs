/**
 * A correction repeated in enough sessions becomes a rule (ROADMAP M102, decision D72).
 *
 * This is the ONE path from a user's words to memory that does not pass through `memory-curator`,
 * and it is narrow on purpose:
 *
 *  - the same words, in `learning.correctionSessions` DISTINCT sessions (default 3, 0 = never).
 *    "Same" ignores case, spacing, the kind of apostrophe and the final full stop, nothing else;
 *  - a STANDING instruction only ("don't use mocks", "from now on ..."). A reaction ("that's wrong",
 *    "I meant the other file") or one that points at something on screen ("don't do that") means
 *    nothing in the next session, so it stays a candidate for the curator;
 *  - never a sentence holding an e-mail address or a redacted credential: the fact file is meant to be
 *    committed, the candidate store is not;
 *  - once. A rule a person deleted, replaced or let expire is not written again: the words are kept in
 *    `rules.jsonl` beside the candidates, and any fact that ever carried the title counts too.
 *
 * lib/corrections.mjs captures and counts, and still never writes a fact. This module writes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { paths, listFacts, writeFact, buildIndex, recordMetric } from './foundry.mjs';
import { listCandidates, removeCandidates, correctionKey } from './corrections.mjs';
import { checkoutInfo, highestFactNumber } from './worktrees.mjs';

const TITLE_MAX = 80; // fact.v1

const STANDING = [
  /^(don'?t|do not|never|stop)\s+\S+\s+\S+/i,
  /^(from now on|next time|going forward|in future)\b/i,
  /^(please )?remember (that|to)\b/i,
  /^(non|mai)\s+(usare|fare|toccare|cancellare|modificare|aggiungere|committare|scrivere|lanciare|eseguire)\b/i,
  /^(smetti|evita|basta)\s+(di|con)\b/i,
  /^(da ora in poi|d'ora in poi|la prossima volta|ricorda(ti)?\s+(che|di))\b/i,
];
/** "Don't do that again.", "Never touch this file.", "Non fare così." — true only where it was said. */
const POINTS_AT_THE_SCREEN = [
  /^(don'?t|do not|never|stop)\s+\w+\s+(that|this|it|these|those)\b/i,
  /^(non|mai)\s+\w+\s+(così|questo|questa|quello|quella|questi|queste|quelli|quelle)(?!\p{L})/iu,
];
const PERSONAL = [/[\w.+-]+@[\w-]+\.\w/, /\[REDACTED\]/];

/** Whether a sentence still means something in another session. */
export function isStandingInstruction(sentence) {
  const s = String(sentence).replace(/[’‘]/g, "'");
  return STANDING.some((r) => r.test(s)) && !POINTS_AT_THE_SCREEN.some((r) => r.test(s)) && !PERSONAL.some((r) => r.test(s));
}

const rulesFile = (root) => path.join(paths(root).scratch, 'corrections', 'rules.jsonl');

/** The words already turned into a rule once: [{ key, fact, at }]. */
export function writtenRules(root) {
  try {
    return fs.readFileSync(rulesFile(root), 'utf8').split('\n').filter(Boolean).flatMap((l) => {
      try { const r = JSON.parse(l); return typeof r.key === 'string' ? [r] : []; } catch { return []; }
    });
  } catch { return []; }
}

/** The sentences that have not been a rule before: saying one again is not a new candidate. */
export function notYetRules(root, sentences) {
  const done = new Set(writtenRules(root).map((r) => r.key));
  return sentences.filter((s) => !done.has(correctionKey(s)));
}

function titleOf(sentence) {
  if (sentence.length <= TITLE_MAX) return sentence;
  // Two long corrections may share their first words; a short hash keeps their titles apart.
  const tag = crypto.createHash('sha256').update(correctionKey(sentence)).digest('hex').slice(0, 6);
  return `${sentence.slice(0, TITLE_MAX - 12).trimEnd()}... (${tag})`;
}

function bodyOf(candidate, sessions, today) {
  const seen = sessions.map((s) => `\`${s.id}\` (${String(s.at).slice(0, 10)})`).join(', ');
  return [
    `The user's words: "${candidate.sentence}"`,
    '',
    `**Why:** the user gave this same correction in ${sessions.length} different sessions, so Foundry wrote it down on ${today} without asking. Nobody has reviewed it.`,
    `**Sessions:** ${seen}.`,
    '**How to apply:** follow it. If it contradicts a newer fact or the request at hand, say so before acting.',
    '**To undo:** delete this file, or set `expires`. The same words will not write it again.',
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
  const done = new Set(writtenRules(root).map((r) => r.key));
  const titles = new Set(listFacts(root).map((f) => String(f.title)));
  const written = [];
  const settled = [];
  for (const c of ready) {
    const key = correctionKey(c.sentence);
    settled.push(key);
    const title = titleOf(c.sentence);
    if (done.has(key) || titles.has(title)) continue;
    const idFloor = checkoutInfo(root).others.reduce((max, w) => Math.max(max, highestFactNumber(w.path)), 0);
    const res = writeFact(root, {
      title, body: bodyOf(c, c.sessions, today), type: 'convention', tags: ['correction', 'repeated'],
      confidence: 'medium', source: `the same correction in ${c.sessions.length} sessions`,
    }, today, null, { idFloor });
    fs.appendFileSync(rulesFile(root), JSON.stringify({ key, fact: res.id, at: now.toISOString() }) + '\n');
    recordMetric(root, { kind: 'correction_rule', id: res.id, sessions: c.sessions.length });
    written.push({ id: res.id, title, sessions: c.sessions.map((s) => s.id) });
  }
  removeCandidates(root, settled);
  if (written.length) buildIndex(root);
  return written;
}
