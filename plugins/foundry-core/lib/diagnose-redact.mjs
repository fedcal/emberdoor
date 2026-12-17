/**
 * Redaction and output audit for `foundry transcript` (REQ-SP-026, REQ-ECCS-024).
 *
 * A transcript is untrusted data and may hold anything the session ever touched. Three rules:
 *  1. Redact the FULL decoded text first, then truncate. Cutting first would leave the prefix of a
 *     secret shorter than its detector's minimum length, and the prefix would print.
 *  2. Only decoded string values are redacted (JSON escapes such as `\u0041` or `\n` are resolved
 *     by the parser before this module sees them), so a credential written with escapes is seen
 *     as the credential it is.
 *  3. Every string that is printed or stored goes through `auditOutput`, a second pass written
 *     separately from the first. A hit fails closed: nothing is emitted.
 *
 * The credential shapes are the detectors of lib/secrets.mjs, shared with the write gate, so a
 * detector added there protects this report too. Node standard library only; no I/O.
 */
import { SECRETS, REDACTED, redactUrlCredentials } from './secrets.mjs';

const globalCopy = (re, flags = '') => new RegExp(re.source, [...new Set([...(re.flags + flags)])].filter((f) => f !== 'g').join('') + 'g');

// `private-key` in SECRETS matches the header only; the body would stay. Redact header to footer,
// or to the end of the text when the footer is missing (a truncated key is still a key).
const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|$)/g;
const AUTH_SCHEME = /\b(Bearer|Basic|Token)(\s+)[A-Za-z0-9._~+/=-]{12,}/gi;
// `name = value` or `"name": "value"` where the name says it is a credential.
const ASSIGNMENT = /\b([A-Za-z0-9_.-]*(?:password|passwd|passphrase|secret|token|api[_-]?key|apikey|authorization|credential|private[_-]?key)[A-Za-z0-9_.-]*)(["']?\s*[:=]\s*["']?)([^\s"',;&]{6,})/gi;

const DETECTORS = Object.freeze(SECRETS.map((s) => globalCopy(s.re)));

/** Replace every credential shape in `text`. Pure; run it on the whole text, before any cut. */
export function redactText(text) {
  let out = String(text ?? '').replace(PRIVATE_KEY_BLOCK, REDACTED);
  for (const re of DETECTORS) out = out.replace(re, REDACTED);
  out = redactUrlCredentials(out);
  out = out.replace(AUTH_SCHEME, (m, scheme, gap) => `${scheme}${gap}${REDACTED}`);
  return out.replace(ASSIGNMENT, (m, name, glue, value) => (value.startsWith('[REDACTED') ? m : `${name}${glue}${REDACTED}`));
}

/** Control characters and ANSI escapes become one space; the text stays one line. */
export function flatten(text) {
  return String(text)
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** Redact, flatten, then cut to `max` characters (with an ellipsis that counts toward `max`). */
export function excerpt(text, max) {
  const clean = flatten(redactText(text));
  const limit = Math.max(8, Math.floor(max));
  return clean.length <= limit ? clean : `${clean.slice(0, limit - 3)}...`;
}

// The audit pass. It does not call redactText: it re-detects with its own patterns, including the
// vendor documentation examples that the write gate allows and a report has no reason to print.
const AUDIT = Object.freeze([
  ...DETECTORS,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY/,
  /\b[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s/?#@]*:[^\s/?#@]+@/,
  /\b(?:Bearer|Basic)\s+(?!\[REDACTED)[A-Za-z0-9._~+/=-]{12,}/i,
  /(?:password|passwd|secret|api[_-]?key|apikey|authorization)["']?\s*[:=]\s*["']?(?!\[REDACTED)[^\s"',;&]{6,}/i,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/,
  /\bsk-[A-Za-z0-9_-]{20,}/,
]);

/** The number of audit patterns that still match `text`; 0 means it may be printed or stored. */
export function auditOutput(text) {
  const s = String(text);
  return AUDIT.reduce((n, re) => n + (new RegExp(re.source, re.flags.replace('g', '')).test(s) ? 1 : 0), 0);
}
