/**
 * Whether a file may be hashed, measured and put on the list a model is told to read. The question
 * is not "was a value found?" but "is it known to be safe?": a kind of file the rules know as code or
 * documents, nothing in its name or folder that recalls an environment, credentials or settings, and
 * nothing in its text that reads as a value given to one. Anything else is listed by path only.
 * A word that sounds like a credential is enough, so files that hold none are left out too. Pure.
 */
import { scanSecrets } from '../scan/secrets-scan.mjs';
import { isCompose, languageOf } from './classes.mjs';

/** Why a file is listed by path only. The keys are stored; the words are printed. */
export const NOT_READ = Object.freeze({
  environment: 'it is an environment file',
  name: 'its name or folder recalls an environment, credentials or settings',
  kind: 'it is not a kind of code or document known to hold no settings',
  linked: 'the same file has another name on the disk',
  binary: 'it is not text',
  partly: 'a line of it was not understood',
  value: 'it gives a value to a variable',
  credential: 'it gives a value to a name that reads as a credential, or holds something with the shape of one',
});

const WORDS = /secret|credential|passw|passphrase|passcode|api[-_ ]?key|environ|dotenv|setting|config|htpasswd|pgpass|vault|keystore|keychain|private/;
const SHORT = new Set(['conf', 'cfg', 'cnf', 'ini', 'cred', 'creds', 'pass', 'pwd', 'pw', 'key', 'keys', 'token', 'tokens', 'cert', 'certs', 'pem', 'vars', 'variables', 'properties', 'prefs', 'preferences', 'prod', 'preprod', 'production', 'staging']);
const ENVIRONMENT_WORD = /^env(?!elop|oy|y|ious|iabl|ision|isag|enom)|env$/;

const wordsOf = (rel) => {
  const plain = rel.normalize('NFKC');
  const split = plain.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');
  return `${plain} ${split}`.toLowerCase().split(/[^\p{L}]+/u);
};
/** A name that recalls an environment, whatever the class of the file. */
export const recallsEnvironment = (rel) => wordsOf(rel).some((w) => ENVIRONMENT_WORD.test(w));
const recallsValues = (rel) => WORDS.test(rel.normalize('NFKC').toLowerCase()) || wordsOf(rel).some((w) => SHORT.has(w) || ENVIRONMENT_WORD.test(w));

/** A name that reads as a credential, in any case; and the short ones, where only the case tells `dbPass` from `compass`. */
const CREDENTIAL = /passw(?:or)?[dt]|passphrase|passcode|contrase[nñ]a|parola[-_ ]?chiave|secret|credential|token|bearer|authorization|(?:api|access|private|encryption|encrypt|signing|sign|master|licen[cs]e|auth|ssh|account|shared|app|session|service|client|storage)[-_ ]?key|connection[-_ ]?string/gi;
const SHORT_CREDENTIAL = /(?<![A-Za-z])pass(?![a-z])|(?<=[a-z0-9])Pass(?![a-z])|PASS(?![A-Z])|(?<![A-Za-z])pwd(?![a-z])|Pwd(?![a-z])|PWD|[A-Z0-9]_KEY(?![A-Z])|(?<![A-Za-z])dsn(?![a-z])|DSN|(?<![A-Za-z])pw(?![a-z])|(?<=[a-z0-9])Pw(?![a-z])|PW(?![A-Z])/g;
/** The rest of the name, then what may close it: quotes, brackets, a type mark. */
const REST = /[\w.$-]*/y;
const CLOSED = /["'`\])}*?!\\]*/y;
const SPACE = /\s*/y;
/** What makes a name followed by it an assignment, a comparison with a text, or a call that is given one. */
const GIVEN = /(?::=|=>|->|=(?!=)|:(?!:)|[=!]==?\s*["'`]|,\s*[bruf]{0,2}["'`]|\(\s*[bruf]{0,2}["'`]|(?:\|\||\?\?|\?:|or\b)\s*["'`\d]|(?:value|default)\b["']?\s*[:=]|[\w.<>[\]*]{1,60}\s{1,4}=(?!=)|\|(?!\|)\s*[^\s|:-])/y;
const TAGGED = />\s*[^<>\s][^<>]{0,200}<\//y;
const URL_WITH_PASSWORD = /:\/\/[^\s/:@"'<>]{0,200}:[^\s/@"'<>]{1,200}@/;
const SHELL_EXPORT = /^[ \t]*(?:export|setenv|typeset[ \t]+-x|declare[ \t]+-x)[ \t][^\n=]{0,200}[= \t][^\s]/m;
/** `NAME=x command`, in a shell file and in the commands of a manifest, a Dockerfile or a makefile. */
const SHELL_PAIR = /^[ \t]*[A-Za-z_]\w{0,100}=[^\s;&|]{1,500}[ \t]+[\w./"'$]/m;
const COMMAND_PAIR = /(?:^|[\s"'`;&|(])[A-Z_][A-Z0-9_]{0,100}=[^\s=]/m;
/** `${NAME:-x}`: a default written beside the read. */
const SHELL_DEFAULT = /\$\{[A-Za-z_]\w{0,100}:?[-=+][^}\s]/;
/** `curl -u name:x`, `mysql -px`. */
const COMMAND_LOGIN = /(?:^|\s)(?:-u|--user)[ =]?["']?[^\s:"'$]{1,100}:[^\s"'$]|\b(?:mysql|mariadb)\w{0,20}(?:[ \t][^\n]{0,200})?[ \t]-p[^\s]/m;
const PAIR_LINE = /^[ \t]*(?:export[ \t]+)?[A-Za-z_][A-Za-z0-9_.-]{0,100}[ \t]*=[ \t]*\S/m;

const endOf = (re, text, index) => { re.lastIndex = index; re.exec(text); return Math.max(index, re.lastIndex); };
const follows = (re, text, index) => { re.lastIndex = index; return re.test(text); };

/** Each name is read once: the search goes on after its end. */
function givesCredential(text, isCode) {
  for (const names of [CREDENTIAL, SHORT_CREDENTIAL]) {
    names.lastIndex = 0;
    for (let m = names.exec(text); m; m = names.exec(text)) {
      const name = endOf(REST, text, m.index + m[0].length);
      const closed = endOf(CLOSED, text, name);
      const next = endOf(SPACE, text, closed);
      if (follows(GIVEN, text, next) || follows(TAGGED, text, closed)) return true;
      if (isCode && next > closed && /["'`]/.test(text[next] ?? '')) return true; // `password 'zebra'`
      // `--password zebra`
      if (closed === name && next > name && next < text.length && /(?:^|[^\w-])--[\w-]*$/.test(text.slice(Math.max(0, m.index - 60), m.index)) && /[^\s\\|&;<>)\]`'"]/.test(text[next]) && text[next] !== '-') return true;
      names.lastIndex = Math.max(names.lastIndex, name);
    }
  }
  return false;
}

function hasCredentialShape(text) {
  if (URL_WITH_PASSWORD.test(text)) return true;
  let found = false;
  scanSecrets({ add: () => { found = true; } }, text, {});
  return found;
}

/** The key of NOT_READ that applies, or null when the file is known to be safe. */
export function whyNotRead({ path: rel, cls, text, binary, env, partly, linked }, rules) {
  const language = languageOf(rel, rules);
  if (cls === 'environment') return 'environment';
  if (recallsValues(rel)) return 'name';
  if (!rules.safeClasses.includes(cls) || isCompose(rel) || (cls === 'test' && !language)) return 'kind';
  if (linked) return 'linked';
  if (binary) return 'binary';
  if (partly) return 'partly';
  if (env.literalDefault || env.declared.some((d) => d.value === 'present')) return 'value';
  if (language === 'shell' && SHELL_PAIR.test(text)) return 'value';
  if (cls === 'build' && COMMAND_PAIR.test(text)) return 'value';
  if ((language === 'shell' || cls === 'build') && (SHELL_EXPORT.test(text) || SHELL_DEFAULT.test(text))) return 'value';
  if ((/\.txt$/i.test(rel) && cls !== 'build' && PAIR_LINE.test(text)) || (env.noReader && /env/i.test(text))) return 'value';
  return givesCredential(text, language !== null || cls === 'build') || COMMAND_LOGIN.test(text) || hasCredentialShape(text) ? 'credential' : null;
}
