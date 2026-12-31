/**
 * Files that usually hold credentials, and the calls that would put their text in the session (REQ-ECCX-018, gate
 * `secret-path-read`). What a tool prints is sent to the model, so reading such a file sends it too.
 *
 * Judged by name, never by content: nothing here opens a file. A path is judged as it is written and as the disk
 * resolves it, so a link does not hide the file it points at. A program the command starts can read any file, and that
 * is not seen (docs: start/limits). Node standard library only.
 */
import os from 'node:os';
import path from 'node:path';
import { stepDisk, step } from './judge-budget.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { commandName, toPosix } from './shell-tokens.mjs';
import { FOLD_CASE, globMatch } from './write-rules.mjs';

export const SECRET_READ = 'secret-path-read';

/** The built-in list. `secretPaths` adds to it; nothing takes from it. */
export const SECRET_PATHS = Object.freeze([
  '~/.ssh/**', '~/.aws/**', '~/.config/gcloud/**', '~/.azure/**', '~/.gnupg/**', '~/.kube/config', '~/.docker/config.json', '~/.config/gh/hosts.yml',
  '**/.netrc', '**/.npmrc', '**/.pypirc', '**/.git-credentials', '**/.env', '**/.env.*', '**/*.pem', '**/id_rsa*', '**/id_dsa*', '**/id_ecdsa*', '**/id_ed25519*',
]);
/** Names in those places that hold no secret: public halves, lists of hosts, examples to copy. */
const HARMLESS = /(?:\.pub|\.(?:example|sample|template|dist)|[\\/]known_hosts(?:\.old)?|[\\/]authorized_keys)$/i;

export const SECRET_READ_WHY = (shown) => `It reads ${shown}, a file that usually holds credentials, and what a tool prints goes to the model. `
  + 'Ask the person for the name of the variable or key you need, not its value; to check that a file is there, use `ls` or `test -f`; to use it, let the program read it itself.';

const home = () => toPosix(os.homedir());
const atHome = (glob) => (/^~(?=\/|$)/.test(glob) ? home() + glob.slice(1) : glob);

/** A name can be a folder: then what it holds is meant too. */
const withContent = (globs) => globs.flatMap((g) => (/\*\*\/?$/.test(g) ? [g] : [g.replace(/(?<=.)\/+$/, ''), `${g.replace(/\/+$/, '')}/**`]));
/** The globs of `secretPaths`: one that starts with neither `/`, `~` nor `**` is a path of the project, in each folder of `dirs` that governs it. */
export const fromProject = (globs, dirs) => {
  const places = [...new Set((dirs ?? []).flatMap((d) => [d, realPlace(d) ?? d]).map((d) => toPosix(d).replace(/\/$/, '')))];
  return withContent(globs ?? []).flatMap((g) => (/^(?:[/~]|\*\*|[A-Za-z]:)/.test(g) ? [g] : places.map((d) => `${d}/${g.replace(/^\.\//, '')}`)));
};

/** Every path of the built-in list holds one of these: a word that does not needs no pattern, and a call can name thousands. */
const CAN_BE = /\.(?:ssh|aws|azure|gnupg|kube|docker|netrc|npmrc|pypirc|git-credentials|env|pem)|gcloud|[\\/]id_|[\\/]gh[\\/]/i;

/** Is `file`, an absolute path, one of the built-in list or of `more`? */
function listed(file, more) {
  step(file.length);
  const globs = CAN_BE.test(file) ? [...SECRET_PATHS, ...more] : more;
  if (!globs.length) return false;
  const name = toPosix(file);
  if (HARMLESS.test(name)) return false;
  step(name.length * globs.length);
  return globs.some((g) => globMatch(atHome(g), name, FOLD_CASE) || globMatch(atHome(g), name.replace(/^\/+/, ''), FOLD_CASE));
}
/** Is it a folder whose whole content is listed, such as `~/.ssh`? */
const holdsListed = (file, more) => [...(CAN_BE.test(file) ? SECRET_PATHS : []), ...more].some((g) => g.endsWith('/**') && atHome(g).slice(0, -3) === toPosix(file));

/** Of the files one command names, how many are asked of the disk: the others are judged by the name alone. */
const MAX_LINKS = 200;
const GLOB = /[*?[]/;
const SAMPLES = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', 'server.pem', '.npmrc', '.netrc'];
/** A pattern such as `.env*` names no file yet: it counts when at least two of its characters are written and it fits a known name. */
function patternHits(word) {
  const base = path.posix.basename(word);
  if (!GLOB.test(base) || base.replace(/[*?[\]]/g, '').length < 2 || HARMLESS.test(base)) return false;
  return SAMPLES.some((s) => globMatch(base, s, false));
}

/**
 * Does reading `word` from `cwd` (null when it is not told) read one of the files? `more`: the globs of `secretPaths`.
 * @returns {boolean}
 */
export function isSecretPath(word, { cwd = null, more = [], seen = newPlaces() } = {}) {
  if (!word || word.length > 4096) return false;
  const typed = toPosix(word).replace(/^~(?=\/|$)/, home);
  const file = path.isAbsolute(typed) ? path.resolve(typed) : cwd ? path.resolve(cwd, typed) : `/${typed}`;
  if (listed(file, more) || patternHits(typed) || holdsListed(file, more)) return true;
  if (GLOB.test(typed) || (!cwd && !path.isAbsolute(typed))) return false;
  seen.asked = (seen.asked ?? 0) + 1;
  if (seen.asked > MAX_LINKS) return false;
  stepDisk();
  const real = realPlace(file, seen);
  return Boolean(real && real !== file && (listed(real, more) || holdsListed(real, more)));
}

/** Programs that print or copy the files they are given. The value: how many operands come before the files. */
const PRINTS = new Map([
  ...['cat', 'tac', 'head', 'tail', 'less', 'more', 'nl', 'bat', 'batcat', 'cut', 'sort', 'uniq', 'od', 'xxd', 'hexdump', 'strings', 'base64', 'base32', 'rev', 'fold', 'paste', 'column', 'diff', 'pr', 'expand', 'fmt',
    'tar', 'zip', 'gzip', 'get-content', 'gc', 'type'].map((n) => [n, 0]),
  ...['grep', 'egrep', 'fgrep', 'zgrep', 'rg', 'ag', 'ack', 'sed', 'awk', 'gawk', 'mawk', 'jq', 'yq', 'select-string', 'sls'].map((n) => [n, 1]),
]);
const COPIES = new Set(['cp', 'scp', 'rsync', 'install', 'copy-item', 'copy', 'cpi']);
/** Options that carry the pattern or the program, so that every operand is a file. */
const PATTERN_OPTION = /^(?:-[A-Za-z]*[ef]|--(?:regexp|file|expression|from-file)(?:=.*)?|-Pattern)$/;
/** They answer yes, no, a name or a number, and print no line of the file. */
const QUIET = /^(?:-[A-Za-z]*[qlLc][A-Za-z]*|--(?:quiet|silent|files-with-matches|files-without-match|count))$/;
const SEARCHES = /^(?:[efz]?grep|rg|ag|ack)$/;
/** Options whose next word is a number, a separator or a filter, not a file, by program. */
const VALUES = [
  [/^(?:head|tail)$/, /^(?:-[nc]|--(?:lines|bytes))$/], [SEARCHES, /^(?:-[ABCmgt]|--(?:max-count|context|glob|type|include|exclude))$/],
  [/^cut$/, /^(?:-[dfbc]|--(?:delimiter|fields))$/], [/^[gm]?awk$/, /^-[vF]$/], [/^sort$/, /^-[kt]$/], [/^(?:xxd|od|hexdump)$/, /^-[lsnjNcC]$/], [/^scp$/, /^-[iPFo]$/],
];
const STARTERS = new Set(['timeout', 'gtimeout', 'nice', 'stdbuf', 'caffeinate', 'setsid']);

/** The words that `at` reads as files and prints or copies; null for one that is not known. */
function filesRead(at) {
  let { args } = at;
  let name = commandName(at.name);
  if (STARTERS.has(name)) {
    const i = args.findIndex((a) => a !== null && (PRINTS.has(commandName(a)) || COPIES.has(commandName(a))));
    if (i === -1) return at.reads ?? [];
    [name, args] = [commandName(args[i]), args.slice(i + 1)];
  }
  const files = [];
  // `curl -d @.env` and `-T .env` send a file away.
  if (name === 'curl' || name === 'wget') {
    args.forEach((a, i) => {
      if (a === null) return;
      const sent = /^(?:[\w.-]+=)?@(.+)$/.exec(a) ?? /^-(?:d|F)(?:[\w.-]+=)?@(.+)$/.exec(a) ?? /^--(?:data(?:-\w+)*|form|upload-file|post-file|body-file)=@?(.+)$/.exec(a);
      if (sent) files.push(sent[1]);
      else if (/^(?:-T|--upload-file|--post-file|--body-file)$/.test(args[i - 1] ?? '')) files.push(a);
    });
  } else if (PRINTS.has(name) || COPIES.has(name)) {
    if (SEARCHES.test(name) && args.some((a) => QUIET.test(a ?? ''))) return at.reads ?? [];
    const valued = VALUES.find(([of]) => of.test(name))?.[1];
    let skip = args.some((a) => PATTERN_OPTION.test(a ?? '')) ? 0 : PRINTS.get(name) ?? 0;
    const operands = [];
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i];
      if (a === '--') { operands.push(...args.slice(i + 1)); break; }
      if (a !== null && /^-./.test(a)) { if (valued?.test(a) || PATTERN_OPTION.test(a) && !a.includes('=')) i += 1; continue; }
      operands.push(a);
    }
    for (; skip > 0; skip -= 1) operands.shift();
    // The last operand of a copy is where it goes.
    files.push(...(COPIES.has(name) && operands.length > 1 ? operands.slice(0, -1) : operands));
  }
  return [...files, ...(at.reads ?? [])];
}

const WORTH_READING = /\.(?:ssh|aws|azure|gnupg|kube|docker|netrc|npmrc|pypirc|git-credentials|env|pem)|gcloud|id_[rde]|gh\/hosts/i;

/**
 * The first file of the list that the command prints, copies or sends, as it is written; null for none.
 * `placed`: () => placedCommands(...), asked only when the text can name such a file.
 */
export function secretRead(command, placed, { more = [] } = {}) {
  // With names of the project's own, or a link, the text alone does not tell: then every command is read.
  const readers = /\b(?:cat|tac|head|tail|less|more|nl|bat|grep|egrep|fgrep|rg|sed|awk|jq|yq|base64|xxd|od|strings|cp|scp|rsync|curl|tar|zip|sort|cut|diff|gc|type|get-content)\b|</i;
  if (!WORTH_READING.test(command.replace(/["'\\]/g, (c) => (c === '\\' ? '/' : ''))) && !readers.test(command)) return null;
  const seen = newPlaces();
  for (const at of placed()) {
    const hit = filesRead(at).find((f) => f && isSecretPath(f, { cwd: at.cwd, more, seen }));
    if (hit) return hit;
  }
  return null;
}
