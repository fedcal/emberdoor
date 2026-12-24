/**
 * Credential shapes that never enter the graph, in a name, a heading or a path (REQ-GRAPH-029).
 * The plugin cannot import the kernel once installed, so `SHAPES` is a copy of the patterns of
 * `foundry-core/lib/secrets.mjs` and a test fails when the two differ. The kernel's list of
 * documented example keys is deliberately not applied: a graph has no reason to keep one.
 */
export const SHAPES = Object.freeze([
  /\bAKIA[0-9A-Z]{16}\b/,
  /\baws_secret_access_key\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}/i,
  /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/,
  /\bsk-ant-[A-Za-z0-9_-]{20,}\b/,
  /\bsk-(?:(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}|[A-Za-z0-9]{32,})\b/,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\b(postgres(ql)?|mysql|mongodb(\+srv)?):\/\/[^\s:@/]+:[^\s:@/]+@/,
]);

export const REDACTED = '[redacted]';

// `NAME=value` as an environment file writes it, and any name that says it holds a secret. The
// lookbehind starts a match only where a name starts, which keeps a long hostile line linear enough.
const ASSIGNMENTS = [
  /(?<![A-Za-z0-9_])([A-Z][A-Z0-9_]{2,}=)(?![=>\s])("[^"]*"|'[^']*'|\S+)/g,
  /(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]{0,80}(?:password|passwd|pwd|secret|token|api[_-]?key|credential)[A-Za-z0-9_.-]{0,80}\s{0,4}=\s{0,4})(?![=>])("[^"]*"|'[^']*'|\S+)/gi,
  /([A-Za-z][A-Za-z0-9+.-]{0,30}:\/\/)([^\s/?#@]+)(?=@)/g,
];

/** `text` with every secret removed, and whether anything was. */
export function redact(text) {
  if (SHAPES.some((re) => re.test(text))) return { text: REDACTED, redacted: true };
  let out = text;
  for (const re of ASSIGNMENTS) out = out.replace(re, `$1${REDACTED}`);
  return { text: out, redacted: out !== text };
}
