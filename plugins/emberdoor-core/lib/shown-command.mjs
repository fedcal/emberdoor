/**
 * A command and a sentence as a receipt may keep them (ROADMAP M94, review findings L2, N4, N7).
 *
 * A receipt is a file that outlives the session, so it holds no secret from a command line: no
 * value set for the command, none of an option or a `NAME=value` whose name speaks of a secret, no
 * credential inside a URL, and nothing lib/secrets.mjs knows as a secret by its shape.
 *
 * Every test runs on a bounded piece of a word, so none is slow on text an agent chose.
 */
import { SECRETS, REDACTED, redactUrlCredentials } from './secrets.mjs';
import { RUN_PREFIX, assignment } from './shell-classify.mjs';
import { commandName } from './switchboard-write.mjs';

const MAX_COMMAND = 500;
const MAX_WORD = 500;
const MASK = '***';
const SECRET_NAME = /key|token|passw|pwd|secret|credential|auth|bearer|cookie|session|dsn|connection|private|signature/i;
/** Options that carry a header, an environment or a connection string: their value is not shown. */
const CARRIES_VALUE = /^(?:--?(?:header|headers|env|env-file|dsn|user|username|url|uri|database-url|connection-string|data)|-[eHpu])$/i;
/** `-p`, `-u`, `-e` mean something harmless to these tools: a project, an option, an expression. */
const SHORT_IS_HARMLESS = new Set(['mvn', 'mvnw', 'gradle', 'gradlew', 'cargo', 'make', 'npx', 'node', 'tsc', 'tox', 'go', 'python', 'python3', 'ruby', 'perl', 'eslint', 'mkdir', 'set', 'bash', 'sh', 'zsh', 'git']);
const HARMLESS_VALUE = /^(?:is|was|are|for|and|or|not|in|of|to|from|failed|missing|expired|required|check|file|field|test|tests|è|non|del|della|per)[.!?:]?$/i;
const NAMED_SECRET = /\b((?:[\w-]{0,40}[_-])?(?:api[_-]?key|token|password|passwd|pwd|secret|credentials?|authorization))(\s{0,3}[:=]\s{0,3}|\s{1,3})(?:(?:bearer|basic)\s{1,3})?([^\s,;]{1,400})/gi;

// eslint-disable-next-line no-control-regex
const oneLine = (text) => text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff]+/g, ' ');
const global = (re) => new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);

/** Text with every known secret shape and every URL credential taken out. Bounded by `max`. */
export function withoutSecrets(text, max = MAX_COMMAND) {
  let out = redactUrlCredentials(oneLine(String(text ?? '').slice(0, max * 2)));
  for (const { re } of SECRETS) out = out.replace(global(re), REDACTED);
  // `password: x`, `TOKEN=x`, `Authorization: Bearer x`, `password x` in a sentence.
  out = out.replace(NAMED_SECRET, (all, name, sep, value) => (HARMLESS_VALUE.test(value) ? all : `${name}${sep}${MASK}`));
  return out.slice(0, max);
}

/** The words of a command as a receipt shows them. */
export function shownCommand(ws) {
  const out = [];
  let tool = null;
  let size = 0;
  for (let i = 0; i < ws.length && size <= MAX_COMMAND; i += 1) {
    const word = String(ws[i]).slice(0, MAX_WORD);
    const set = assignment(word);
    if (tool === null && (set || RUN_PREFIX.has(commandName(word)))) {
      // `DB_PASSWORD=x env CI=1 npm test`: what is set for the command is not part of it.
      if (!set) { out.push(word); size += word.length + 1; }
      continue;
    }
    if (tool === null) tool = commandName(word);
    const eq = word.indexOf('=');
    const name = (eq < 0 ? word : word.slice(0, eq)).slice(0, 200);
    const option = word.startsWith('-');
    let shown = word;
    let hideNext = false;
    if (eq > 0 && (SECRET_NAME.test(name) || (option && CARRIES_VALUE.test(name)))) shown = `${name}=${MASK}`;
    else if (eq < 0 && option && (SECRET_NAME.test(name) || (CARRIES_VALUE.test(name) && !(name.length === 2 && SHORT_IS_HARMLESS.has(tool))))) hideNext = true;
    out.push(shown);
    size += shown.length + 1;
    // The next word is the value, unless it is an option itself or there is none.
    if (hideNext && ws[i + 1] !== undefined && !String(ws[i + 1]).startsWith('-')) { out.push(MASK); size += 4; i += 1; }
  }
  return withoutSecrets(out.join(' '), MAX_COMMAND);
}
