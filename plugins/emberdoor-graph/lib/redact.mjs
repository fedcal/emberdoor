/**
 * Credential shapes that never enter the graph, in a name, a heading or a path (REQ-GRAPH-029). The
 * shapes are those of the kernel: `secrets.mjs` beside this file is a copy, and a test fails when the
 * two differ. The kernel's list of documented example keys is deliberately not applied: a graph has no
 * reason to keep one.
 */
import { SECRETS, secretMatches } from './secrets.mjs';

export const REDACTED = '[redacted]';

// `NAME=value` as an environment file writes it, and any name that says it holds a secret. The
// lookbehind starts a match only where a name starts, which keeps a long hostile line linear enough.
const ASSIGNMENTS = [
  /(?<![A-Za-z0-9_])([A-Z][A-Z0-9_]{2,}=)(?![=>\s])("[^"]*"|'[^']*'|\S+)/g,
  /(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]{0,80}(?:password|passwd|pwd|secret|token|api[_-]?key|credential)[A-Za-z0-9_.-]{0,80}\s{0,4}=\s{0,4})(?![=>])("[^"]*"|'[^']*'|\S+)/gi,
  // `password: x1`: only one word that holds a letter and a digit, so that "Token: how to choose one" stays.
  /((?:password|passwd|pwd|secret|token|api[ _-]?key|credential)s?\s{0,4}:\s{0,4})(?=\S{0,200}\d)(?=\S{0,200}[A-Za-z])(\S{8,})$/gi,
  /([A-Za-z][A-Za-z0-9+.-]{0,30}:\/\/)([^\s/?#@]+)(?=@)/g,
];

/** `text` with every secret removed, and whether anything was. */
export function redact(text) {
  if (SECRETS.some((s) => secretMatches(s, text).length > 0)) return { text: REDACTED, redacted: true };
  let out = text;
  for (const re of ASSIGNMENTS) out = out.replace(re, `$1${REDACTED}`);
  return { text: out, redacted: out !== text };
}
