/**
 * Everything a finding says about scanned content passes through here: values that look like
 * secrets are removed, and characters that could steer a terminal or a reader are spelled out.
 * Pure; no I/O.
 */
import { SECRETS, redactUrlCredentials, REDACTED } from '../secrets.mjs';

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e007f}]/gu;

export const escapeText = (text) => String(text).replace(UNSAFE, (c) => `\\u{${c.codePointAt(0).toString(16).toUpperCase()}}`);

const GLOBAL_SECRETS = SECRETS.map((s) => ({ id: s.id, re: new RegExp(s.re.source, `${s.re.flags.replace('g', '')}g`) }));

/** Some shared patterns are quadratic on hostile text, and nothing longer than this is ever shown. */
const WINDOW = 4_000;

export function redact(text) {
  let out = String(text).slice(0, WINDOW);
  for (const s of GLOBAL_SECRETS) out = out.replace(s.re, `[REDACTED:${s.id}]`);
  return redactUrlCredentials(out)
    .replace(/(https?:\/\/[^\s?#"']{0,500})[?#][^\s"']*/g, `$1?${REDACTED}`)
    .replace(/\b([A-Za-z_][A-Za-z0-9_]{0,80})=("[^"]*"|'[^']*'|[^\s"']+)/g, `$1=${REDACTED}`)
    .replace(/(--?(?:token|password|passwd|secret|api-?key|auth|key)(?:\s+|=))\S+/gi, `$1${REDACTED}`)
    .replace(/\b(Bearer|Basic)\s+[^\s"']+/g, `$1 ${REDACTED}`);
}

/** A short, inert rendering of a name or path taken from scanned content. */
export const safe = (text, max = 160) => escapeText(redact(text)).slice(0, max);

/** A permission rule as tool and first word only: the rest of a rule can carry anything. */
export function ruleShape(rule) {
  const m = /^([A-Za-z_][\w-]{0,80})(?:\(([\s\S]*)\))?$/.exec(String(rule).trim());
  if (!m) return '(unrecognised rule)';
  const [, tool, arg] = m;
  if (arg === undefined) return tool;
  if (arg === '*' || arg === ':*' || arg === '**') return `${tool}(*)`;
  const [first, second] = arg.split(/[\s:]+/);
  const word = (w) => (w && /^[A-Za-z0-9_./~-]{1,20}$/.test(w) ? w : null);
  if (!word(first)) return `${tool}(…)`;
  const sub = /^(push|publish|release|apply|run)$/.test(second || '') ? ` ${second}` : '';
  return safe(`${tool}(${first}${sub} …)`);
}
