/**
 * Everything a finding says about scanned content passes through here: values that look like
 * secrets are removed, and characters that could steer a terminal or a reader are spelled out.
 * Pure; no I/O.
 */
import { SECRETS, redactUrlCredentials, REDACTED } from '../secrets.mjs';

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u2028-\u202f\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\p{Surrogate}\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/gu;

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

/** A short, inert rendering of a name or path taken from scanned content, cut on code points. */
export const safe = (text, max = 160) => {
  const out = escapeText(redact(text));
  return out.length <= max ? out : [...out.slice(0, max * 2)].slice(0, max).join('');
};

/* Linear shapes of a secret held in a secret's place, for content that is about to be hashed. */
const PLACED = [
  [/(:\/\/[^\s/:@"']{0,200}:)[^\s/@"']{1,200}@/g, '$1@'],
  [/(:\/\/)[^\s/:@"']{16,200}@/g, '$1@'],
  [/\b(Bearer|Basic)\s{1,5}[^\s"']{1,2000}/g, '$1'],
  [/(\s(?:-u|--user)(?:\s{1,5}|=)["']?[^\s:"']{1,100}:)[^\s"']{1,200}/g, '$1'],
  [/(--?(?:token|password|passwd|secret|api-?key|auth|key)(?:\s{1,5}|=))[^\s"']{1,500}/gi, '$1'],
  [/((?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS?)["']?\s{0,3}[=:]\s{0,3})("[^"\n]{0,500}"|'[^'\n]{0,500}'|[^\s"',;}]{1,500})/gi, '$1'],
];

/**
 * `text` without the values a digest must not carry: a hash over a short secret and otherwise
 * guessable text can be searched back to the secret.
 */
export function maskSecrets(text) {
  let out = String(text);
  const found = new Set();
  for (let i = 0; i < out.length && found.size < 200; i += 1_500) {
    const piece = out.slice(i, i + 2_000);
    for (const s of GLOBAL_SECRETS) for (const m of piece.matchAll(s.re)) found.add(m[0]);
  }
  for (const value of found) out = out.split(value).join(REDACTED);
  for (const [re, to] of PLACED) out = out.replace(re, to);
  return out;
}

/** A permission rule as tool and first word only: the rest of a rule can carry anything. */
export function ruleShape(rule) {
  const m = /^([A-Za-z_][\w-]{0,80})(?:\(([\s\S]*)\))?$/.exec(String(rule).trim());
  if (!m) return '(unrecognised rule)';
  const [, tool, arg] = m;
  if (arg === undefined) return tool;
  if (arg === '*' || arg === ':*' || arg === '**' || arg === '*:*') return `${tool}(*)`;
  const [first, second] = arg.split(/[\s:]+/);
  const word = (w) => (w && /^[A-Za-z0-9_./~-]{1,20}$/.test(w) ? w : null);
  if (!word(first)) return `${tool}(…)`;
  const sub = /^(push|publish|release|apply|run)$/.test(second || '') ? ` ${second}` : '';
  return safe(`${tool}(${first}${sub} …)`);
}
