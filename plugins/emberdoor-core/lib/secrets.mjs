/**
 * Credential shapes shared by the write gate (hooks/guard-write.mjs) and the correction capture
 * (lib/corrections.mjs), so a pattern added for one protects the other. Node standard library
 * only; no I/O.
 */

/**
 * A shape is found wherever it is. The exceptions carry `inWord`, because their first characters also end ordinary words
 * (`task-`, `network_`, `keyJoin`): inside a word only the narrower shape `inWord` counts, or nothing when it is null.
 * A letter that ends a written escape (ESCAPE_END) is not part of a word.
 */
const ESCAPE_END = [
  String.raw`\\[A-Za-z]`, String.raw`\\x[0-9A-Fa-f]{1,2}`, String.raw`\\u[0-9A-Fa-f]{4}`, String.raw`\\U[0-9A-Fa-f]{8}`,
  '%[0-9A-Fa-f]{2}', '=0[ADad]', String.raw`\^[A-Z]`, String.raw`\[[0-9;]{1,16}m`, String.raw`[\x1b[3b]\[m`, '`[befnrtv]',
].join('|');
const NOT_IN_WORD = `(?:(?<![A-Za-z])|(?<=${ESCAPE_END}))`;
const wherever = ({ shape, inWord }) => (inWord === undefined ? shape
  : new RegExp(`${NOT_IN_WORD}(?:${shape.source})${inWord ? `|${inWord.source}` : ''}`, shape.flags));

/**
 * A raw AWS secret has no prefix, so it is only recognisable beside its key name. Between the two stand the signs of the
 * language that writes the pair, which may itself be quoted in another: `NAME=v`, `"NAME": "v"`, `["NAME", "v"]`,
 * `NAME: ["v"]`, `NAME: { current: "v" }`, `{ name: "NAME", value: "v" }`. A `/` in the value may have a backslash.
 * No two repeats beside each other are both unbounded, so that the cost stays linear.
 *
 * The first alternative is the plain pair, with any long value. In the other forms a commit, a path or a long name can
 * stand there too, so the value must be what a key is: REAL_KEY. The case of a letter counts, so there is no `i` flag.
 */
const QUOTE = String.raw`(?:\\{0,16}["'\x60])?`;
const SPACE = String.raw`(?:\s|\\{1,16}[nrt])`;
const anyCase = (word) => word.replace(/[a-z]/g, (c) => `[${c.toUpperCase()}${c}]`);
const SLASH = String.raw`\\{1,16}\/`;
const REAL_KEY = `(?=(?:[a-z0-9/+]|${SLASH}){0,39}[A-Z])(?=(?:[A-Z0-9/+]|${SLASH}){0,39}[a-z])(?=(?:[A-Za-z/]|${SLASH}){0,39}[0-9+])`
  + `(?:[A-Za-z0-9/+]|${SLASH}){40}(?![A-Za-z0-9/+=]|${SLASH})`;
const AWS_PAIR = new RegExp([
  String.raw`\b${anyCase('aws_secret_access_key')}\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}|`,
  `${anyCase('secret')}[_-]?(?:${anyCase('access')}[_-]?)?${anyCase('key')}${QUOTE}\\]?${SPACE}*`,
  String.raw`(?:(?:=>|:=|[:=>,])(?:${SPACE}|[{[(=-])*(?:${QUOTE}[A-Za-z_]{1,20}${QUOTE}${SPACE}{0,8}[:=]${SPACE}{0,8})?|,?${QUOTE}${anyCase('value')}${QUOTE}${SPACE}{0,8}[:=]${SPACE}{0,8}|(?<=[ \t]))`,
  String.raw`(?:\\{0,16}["'\x60]|\\{1,16}(?:x[0-9A-Fa-f]{2}|u[0-9A-Fa-f]{4}|[A-Za-z0-9])|\s){0,8}${REAL_KEY}`,
].join(''));

const SHAPES = [
  { id: 'aws-access-key', shape: /AKIA[0-9A-Z]{16}(?![0-9A-Z])/, label: 'AWS access key id' },
  { id: 'aws-secret-key', shape: AWS_PAIR, label: 'AWS secret access key' },
  // `github_pat_…` is the fine-grained personal access token, which `gh[pousr]_` never matched. Inside a longer name
  // it needs a digit or a capital: a test can be called `test_github_pat_is_refused_…`.
  { id: 'github-token', shape: /gh[pousr]_[A-Za-z0-9]{36,}|github_pat_(?:(?<=\bgithub_pat_)|(?=[a-z_]{0,39}[0-9A-Z]))[A-Za-z0-9_]{40,}/, label: 'GitHub token' },
  { id: 'anthropic-key', shape: /sk-ant-[A-Za-z0-9_-]{20,}\b/, inWord: null, label: 'Anthropic API key' },
  // The `{32,}` alphanumeric run is the legacy format. Every OpenAI key issued since 2024 is
  // `sk-proj-…`, whose second hyphen the alphanumeric class can never cross — so the gate that
  // names OpenAI missed OpenAI. The prefixes stay explicit: `sk-[A-Za-z0-9_-]{32,}` would also
  // match any long kebab-case identifier beginning with `sk-`, and this gate has no override.
  { id: 'openai-key', shape: /sk-(?:(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}\b|[A-Za-z0-9]{32,})/, inWord: null, label: 'OpenAI-style API key' },
  { id: 'stripe-key', shape: /(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/, inWord: null, label: 'Stripe secret key' },
  { id: 'slack-token', shape: /xox[baprs]-[A-Za-z0-9-]{9,}[A-Za-z0-9]/, label: 'Slack token' },
  { id: 'private-key', shape: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/, label: 'private key block' },
  // Inside a word the second part must begin as the first does: both are JSON objects, and `keyJoinColumns.a.b` has none.
  { id: 'jwt', shape: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, inWord: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{7,}\.[A-Za-z0-9_-]{10,}\b/, label: 'JWT' },
  { id: 'connection-string', shape: /(postgres(ql)?|mysql|mongodb(\+srv)?):(?:\\{0,16}\/){2}[^\s:@/]+:[^\s:@/]+@/, label: 'database URL with inline password' },
];

/** `re` finds a value in a text; `shape` is the part of it that people read (the reference pages show it). */
export const SECRETS = Object.freeze(SHAPES.map((s) => Object.freeze({ id: s.id, re: wherever(s), shape: s.shape, label: s.label })));

// Values published by vendors specifically for documentation. Blocking these would stop
// anyone documenting the secret gate itself — including this project's own quickstart.
export const DOCUMENTED_EXAMPLES = Object.freeze([
  'AKIAIOSFODNN7EXAMPLE',                      // AWS documentation example access key id
  'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',  // AWS documentation example secret key
  'AKIAI44QH8DHBEXAMPLE',                      // AWS documentation example access key id
]);

/**
 * What may stand for the whole password of a database address (#314). A closed list, short on purpose: each entry is a
 * form that nobody has as a password, and a password that only contains one is refused as before. A bare `$NAME` must
 * be in capitals and say what it holds, since `$ecret` is a password that people do choose.
 */
const PLACEHOLDER = /^(?:REDACTED|\[REDACTED\]|<[A-Za-z]+(?:[-_][A-Za-z]+)*>|\$\{[A-Za-z_][A-Za-z0-9_]*\}|\$(?=[A-Z_]*(?:PASS|PWD|SECRET|TOKEN|KEY|CRED))[A-Z_]+)$/;
/** The rest of an address, up to where its password can no longer go on: an `@` before that is a part of the password. */
const HOST_ENDS = /^[^\s/?#\\@]{0,500}(?:[\s/?#\\]|$)/;
const MAX_REST = 1_000;
/** Is the password of the address `match` a placeholder, and nothing else? `rest` is the text that follows it. */
export const isPlaceholderUrl = (match, rest) => PLACEHOLDER.test(/:([^:@]*)@$/.exec(match)?.[1] ?? '') && HOST_ENDS.test(rest.slice(0, MAX_REST));

const isTokenChar = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 45 || c === 95;
const isWordChar = (c) => isTokenChar(c) && c !== 45;
const runEnd = (text, i) => { let k = i; while (k < text.length && isTokenChar(text.charCodeAt(k))) k += 1; return k; };
/** The longest escape of ESCAPE_END is shorter than this. */
const ESCAPE_MAX = 24;
const ENDS_ESCAPE = new RegExp(`(?:${ESCAPE_END})$`);
const inWordAt = (text, p) => p > 0 && /[A-Za-z]/.test(text[p - 1]) && !ENDS_ESCAPE.test(text.slice(Math.max(0, p - ESCAPE_MAX), p));

/**
 * `[start, end)` of every JWT-shaped token (`eyJ` and three dot-separated runs of 10 or more), by
 * hand: the `jwt` pattern above is quadratic on a long run of `eyJ…-` (M100 re-review N3). Every
 * `eyJ` in one run shares its end, so a failed run is skipped whole, and a run is measured once. With
 * `wordBounded` the token starts and ends where the pattern says, NOT_IN_WORD and `inWord` included.
 */
export function jwtSpans(text, { wordBounded = false } = {}) {
  const spans = [];
  let from = 0;
  let e1 = 0;
  let e2 = 0;
  for (let p = text.indexOf('eyJ'); p !== -1; p = text.indexOf('eyJ', from)) {
    if (p + 3 > e1) {
      e1 = runEnd(text, p + 3);
      e2 = text[e1] === '.' ? runEnd(text, e1 + 1) : e1;
    }
    from = e1;
    if (e1 - p < 13 || text[e1] !== '.') continue;
    if (e2 - e1 - 1 < 10 || text[e2] !== '.') continue;
    // A later `eyJ` of the same run can still stand outside a word.
    if (wordBounded && !text.startsWith('eyJ', e1 + 1) && inWordAt(text, p)) { from = p + 3; continue; }
    let e3 = runEnd(text, e2 + 1);
    // `\b` after the last run: back to a letter, digit or underscore, or to a `-` with one after it.
    if (wordBounded) while (e3 > e2 && !(isWordChar(text.charCodeAt(e3 - 1)) || isWordChar(text.charCodeAt(e3)))) e3 -= 1;
    if (e3 - e2 - 1 < 10) continue;
    spans.push([p, e3]);
    from = e3;
  }
  return spans;
}

/** Every match of one detector of SECRETS, as strings; linear for `jwt` too. */
export function secretMatches(detector, content) {
  const text = String(content);
  if (detector.id === 'jwt') return jwtSpans(text, { wordBounded: true }).map(([a, b]) => text.slice(a, b));
  return [...text.matchAll(new RegExp(detector.re.source, `${detector.re.flags.replace('g', '')}g`))].map((m) => m[0]);
}

const isDocumented = (value) => DOCUMENTED_EXAMPLES.some((example) => value.includes(example));
/** Does `content` hold a match of this detector that is neither a vendor's example nor a placeholder? */
export function holdsSecret(detector, content) {
  const text = String(content);
  if (detector.id !== 'connection-string') return secretMatches(detector, text).some((m) => !isDocumented(m));
  return [...text.matchAll(new RegExp(detector.re.source, 'g'))].some((m) => !isDocumented(m[0]) && !isPlaceholderUrl(m[0], text.slice(m.index + m[0].length, m.index + m[0].length + MAX_REST)));
}

export const REDACTED = '[REDACTED]';

// `scheme://userinfo@` for any scheme. The userinfo runs to the last `@` before the host's path,
// query or fragment, so a password containing a literal `@` is covered too, as are
// `redis://:password@host` and token-only forms such as `https://TOKEN@host`.
// The scheme is at most 32 characters, so each start scans a bounded prefix: the old unbounded
// `[A-Za-z0-9+.-]*` let every `.` in `a.a.a…` start a scan to the end of the run (quadratic; M100
// review F2). No leading boundary: a scheme glued to a longer run is still found.
const URL_USERINFO = /([A-Za-z][A-Za-z0-9+.-]{0,31}:\/\/)[^\s/?#]*@(?=[^\s@/?#]*(?:[/?#\s]|$))/g;

/**
 * Replace the userinfo of every URL in `text` with REDACTED, keeping the scheme and host so the
 * sentence still reads (`postgres://[REDACTED]@db:5432/app`). Pure.
 */
export function redactUrlCredentials(text) {
  return String(text ?? '').replace(URL_USERINFO, `$1${REDACTED}@`);
}
