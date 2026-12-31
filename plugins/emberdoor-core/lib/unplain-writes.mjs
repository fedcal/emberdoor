/**
 * Does a command write by a name that Windows can read as another file (isPlain of lib/drive-folder.mjs), or from a
 * folder it went to by one? The write targets that lib/switchboard-write.mjs finds hold every word that can be a file,
 * and some of them are none: a revision of git, a remote host, the text that a cmdlet writes. Those are left out here,
 * by the place where they stand. Node standard library only.
 */
import { driveWord, isPlain } from './drive-folder.mjs';
import { expandBraces, isAbsolute, toPosix, withSubst } from './switchboard-write.mjs';

const COPIES_TO_HOSTS = new Set(['scp', 'rsync']);
const REMOTE = /^[^/\\:]{2,}:/;
/** Cmdlets that take a text beside the file. */
const TAKES_TEXT = new Set(['set-content', 'sc', 'add-content', 'ac', 'out-file', 'new-item', 'ni', 'tee-object']);
const VALUE_OF = /^-(?:v(?:a(?:l(?:u(?:e)?)?)?)?|inputobject|encoding|itemtype|type|delimiter|width)$/i;
/** `$env:TEMP` and `Env:X`: a variable, and drives of PowerShell that hold no files. */
const SCOPED = /\$(?:env|global|script|local|private|using):\w+|\$\{(?:env|global|script|local|private|using):\w+\}/gi;
const NO_FILES = /^(?:env|hkcu|hklm|function|alias|variable|cert|wsman):/i;

/** Words of the cmdlet `seg` that are text, not files: the values of options, and what follows the first name. */
function textsOf({ name, args }) {
  const texts = new Set();
  let value = false; // is this word the value of an option that takes text?
  let named = false;
  for (const [i, a] of args.entries()) {
    const list = a.endsWith(',');
    if (value) { texts.add(a); value = list; continue; }
    if (a.startsWith('-')) { value = VALUE_OF.test(a); named ||= /^-(?:pa|pspath|l|filepath)/i.test(a); continue; }
    if (named && /^(?:sc|ac|(?:set|add)-content)$/.test(name) && !args[i - 1]?.startsWith('-')) texts.add(a);
    named = true;
  }
  return texts;
}

/** Every way the shell can take a word: with its escapes gone, and with a backslash between folders. */
function readings(word, pwsh) {
  const known = word.replace(SCOPED, '$X').replace(/\$\([^()]*\)/g, '$X');
  const folders = toPosix(pwsh ? known : known.replace(/\\ /g, ' '));
  const all = pwsh ? [folders] : [folders, driveWord(known.replace(/\\(.)/g, '$1'))];
  return all.map(withSubst).flatMap((w) => (w.includes('{') ? expandBraces(w) ?? [w] : [w]));
}
/** Is the word a plain name in each of them? `known`: the folders that are trusted. */
export const plainWord = (word, { pwsh, known }) => readings(word, pwsh).every((w) => isPlain(w, known));

/**
 * @param {[string, string|null, boolean][]} targets the words a segment writes to, each with its folder
 * @param {{ pwsh: boolean, known: string[], unsure: Set<string|null> }} state `unsure`: the folders that a `cd` or a
 *        `git -C` went to by a name that is not plain
 */
export function writesUnplain(seg, targets, state) {
  if (process.platform !== 'win32' || !targets.length) return false;
  const texts = TAKES_TEXT.has(seg.name) ? textsOf(seg) : null;
  const dates = seg.name === 'touch' ? new Set(seg.args.filter((a, i) => /^(?:-[A-Za-z]*d|--date)$/.test(seg.args[i - 1] ?? ''))) : null;
  // `scp host:a.zip .` also gives `./host:a.zip`, which is no file here.
  const remote = COPIES_TO_HOSTS.has(seg.name) ? new Set(seg.args.filter((a) => REMOTE.test(a))) : null;
  return targets.some(([word, cwd]) => {
    if ((remote && (REMOTE.test(word) || remote.has(word.slice(word.lastIndexOf('/') + 1)))) || texts?.has(word) || dates?.has(word) || (state.pwsh && NO_FILES.test(word))) return false;
    const whole = readings(word, state.pwsh).some(isAbsolute);
    if (!whole && state.unsure.has(cwd)) return true;
    // Git finds a relative path in its own list of names, where these are not: `HEAD~1` and `HEAD:docs` are revisions.
    if (seg.name === 'git' && !whole && !seg.found.includes(word)) return false;
    return !plainWord(word, state);
  });
}
