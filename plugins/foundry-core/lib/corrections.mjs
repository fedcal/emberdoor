/**
 * Correction candidates (M09). A user correction is stored as a reviewable candidate, never as memory.
 *
 * PRIVACY. Only the matched sentence is kept — never the surrounding prompt — in
 * `.foundry/scratch/corrections/candidates.jsonl`, which is gitignored (by the project's .gitignore
 * and by a `*` .gitignore written beside it, in case the project's lacks the entry). Each sentence
 * is capped and the file is capped. The userinfo of any URL (`scheme://user:pass@host`) is redacted
 * before a sentence is judged or stored; a sentence that still looks like it carries a credential
 * (lib/secrets.mjs shapes, or the broader heuristics below) is dropped. The ids of the sessions
 * that said it are kept with it. Nothing here writes a fact: the `memory-curator` agent turns a
 * candidate into one, through `memory_write`, and lib/learning.mjs does so for a standing instruction
 * repeated in enough distinct sessions (D72).
 *
 * MATCHING RULES (English and Italian). A sentence counts only if it is a statement (not a question),
 * is 12..MAX_SENTENCE_CHARS long, sits outside code fences and `>` quotes, comes from a prompt of at
 * most MAX_PROMPT_CHARS (longer prompts are pasted material, not corrections), and begins with or
 * contains one of the anchored cues below, or is a lasting instruction ("always use ...",
 * lib/lasting.mjs). See skills/memory/SKILL.md for the table.
 */
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './foundry.mjs';
import { isLasting } from './lasting.mjs';
import { SECRETS, redactUrlCredentials } from './secrets.mjs';

export const MAX_SENTENCE_CHARS = 240;
export const MAX_PROMPT_CHARS = 4000;
export const MAX_PER_PROMPT = 3;
export const MAX_CANDIDATES = 50;
const MIN_SENTENCE_CHARS = 12;

// Anchored at the start of a sentence unless the cue is a fixed phrase that is unambiguous anywhere.
const START = [
  /^(no|nope)\b[\s,.!:-]+(?!problem\b|worries\b|thanks\b)\S/i,
  /^(that'?s|that is|this is|it'?s|it is) (not|wrong|incorrect)\b/i,
  /^(don'?t|do not|never|stop)\s+\S+\s+\S+/i,
  /^(actually|instead)\b[\s,]+\S+/i,
  /^from now on\b/i,
  /^(next time|going forward|in future)\b/i,
  /^(please )?remember (that|to)\b/i,
  /^non (è|e'|era|sei|hai|funziona così|va bene|va così)\b/i,
  /^(non|mai)\s+(usare|usarlo|usarla|fare|farlo|toccare|cancellare|modificare|aggiungere|committare|scrivere|lanciare|eseguire)\b/i,
  /^(smetti|evita|basta)\s+(di|con)\b/i,
  /^(da ora in poi|d'ora in poi|la prossima volta|ricorda(ti)?\s+(che|di))\b/i,
  /^(hai|avete)\s+(sbagliato|dimenticato|frainteso|capito male)\b/i,
];
const ANYWHERE = [
  /\bi (told|said to|asked) you\b/i,
  /\bi (said|meant)\b(?! (that )?(it|this) (is|was)\b)/i,
  /\bthat'?s not what i (asked|meant|wanted|said)\b/i,
  /\byou (should have|shouldn'?t have|forgot to|misunderstood|got (it|that) wrong)\b/i,
  /\bti (avevo|ho) (detto|chiesto)\b/i,
  /\b(non è|non e') (quello|ciò) che (intendevo|volevo|ho chiesto|ho detto)\b/i,
  /\b(intendevo|volevo dire)\b/i,
];

// Broader than SECRETS on purpose: a dropped correction costs little, a stored credential a lot.
// The key-name rule is not anchored on `\b`, so `access_token=`, `client_secret:` and
// `DB_PASSWORD=` are caught too (`_` is a word character, so `\btoken` never matched them).
const SECRET = [
  /\bsk-[A-Za-z0-9_-]{16,}/, /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, /\bAKIA[0-9A-Z]{12,}/,
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{8,}/, /\bxox[abposr]-[A-Za-z0-9-]{8,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./,
  /\bbearer\s+[A-Za-z0-9._~+/-]{16,}/i,
  /(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|credentials?)["']?\s*[=:]\s*\S+/i,
  /\b(password|passwd|pwd)\s+(is|è|e'|era)\s+\S+/i,
  /\b[A-Fa-f0-9]{32,}\b/, /\b[A-Za-z0-9+/_-]{40,}={0,2}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  // Userinfo the redaction could not parse, e.g. a password with an unencoded `/`.
  /:\/\/\S*:\S*@/,
];

/** True when `s` still looks like it carries a credential after URL userinfo was redacted. */
function looksSecret(s) {
  return SECRET.some((r) => r.test(s)) || SECRETS.some(({ re }) => re.test(s));
}

function splitSentences(text) {
  return text
    .replace(/```[\s\S]*?```/g, '\n')
    .split('\n')
    .filter((line) => !/^\s*>/.test(line))
    .join(' ')
    .split(/(?<=[.!])\s+|\s*\n+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Return at most MAX_PER_PROMPT correction sentences found in `prompt`. Pure; no I/O. */
export function extractCorrections(prompt) {
  const text = String(prompt ?? '');
  if (!text || text.length > MAX_PROMPT_CHARS || /^\s*(\/|<)/.test(text)) return [];
  const out = [];
  for (const raw of splitSentences(text)) {
    const s = redactUrlCredentials(raw.replace(/\s+/g, ' '));
    if (s.length < MIN_SENTENCE_CHARS || s.length > MAX_SENTENCE_CHARS) continue;
    if (s.endsWith('?')) continue;
    if (/^["'“‘`]/.test(s)) continue;
    if (looksSecret(s)) continue;
    if (!START.some((r) => r.test(s)) && !ANYWHERE.some((r) => r.test(s)) && !isLasting(s)) continue;
    if (!out.includes(s)) out.push(s);
    if (out.length >= MAX_PER_PROMPT) break;
  }
  return out;
}

const storeFile = (root) => path.join(paths(root).scratch, 'corrections', 'candidates.jsonl');

/** The same correction said again: case, spacing, apostrophes and the final stop do not count. */
export function correctionKey(sentence) {
  return String(sentence).normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!\s]+$/, '').toLowerCase();
}

const SESSION_ID = /^[\w-]{1,64}$/;

export function listCandidates(root) {
  try {
    return fs.readFileSync(storeFile(root), 'utf8').split('\n').filter(Boolean).flatMap((l) => {
      try { const c = JSON.parse(l); return typeof c.sentence === 'string' ? [c] : []; } catch { return []; }
    });
  } catch { return []; }
}

export function pendingCount(root) {
  return listCandidates(root).length;
}

/**
 * Append new sentences (deduplicated, newest kept when over the cap) and add `session` to the ones
 * already there. Returns the count of new ones. The store is the sink, so it redacts and screens
 * again rather than trusting its caller. Without a usable session id the sentence is stored and
 * counts for no session.
 */
export function recordCorrections(root, sentences, now = new Date(), session = null) {
  const existing = listCandidates(root);
  const at = now.toISOString();
  const seen = SESSION_ID.test(String(session ?? '')) ? [{ id: session, at }] : [];
  const clean = new Map(sentences.map((s) => redactUrlCredentials(String(s)).slice(0, MAX_SENTENCE_CHARS))
    .filter((s) => s && !looksSecret(s)).reverse().map((s) => [correctionKey(s), s]));
  if (!clean.size) return 0;
  const known = new Set(existing.map((c) => correctionKey(c.sentence)));
  const updated = existing.map((c) => {
    const sessions = Array.isArray(c.sessions) ? c.sessions : [];
    const again = clean.has(correctionKey(c.sentence)) && seen.length && !sessions.some((s) => s.id === session);
    return again ? { ...c, sessions: [...sessions, ...seen] } : c;
  });
  const fresh = [...clean].filter(([key]) => !known.has(key)).reverse().map(([, sentence]) => ({ at, sentence, sessions: seen }));
  if (!fresh.length && updated.every((c, i) => c === existing[i])) return 0;
  saveCandidates(root, [...updated, ...fresh].slice(-MAX_CANDIDATES));
  return fresh.length;
}

/** Drop the candidates whose correctionKey is listed: a rule now says the same. */
export function removeCandidates(root, keys) {
  const gone = new Set(keys);
  const existing = listCandidates(root);
  const left = existing.filter((c) => !gone.has(correctionKey(c.sentence)));
  if (left.length !== existing.length) saveCandidates(root, left);
}

function saveCandidates(root, all) {
  const file = storeFile(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const ignore = path.join(paths(root).scratch, '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n');
  fs.writeFileSync(file, all.map((c) => `${JSON.stringify(c)}\n`).join(''));
}
