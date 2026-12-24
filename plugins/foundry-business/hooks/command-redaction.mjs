/**
 * What the action ledger may keep of a command line, a URL or a path. The ledger is a file people
 * commit, so a credential must not reach it.
 *
 *  - `maskText` replaces the value in the shapes it knows with `[redacted]`.
 *  - `recordable` does that for a command and then asks whether a credential could still be there in
 *    a shape it does not know: built by a substitution, escaped, sent through a pipe, or given to a
 *    command that stores secrets. If so, only names from a fixed list of programs are kept: nothing
 *    of the command's own text.
 *
 * The rule for a doubt is to lose text, never to keep it. Pure functions, no I/O. The caller bounds
 * the length of the command.
 */
const MASK = '[redacted]';
export const NOT_RECORDED = '[arguments not recorded: they may hold a credential]';

// A word that names a credential. `auth` but not `author`; `pass` only as a whole word part.
const WORD = '(?:api[_-]?key|access[_-]?key|private[_-]?key|[_-](?:key|pat|pw)(?![A-Za-z])|otp(?![A-Za-z])|cookie|secret|token|passw(?:or)?d|passphrase|passcode|passwd|pwd|pass(?![A-Za-z])|credentials?|authorization|auth(?!or)|bearer)';
const NAME = `[\\w.-]{0,64}?${WORD}[\\w.-]{0,64}`;
// One shell word: quoted parts and plain parts joined. It must end where a word ends, so a value
// that goes on in a way this cannot read (`$(…)`, `(…)`, an open quote) does not match at all.
const VALUE = '(?:"(?:[^"\\\\]|\\\\.)*"|\'[^\']*\'|[^\\s"\'`;&|()<>,}\\\\])+(?=[\\s"\';&|,)}\\]]|$)';
const all = (source) => new RegExp(source, 'gi');

const HEADER = all('\\b((?:proxy-)?authorization|(?:set-)?cookie|x-[a-z-]*(?:key|token|auth|secret)[a-z-]*)(\\s*:\\s*)[^"\'\\n]+');
const SCHEME = all('\\b(bearer|basic)\\s+[\\w.~+/=-]{8,}');
const URL_USER = /(:\/\/)[^\s/@"']*@/g;
const URL_PARAMETER = all('([?&](?:key|sig|signature|code|[\\w-]*(?:token|secret|password|api_?key)[\\w-]*)=)[^\\s"\'&#]+');
const ASSIGNED = all(`(${NAME}["']?\\s*[=:]\\s*)${VALUE}`);
const OPTION = all(`((?:^|\\s)--?${NAME}(?:=|\\s+)(?!-))${VALUE}`);
const USER = all(`((?:^|\\s)(?:-[a-z]*u|--(?:proxy-)?user)(?:=|\\s*)(?!-))(${VALUE})`);
const GH_SECRET = all(`(\\bgh\\s+secret\\s+set\\b[^\\n;|&]*?\\s(?:--body(?:=|\\s+)|-b\\s*))${VALUE}`);
// Programs whose short option carries a password. The letter's case matters: `mysql -P` is a port.
const PASSWORD_OPTIONS = [['mysql\\w*|mariadb[\\w-]*|mongo\\w*|sshpass', 'p'], ['(?:docker|podman)\\s+login', 'p'], ['redis-cli', 'a'], ['curl', 'b'], ['sqlcmd', 'P'], ['ldap\\w+', 'w'], ['https?|xh', 'a']]
  .map(([program, letter]) => new RegExp(`((?:^|[\\s/"'])(?:${program})\\b[^\\n;|&]*?\\s["']?-${letter}\\s*(?!-))${VALUE}`, 'g'));
const KNOWN_FORMAT = /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|[sr]k[-_][\w-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|npm_[A-Za-z0-9]{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})/g;

const withoutUser = (_all, option, value) => {
  const at = value.indexOf(':');
  return at === -1 ? `${option}${value}` : `${option}${value.slice(0, at).replace(/^["']/, '')}:${MASK}`;
};

/** `text` with the value of every credential in a known shape replaced. */
export function maskText(text) {
  const masked = String(text)
    .replace(URL_USER, `$1${MASK}@`)
    .replace(HEADER, `$1$2${MASK}`)
    .replace(SCHEME, `$1 ${MASK}`)
    .replace(URL_PARAMETER, `$1${MASK}`)
    .replace(USER, withoutUser)
    .replace(ASSIGNED, `$1${MASK}`)
    .replace(OPTION, `$1${MASK}`)
    .replace(GH_SECRET, `$1${MASK}`)
    .replace(KNOWN_FORMAT, MASK);
  return PASSWORD_OPTIONS.reduce((t, re) => t.replace(re, `$1${MASK}`), masked);
}

const MENTIONS = all(WORD.replace('pwd|', ''));
// Ways to hand over a value that masking cannot follow.
const INDIRECT = /\$\(|`|\$'|<<|\\["']|\||\b(?:echo|printf|ConvertTo-SecureString)\b/i;
// Commands whose plain arguments are secrets, whatever their names. `gh secret set` is masked above.
const STORES = /\b(?:secrets?|config(?:ure)?|env|variables?)[\s:]+(?:set|create|put|add|import|update)\b|\bcreate\s+secret\b|\bput-(?:parameter|secret-value)\b|\bvault\s/i;
const GH_SET = /\bgh\s+secret\s+set\b/gi;
const LEFT = new RegExp(`${WORD}[\\w.-]*(?:\\[\\w*\\])?["'\\\\]*\\s*[=:](?!\\s*\\[redacted\\])|(?:^|\\s)--?[\\w.-]{0,64}?${WORD}[\\w.-]*(?!["']?\\s*[=:]?\\s*\\[redacted\\])(?![\\w.-])|${WORD}[\\w.-]*>\\S|PRIVATE KEY-----`, 'i');

const inDoubt = (command, masked) => LEFT.test(masked)
  || STORES.test(command.replace(GH_SET, 'gh'))
  || (command.search(MENTIONS) !== -1 && INDIRECT.test(command));

/** The words of the first line that are names in `programs`, each once, in order. */
function programNames(command, programs) {
  const found = command.split('\n')[0].split(/[\s;|&()`$"']+/).map((w) => w.split(/[\\/]/).pop().toLowerCase()).filter((w) => programs.has(w));
  return [...new Set(found)];
}

/** What to record of a shell command: it, masked, or the names of its programs when in doubt. */
export function recordable(command, programs) {
  const masked = maskText(command);
  if (!inDoubt(command, masked)) return masked;
  const names = programNames(command, programs).join(', ');
  return `${names}${names ? ' ' : ''}${NOT_RECORDED}`;
}
