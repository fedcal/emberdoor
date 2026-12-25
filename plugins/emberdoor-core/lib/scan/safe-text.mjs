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

/** A value that could carry a command is hashed as it is, whatever it looks like. */
const INERT = /^[A-Za-z0-9_+=.~/:@-]*$/;
const URL_PASSWORD = /(:\/\/[^\s/:@"'$`(]{0,200}:)([A-Za-z0-9_+=.~-]{1,200})@/g;

/**
 * `text` without what a digest must not carry: a value a credential detector recognises, and a
 * literal password in a URL. Nothing else is blanked, so that any other change changes the
 * digest; a short secret written another way is therefore part of it.
 */
export function maskSecrets(text) {
  let out = String(text);
  const found = new Set();
  for (let i = 0; i < out.length; i += 1_500) {
    const piece = out.slice(i, i + 2_000);
    for (const s of GLOBAL_SECRETS) {
      if (s.id === 'connection-string') continue;
      for (const m of piece.matchAll(s.re)) if (INERT.test(m[0].replace(/[\s"'`\\>,{}[\]()]/g, ''))) found.add(m[0]);
    }
  }
  for (const value of found) out = out.split(value).join(REDACTED);
  return out.replace(URL_PASSWORD, '$1@');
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
