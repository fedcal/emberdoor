/** Credential literals in a text, by detector (lib/secrets.mjs, shared with the write gate). */
import { SECRETS, DOCUMENTED_EXAMPLES } from '../secrets.mjs';

const PIECE = 2_000;
const OVERLAP = 500;

/** Lines cut into overlapping pieces: some detectors are quadratic on a long hostile line. */
function* pieces(text) {
  let number = 0;
  for (const line of text.split('\n')) {
    number += 1;
    for (let i = 0; i === 0 || i < line.length - OVERLAP; i += PIECE - OVERLAP) yield [number, i, line.slice(i, i + PIECE)];
  }
}

const PLACEHOLDER = /^(<[\w .-]{1,60}>|\{\{[\w .-]{1,60}\}\}|\$\{\w{1,60}\}|\$\w{1,60})$/;
const WEAK = new Set(['x', 'xxx', 'password', 'postgres', 'pass', 'passwd', 'secret', 'test', 'changeme', 'change-me', 'root', 'admin', 'example', 'dev', 'local', 'mysql', 'mongo']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal']);

/** A database URL whose password is a placeholder, or a stock word for a database on this machine. */
function harmlessUrl(match, rest) {
  const [, user, password] = /:\/\/([^:]*):([^@]*)@$/.exec(match) ?? [];
  if (password === undefined) return false;
  if (PLACEHOLDER.test(password)) return true;
  const host = /^(\[[^\]]{0,60}\]|[^:/?#\s"'`),;]{0,200})(:\d{1,5})?(?=[/?#\s"'`)]|$)/.exec(rest)?.[1];
  return LOCAL_HOSTS.has(host) && (WEAK.has(password.toLowerCase()) || password === user);
}

/** `numbered: false` for a string that is not a file, where a line number would mislead. */
export function scanSecrets(ctx, text, at, { numbered = true } = {}) {
  const detectors = SECRETS.map((s) => ({ ...s, re: new RegExp(s.re.source, `${s.re.flags.replace('g', '')}g`), seen: new Set() }));
  for (const [line, offset, piece] of pieces(text)) {
    for (const s of detectors) {
      s.re.lastIndex = 0;
      for (let m = s.re.exec(piece); m && s.seen.size < 200; m = s.re.exec(piece)) {
        const where = `${line}:${offset + m.index}`;
        if (s.seen.has(where) || DOCUMENTED_EXAMPLES.some((x) => m[0].includes(x))) continue;
        if (s.id === 'connection-string' && harmlessUrl(m[0], piece.slice(m.index + m[0].length))) continue;
        s.seen.add(where);
        // The key names the detector and the occurrence, never the value.
        ctx.add('secret-literal', at, { line: numbered ? line : null, key: `${s.id}#${s.seen.size}`, detail: s.label });
      }
    }
  }
}

const SECRET_NAME = /(?:^|_)(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS?)$/i;

/** A variable whose name says it is a credential and whose value is written out. Names only. */
const SECRET_HEADER = /^(authorization|proxy-authorization|x-api-key|api-key)$/i;

/** A header that carries a credential written out, in no shape a detector knows. */
export function scanHeaders(ctx, headers, at, owner) {
  if (!headers || typeof headers !== 'object') return;
  for (const [name, value] of Object.entries(headers)) {
    if (!SECRET_HEADER.test(name) || typeof value !== 'string' || /\$\{?\w|<[\w .-]+>|\{\{/.test(value)) continue;
    if (value.replace(/^(Bearer|Basic|Token)\s+/i, '').length < 16) continue;
    ctx.add('secret-literal', at, { key: `header:${owner}:${name.toLowerCase()}`, detail: `header ${name.toLowerCase()} of ${owner} holds a literal value` });
  }
}

/** Values that the raw text hides behind JSON escapes. */
export function scanParsed(ctx, value, raw, at) {
  if (!raw.includes('\\u')) return;
  const strings = [];
  const walk = (v, depth) => {
    if (typeof v === 'string') strings.push(v);
    else if (v && typeof v === 'object') {
      if (depth >= 12) ctx.cnm(at, 'values nested too deeply to search');
      else Object.values(v).forEach((x) => walk(x, depth + 1));
    }
  };
  walk(value, 0);
  scanSecrets(ctx, strings.join('\n'), at, { numbered: false });
}

export function scanEnvValues(ctx, env, at, owner) {
  if (!env || typeof env !== 'object') return;
  for (const [name, value] of Object.entries(env)) {
    if (!SECRET_NAME.test(name) || typeof value !== 'string') continue;
    if (value.length < 8 || value.includes('${') || value.startsWith('$') || /^(true|false|\d+)$/.test(value)) continue;
    ctx.add('secret-literal', at, { key: `env:${owner}:${name}`, detail: `variable ${/^\w{1,60}$/.test(name) ? name : '(name)'} of ${owner} holds a literal value` });
  }
}
