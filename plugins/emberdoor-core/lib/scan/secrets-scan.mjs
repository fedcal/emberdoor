/** Credential literals in a text, by detector (lib/secrets.mjs, shared with the write gate). */
import { SECRETS, DOCUMENTED_EXAMPLES, isPlaceholderUrl } from '../secrets.mjs';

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

const PLACEHOLDER = /^(<[^<>]{1,60}>|\{\{?[\w .-]{1,60}\}?\}|\[[\w .-]{1,60}\]|\$\{[^{}]{1,60}\}|\$\w{1,60}|%\w{0,30}%?|x{3,}|\*{3,}|\.{3})$/i;
/** Words documentation puts where a name or a password goes. */
const STOCK = /^(user(name)?|u|pass(word|wd)?\d{0,4}|pwd|secret|(my|your)[-_]?(db[-_]?)?(user(name)?|pass(word)?|secret))$/i;
const STOCK_HOST = /^(host(name)?|your[-_]?host)$|(^|[-.])x{3,}([-.]|$)/i;
/** Text of a search pattern, which names the shape of a credential and holds none. */
const EXPRESSION = /\[\^|\\[swd]|\(\?|\)[*+]/i;
const FILLER = /(.{1,6})\1{4,}|\.{3}|\*{4,}/i;
const WEAK = new Set(['x', 'xxx', 'password', 'postgres', 'pass', 'passwd', 'secret', 'test', 'changeme', 'change-me', 'root', 'admin', 'example', 'dev', 'local', 'mysql', 'mongo']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal']);

/** The name of a key that has no shape of its own, at the end of a line: its value can be on one of the next two. */
const PAIR_NAME_LAST = /secret[_-]?(?:access[_-]?)?key[^A-Za-z0-9]{0,20}$/i;

/** JSON may write `/` as `\/`. */
const plainSlashes = (s) => s.replace(/\\{1,16}\//g, '/');

/** A database URL that holds no password: a placeholder, a pattern, or stock words. */
function harmlessUrl(match, rest) {
  const [, user, password] = /:\/\/([^:]*):([^@]*)@$/.exec(match) ?? [];
  if (password === undefined) return false;
  if (PLACEHOLDER.test(password) || EXPRESSION.test(`${user}:${password}`)) return true;
  const host = /^(\[[^\]]{0,60}\]|[^:/?#\s"'`),;]{0,200})(:\d{1,5})?(?=[/?#\s"'`)]|$)/.exec(rest)?.[1];
  // A name with no dot is this machine's own network: a container of the same project.
  if (LOCAL_HOSTS.has(host) || /^[\w-]{1,63}$/.test(host ?? '')) return WEAK.has(password.toLowerCase()) || password === user || STOCK.test(password);
  return STOCK.test(password) && (STOCK.test(user) || PLACEHOLDER.test(user)) && STOCK_HOST.test(host ?? '');
}

/** A key has a body: the header alone is what a search pattern or a sentence writes. */
const hasKeyBody = (rest, following) => /[A-Za-z0-9+/]{40,}/.test(rest) || following.some((l) => /^[ \t"'`]{0,20}[A-Za-z0-9+/]{40,}/.test(l));

/** `numbered: false` for a string that is not a file, where a line number would mislead. */
export function scanSecrets(ctx, text, at, { numbered = true } = {}) {
  const detectors = SECRETS.map((s) => ({ ...s, re: new RegExp(s.re.source, `${s.re.flags.replace('g', '')}g`), seen: new Set() }));
  const lines = text.split('\n');
  for (const [line, offset, piece] of pieces(text)) {
    const paired = PAIR_NAME_LAST.test(piece) ? [piece, ...lines.slice(line, line + 2).map((l) => l.slice(0, OVERLAP))].join('\n') : piece;
    for (const s of detectors) {
      const searched = s.id === 'aws-secret-key' ? paired : piece;
      s.re.lastIndex = 0;
      for (let m = s.re.exec(searched); m && m.index < piece.length && s.seen.size < 200; m = s.re.exec(searched)) {
        const where = `${line}:${offset + m.index}`;
        if (s.seen.has(where) || DOCUMENTED_EXAMPLES.some((x) => m[0].includes(x))) continue;
        const rest = piece.slice(m.index + m[0].length);
        if (s.id === 'connection-string' && (isPlaceholderUrl(m[0], rest) || harmlessUrl(plainSlashes(m[0]), plainSlashes(rest)))) continue;
        if (s.id === 'private-key' && !hasKeyBody(rest, lines.slice(line, line + 10))) continue;
        // The backslashes of a text quoted in another, and the spaces of an indented one, are no filler.
        if (s.id !== 'private-key' && s.id !== 'connection-string' && FILLER.test(m[0].replace(/[\s\\]/g, ''))) continue;
        s.seen.add(where);
        // The key names the detector and the occurrence, never the value.
        // A private key is told apart by its body, which the header does not identify.
        ctx.add('secret-literal', at, { line: numbered ? line : null, key: `${s.id}#${s.seen.size}`, detail: s.label, secret: s.id === 'private-key' ? null : { detector: s.id, value: m[0] } });
      }
    }
  }
}

/** A value that says it stands for another one, or that is only a variable's name. */
const STAND_IN = /^(your|my)[-_]|^<[^<>]{1,60}>$|^x{3,}$|^\*{3,}$|change[-_]?me|replace[-_]?(me|with)|placeholder|redacted|[-_]here$|\.{3}$/i;
const VARIABLE_NAME = /^[A-Z][A-Z0-9]{0,40}(_[A-Z0-9]{1,40}){1,8}$/;

const SECRET_NAME = /(?:^|_)(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS?)$/i;

/** A variable whose name says it is a credential and whose value is written out. Names only. */
const SECRET_HEADER = /^(authorization|proxy-authorization|x-api-key|api-key)$/i;

/** A header that carries a credential written out, in no shape a detector knows. */
export function scanHeaders(ctx, headers, at, owner) {
  if (!headers || typeof headers !== 'object') return;
  for (const [name, value] of Object.entries(headers)) {
    if (!SECRET_HEADER.test(name) || typeof value !== 'string' || /\$\{?\w|<[\w .-]+>|\{\{/.test(value)) continue;
    if (value.replace(/^(Bearer|Basic|Token)\s+/i, '').length < 16) continue;
    const given = value.replace(/^(Bearer|Basic|Token)\s+/i, '');
    if (STAND_IN.test(given)) continue;
    ctx.add('secret-literal', at, { key: `header:${owner}:${name.toLowerCase()}`, detail: `header ${name.toLowerCase()} of ${owner} holds a literal value`, secret: { detector: 'header', value: given } });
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
    if (STAND_IN.test(value) || VARIABLE_NAME.test(value)) continue;
    ctx.add('secret-literal', at, { secret: { detector: 'env', value }, key: `env:${owner}:${name}`, detail: `variable ${/^\w{1,60}$/.test(name) ? name : '(name)'} of ${owner} holds a literal value` });
  }
}
