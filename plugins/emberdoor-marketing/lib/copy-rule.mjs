// What is wrong with a piece of outbound copy, by the records of the project: the claim rows, the voice profile and
// the competitor register. One reading for the hook (hooks/guard-copy.mjs) and the batch check (check-copy.mjs).
// It reads words, not meaning: no finding says that a claim is false, and silence does not say that it is true.
import path from 'node:path';
import { BENIGN_SUPERLATIVE, DRAFT_SUPERLATIVES, figuresIn } from './claim-rule.mjs';
import { covers } from './claims.mjs';
import { after, expiryDaysOf } from './expiry.mjs';
import { readPlain } from './safe-write.mjs';
import { stateBase } from './state-folders.mjs';

export const MAX_SCAN = 200_000;
const PROSE = new Set(['.md', '.mdx', '.markdown', '.txt', '.html', '.htm', '.rst', '.adoc', '.tex']);
/** Trees that hold these words as data, wherever a project declares its copy. */
const NEVER = /(^|\/)(node_modules|\.git|\.emberdoor|\.foundry|test|tests|__tests__|spec|fixtures|snapshots)(\/|$)/;
const COMPARES = /(?<!\p{L})(?:than|vs\.?|versus|unlike|compared (?:to|with)|alternative to|instead of|rispetto a[il]?|a differenza di|meglio di|invece di|più \p{L}+ di)(?!\p{L})/iu;

/** The longest text read by the hook: the claim rule is not linear, and the hook has ten seconds. */
export const MAX_HOOK_SCAN = 40_000;

const list = (v) => (Array.isArray(v) ? v : []);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Is `rel` (from the project root, with `/`) a copy file under one of the declared paths? */
export function isCopy(rel, paths) {
  if (!rel || rel.startsWith('..') || NEVER.test(rel) || !PROSE.has(path.extname(rel).toLowerCase())) return false;
  return list(paths).some((p) => {
    if (typeof p !== 'string' || !p) return false;
    const base = p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/(\/\*\*.*|\/+)$/, '');
    return base === '.' || rel === base || rel.startsWith(`${base}/`);
  });
}

/** `{ value }`, `{}` when there is no such file, `{ unread }` when there is one that cannot be read. */
function readRecord(root, name) {
  try {
    return { value: JSON.parse(readPlain(path.resolve(root, name))) };
  } catch (error) {
    return error?.code === 'ENOENT' ? {} : { unread: name };
  }
}

/** The records of the project, from its configured places. */
export function records(root, paths = {}, on = new Date().toISOString().slice(0, 10)) {
  const ledger = readRecord(root, paths.claims ?? 'marketing/claims.json');
  const rows = list(ledger.value?.claims ?? ledger.value)
    .filter((c) => (c?.source?.url || c?.source?.path) && isDay(c.source.checkedOn) && c.source.checkedOn <= on);
  const voice = readRecord(root, paths.voice ?? path.join(stateBase(root), 'voice.json'));
  const register = readRecord(root, paths.competitors ?? 'marketing/competitors.json');
  return { rows, voice: voice.value, register: register.value, unread: [ledger.unread, voice.unread, register.unread].filter(Boolean), on };
}

const lineOf = (text, at) => text.slice(0, at).split('\n').length;
const excerpt = (text, at, length) => text.slice(Math.max(0, at - 24), at + length + 40).replace(/\s+/g, ' ').trim().slice(0, 100);
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The banned phrases and patterns of the voice profile: only a ban is enforced, a trait is not. */
export function voiceFindings(text, voice) {
  if (!voice) return [];
  if (voice.format !== 'voice.v1' || !Array.isArray(voice.banned)) return [{ kind: 'voice-unread', line: 1, detail: 'voice profile: not format voice.v1 with a "banned" list' }];
  const found = [];
  for (const ban of voice.banned) {
    let re = null;
    try {
      if (typeof ban?.pattern === 'string' && ban.pattern.length <= 200) re = new RegExp(ban.pattern, 'giu');
      else if (typeof ban?.phrase === 'string' && ban.phrase) re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(ban.phrase)}(?![\\p{L}\\p{N}])`, 'giu');
    } catch { /* reported below */ }
    if (!re) { found.push({ kind: 'voice-unread', line: 1, detail: `voice profile: a ban that cannot be read ${JSON.stringify(ban).slice(0, 80)}` }); continue; }
    const m = re.exec(text);
    if (m) found.push({ kind: 'banned', line: lineOf(text, m.index), detail: `${JSON.stringify(ban.pattern ?? ban.phrase)} in "${excerpt(text, m.index, m[0].length)}"` });
  }
  return found;
}

function proofFindings(text, rows) {
  const claims = figuresIn(text).map((f) => ({ kind: f.kind, at: f.at, fragment: f.fragment }));
  for (const re of DRAFT_SUPERLATIVES) {
    for (const m of text.matchAll(re)) {
      if (BENIGN_SUPERLATIVE.test(text.slice(Math.max(0, m.index - 24), m.index + m[0].length + 24))) continue;
      if (!claims.some((c) => m.index < c.at + c.fragment.length && c.at < m.index + m[0].length)) claims.push({ kind: 'superlative', at: m.index, fragment: m[0] });
    }
  }
  return claims.filter((f) => !rows.some((row) => covers(text, row, f)))
    .map((f) => ({ kind: f.kind, line: lineOf(text, f.at), detail: `no claim row for "${excerpt(text, f.at, f.fragment.length)}"` }));
}

function competitorFindings(text, register, on) {
  const rows = list(register?.claims).filter((r) => typeof r?.competitor === 'string' && r.competitor);
  const found = [];
  for (const name of new Set(rows.map((r) => r.competitor))) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, 'iu');
    const at = text.search(re);
    if (at === -1) continue;
    const own = rows.filter((r) => r.competitor === name);
    const stale = own.find((r) => !(Number(expiryDaysOf(register, r)) > 0) || !isDay(r.retrievedOn) || after(r.retrievedOn, Number(expiryDaysOf(register, r))) < on);
    if (stale) {
      const why = !(Number(expiryDaysOf(register, stale)) > 0) ? 'has no expiry: set "expiryDays"' : !isDay(stale.retrievedOn) ? 'has no day it was read' : `was read on ${stale.retrievedOn} and has expired`;
      found.push({ kind: 'expired-source', line: lineOf(text, at), detail: `the register row about ${name} ${why}` });
    }
    const sentence = text.split(/(?<=[.!?])\s+|\n+/).find((s) => re.test(s) && COMPARES.test(s));
    if (sentence) found.push({ kind: 'comparative', line: lineOf(text, text.indexOf(sentence)), competitor: name, detail: `compares with ${name}: "${sentence.trim().slice(0, 100)}"` });
  }
  return found;
}

/** `[{ kind, line, detail }]` for one text, by the records of records(). */
export function copyFindings(text, { rows, voice, register, unread, on }, limit = MAX_SCAN) {
  const part = text.slice(0, limit);
  return [
    ...(text.length > limit ? [{ kind: 'too-long', line: 1, detail: `only the first ${limit} of ${text.length} characters were read: run check-copy.mjs on the file` }] : []),
    ...unread.map((name) => ({ kind: 'record-unread', line: 1, detail: `${name} cannot be read` })),
    ...voiceFindings(part, voice), ...competitorFindings(part, register, on), ...proofFindings(part, rows),
  ];
}
