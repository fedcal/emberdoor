/**
 * Correction candidates (M09). A user correction is stored as a reviewable candidate, never as memory.
 *
 * PRIVACY. Only the matched sentence is kept — never the surrounding prompt — in
 * `.emberdoor/scratch/corrections/candidates.jsonl`, which is gitignored (by the project's .gitignore
 * and by a `*` .gitignore written beside it, in case the project's lacks the entry). Each sentence
 * is capped and the file is capped. The userinfo of any URL (`scheme://user:pass@host`) is redacted
 * before a sentence is judged or stored; of a sentence that still looks like it carries a credential
 * (`secretKind`) only the kind is kept, "password" or "API key", and none of its words. The ids of the
 * sessions that said it are kept with it. Nothing here writes a fact: the `memory-curator` agent turns a
 * candidate into one after the person's yes, through `memory_write`, and lib/learning.mjs does so for a harmless preference
 * repeated in enough distinct sessions (D72).
 *
 * MATCHING RULES (English and Italian). A sentence counts only if it is a statement (not a question),
 * is 12..MAX_SENTENCE_CHARS long, sits outside code fences and `>` quotes, comes from a prompt of at
 * most MAX_PROMPT_CHARS (longer prompts are pasted material, not corrections), and begins with or
 * contains one of the anchored cues below. See skills/memory/SKILL.md for the table.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, paths } from './emberdoor.mjs';
import { keyStatus, makeKey } from './corrections-key.mjs';
import { safeWrite, readInside } from './safe-write.mjs';
import { SECRETS, redactUrlCredentials } from './secrets.mjs';

export const MAX_SENTENCE_CHARS = 240;
export const MAX_PROMPT_CHARS = 4000;
export const MAX_PER_PROMPT = 3;
export const MAX_CANDIDATES = 50;
const MIN_SENTENCE_CHARS = 12;

// "Usa sempre ..." is an instruction and "funziona sempre male" is a remark: Italian needs the verbs.
const IT_VERB = `(?:usa|fai|scrivi|metti|esegui|lancia|controlla|verifica|rispondi|chiedi|aggiungi|aggiorna|crea|cancella|elimina|rimuovi|modifica|cambia|tocca|committa
  |pubblica|unisci|testa|prova|formatta|leggi|tieni|lascia|preferisci|segui|mostra|spiega|passa|installa|importa|chiama|nomina|traduci|documenta|cita|genera|salva|ignora
  |apri|chiudi|riavvia|rivedi|disattiva|disabilita|salta|accedi)`.replace(/\s+/g, '');

// Anchored at the start of a sentence unless the cue is a fixed phrase that is unambiguous anywhere.
const START = [
  /^(please,?\s+)?(always|never)\s+(?!the\b|a\b|an\b)\S+\s+\S+/i,
  new RegExp(`^(per (favore|piacere),?\\s+)?((${IT_VERB}|${IT_VERB}[mctv]i)\\s+sempre|non\\s+\\S+[aei]re\\s+mai|(mai|sempre)\\s+\\S+[aei]re)\\s+\\S+`, 'i'),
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

// The names under which people say a secret in a sentence. `\w` stops at an accent, hence no `\b` after one.
const NAMED_SECRETS = [
  ['password', 'passwords?|passwd|pwd|pass ?phrases?|passcodes?|parol[ae] d\'ordine'],
  ['PIN', '(?<=\\b(?:the|a|my|your|our|with|as|il|un|mio|tuo|con|come)\\s)pin|pin(?=\\s+(?:(?:is|code|è)\\s+)?\\d{3,})'],
  ['API key', '(?:api|access|private|secret|license)[ _-]?keys?|chiav[ei]\\s+(?:api|privat[ae]|segret[ae]|di accesso)'],
  ['token', '(?<!\\b(?:design|css|colou?r|spacing)\\s)tokens?(?!\\s+(?:budgets?|counts?|limits?|usage|costs?)\\b)'],
  ['credential', 'secrets?|credentials?|segret[oi]|credenzial[ei]|(?<!\\b(?:status|error|exit|http|response)\\s)(?:key|code|codice|chiave)(?!\\s+v?\\d+\\.\\d+\\.\\d)(?=\\s+\\S*\\d{3})'],
].map(([kind, names]) => [kind, names, new RegExp(`\\b(?:${names})(?!\\w)`, 'iu')]);
// After its name, a word of this list says that no value follows: "never print the password in the logs".
const NO_VALUE = `(?:in|into|for|from|on|onto|at|of|and|or|nor|when|where|while|that|which|who|if|unless|by|anywhere|ever|again|here|there|directly|to\\s+(?:the|a|any|anyone|git|disk)
  |nei|nel|nella|nelle|negli|per|da|dai|del|della|su|sui|sulla|e|o|né|quando|dove|che|se|mai|di nuovo|qui)`.replace(/\n\s*/g, '');
const holdsValue = (s, names) => [
  `\\b(?:${names})["'\`]?(?!\\w)\\s+(?!${NO_VALUE}(?![\\p{L}\\p{N}]))[^\\s.!]`, // "the password hunter2", "the password to X"
  `\\b(?:as|for|come|per)\\s+(?:(?:the|a|an|my|your|our|la|il|lo|una?)\\s+)?(?:${names})(?!\\w)`, // "hunter2 as the password"
  `\\b(?:${names})(?!\\w).*\\s(?:is|was|è|era|=)\\s+\\S`, // "the password for staging is X"
].some((r) => new RegExp(r, 'iu').test(s)) || /["'`“‘]\S+["'`”’]|\p{L}\d|\d\p{L}|\d{3,}/u.test(s);
const LOGIN = /\b(?:log(?:ging)?\s?in|sign(?:ing)?\s?in|authenticate|acced\w+|autentic\w+)\s+(?:\S+\s+){0,3}?(?:with|as|con|come)\s+\S/i;

/**
 * The kind of secret a sentence seems to hold, or null. Read after the userinfo of URLs was redacted. It errs
 * on the side of "yes": words lost cost little, a stored password a lot.
 */
export function secretKind(s) {
  const named = NAMED_SECRETS.find(([, , re]) => re.test(s));
  const known = SECRETS.find(({ re }) => re.test(s));
  if (known) return known.label;
  if (SECRET.some((r) => r.test(s))) return named?.[0] ?? (/pass|pwd/i.test(s) ? 'password' : 'credential');
  if (named && holdsValue(s, named[1])) return named[0];
  return LOGIN.test(s) ? 'login' : null;
}

/** What is kept of such a sentence. The kinds are a closed list, so nobody's words can stand in it. */
const withheld = (kind) => `[words not kept: the sentence held ${/^[aeio]/i.test(kind) ? 'an' : 'a'} ${kind}]`;
const WITHHELD = new Set([...SECRETS.map((x) => x.label), ...NAMED_SECRETS.map(([kind]) => kind), 'login'].map(withheld));
const storable = (s) => { const kind = WITHHELD.has(s) ? null : secretKind(s); return kind ? withheld(kind) : s; };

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
    if (!START.some((r) => r.test(s)) && !ANYWHERE.some((r) => r.test(s))) continue;
    const kept = storable(s);
    if (!out.includes(kept)) out.push(kept);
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
/** Only text: the mark is made on the text of an id, and `['a']` has the same text as `'a'`. */
const isSession = (id) => typeof id === 'string' && SESSION_ID.test(id);

/**
 * A session counts only when this machine saw it, in this project: the store sits in the project, so
 * whoever sends a project can put lines in it. The mark is made with a key that stays with the person
 * (lib/corrections-key.mjs).
 */
function markOf(key, root, sentence, id) {
  let real = root;
  try { real = fs.realpathSync.native(root); } catch { /* the folder as named */ }
  return crypto.createHmac('sha256', key).update([real, correctionKey(sentence), id].join('\0')).digest('hex');
}
/** The sessions of `c` that were counted here, each once. */
function counted(root, c, key) {
  if (!key || !Array.isArray(c.sessions)) return [];
  const own = c.sessions.filter((s) => isSession(s?.id) && s.mark === markOf(key, root, c.sentence, s.id));
  return [...new Map(own.map((s) => [s.id, s])).values()];
}

/** The lines as they are on the disk: which sessions count is not asked. */
function storedCandidates(root) {
  try {
    return (readInside(root, storeFile(root)) ?? '').split('\n').filter(Boolean).flatMap((l) => {
      try { const c = JSON.parse(l); return typeof c.sentence === 'string' ? [c] : []; } catch { return []; }
    });
  } catch { return []; }
}

/** With the sessions that count. Without a key that can be read, none does: `keyStatus` says why. Makes nothing. */
export function listCandidates(root) {
  const stored = storedCandidates(root);
  const { key } = stored.some((c) => Array.isArray(c.sessions) && c.sessions.length) ? keyStatus() : { key: null };
  return stored.map((c) => ({ ...c, sessions: counted(root, c, key) }));
}

export function pendingCount(root) {
  return storedCandidates(root).length;
}

/**
 * Append new sentences (deduplicated, newest kept when over the cap) and add `session` to the ones
 * already there. Returns the count of new ones. The store is the sink, so it redacts and screens
 * again rather than trusting its caller. Without a usable session id the sentence is stored and
 * counts for no session. This is the one place that makes the key, and only while the learning is on.
 * Without a key the stored sessions stay as they are: they count again when it can be read.
 */
export function recordCorrections(root, sentences, now = new Date(), session = null) {
  const clean = new Map(sentences.map((s) => storable(redactUrlCredentials(String(s))).slice(0, MAX_SENTENCE_CHARS))
    .filter(Boolean).reverse().map((s) => [correctionKey(s), s]));
  if (!clean.size) return 0;
  const usable = isSession(session);
  const { key } = makeKey({ create: usable && config(root).learning.correctionSessions > 0 });
  const seen = usable && key;
  const at = now.toISOString();
  const seenIn = (sentence) => (seen ? [{ id: session, at, mark: markOf(key, root, sentence, session) }] : []);
  const existing = storedCandidates(root).map((c) => (key ? { ...c, sessions: counted(root, c, key) } : c));
  const known = new Set(existing.map((c) => correctionKey(c.sentence)));
  const updated = existing.map((c) => {
    const sessions = Array.isArray(c.sessions) ? c.sessions : [];
    const again = clean.has(correctionKey(c.sentence)) && seen && !sessions.some((s) => s.id === session);
    return again ? { ...c, sessions: [...sessions, ...seenIn(c.sentence)] } : c;
  });
  const fresh = [...clean].filter(([key]) => !known.has(key)).reverse().map(([, sentence]) => ({ at, sentence, sessions: seenIn(sentence) }));
  if (!fresh.length && updated.every((c, i) => c === existing[i])) return 0;
  saveCandidates(root, [...updated, ...fresh].slice(-MAX_CANDIDATES));
  return fresh.length;
}

/** Drop the candidates whose correctionKey is listed: a rule now says the same. */
export function removeCandidates(root, keys) {
  const gone = new Set(keys);
  const existing = storedCandidates(root);
  const left = existing.filter((c) => !gone.has(correctionKey(c.sentence)));
  if (left.length !== existing.length) saveCandidates(root, left);
}

function saveCandidates(root, all) {
  const file = storeFile(root);
  const ignore = path.join(paths(root).scratch, '.gitignore');
  if (!fs.existsSync(ignore)) safeWrite(root, ignore, '*\n');
  // Another session may be reading: safeWrite gives it the old list or the new one, never half of it.
  safeWrite(root, file, all.map((c) => `${JSON.stringify(c)}\n`).join(''));
}
