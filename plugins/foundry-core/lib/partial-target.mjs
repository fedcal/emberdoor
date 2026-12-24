/**
 * A write target of which a variable spells one part: `"dist-$v"`, `"$D/f"` (issue #294, ROADMAP
 * M95). lib/switchboard-write.mjs used to count every such target as a configuration file once the
 * command named one anywhere, so `cp a "dist-$v"; cat FILE` was denied. The letters around the
 * variable often settle it: no value makes `dist-…` the name of a layer file.
 *
 * Two questions, and the target stays a possible layer unless one of them rules it out:
 *
 *  - what follows the last variable ends the path whatever the value is: `$D/f` ends in `f`;
 *  - for a variable whose value is spelled in the same command (then lib/layer-command.mjs puts
 *    the value in and judges the result), or that nothing in the command sets, the last name as a
 *    whole: `dist-$v` begins with `dist-`. A value read from a file or from another command could
 *    be `/../DIR/FILE`, so a target that holds one stays a possible layer. So does every target of
 *    a command whose words this module cannot follow: a backslash, a quote inside a word, a
 *    command named by a variable.
 *
 * Pure functions over strings. Node standard library only.
 */
import { SUBST, globCouldBe, toPosix } from './shell-tokens.mjs';

/** Commands that fill, rename or hide a variable. One of them anywhere, and no value is known. */
const FILLS = /(?:^|[\s;&|(){}'"])(?:read|mapfile|readarray|getopts|select|eval|source|let|vared|zparseopts|declare|typeset|local|export|readonly|env|coproc|wait|trap|alias|foreach|set-variable|new-variable|tee-object)(?:$|[\s;&|)])|(?:^|[;&|\n({])\s*\.\s|\bprintf\s+-v\S/i;
/**
 * Spellings that hide a command or a name from a search of the text: a backslash, a quote inside a
 * word (`r''ead`), a command named by an expansion, and a PowerShell assignment.
 */
const HIDDEN = /\\|\w['"][^\s;&|)]|(?:^|[;&|\n(){}!]|\b(?:then|do|else|if|while|until|time|command|builtin|exec|nohup|sudo)\s)\s*["']?[$`]|\$[\w:]+\s*[-+*/]?=/;
/** Variables the shell sets by itself, from the last command or the directory. */
const BY_THE_SHELL = /^(?:_|REPLY|MAPFILE|COPROC|OPTARG|DIRSTACK|PWD|OLDPWD|BASH\w*|READLINE\w*|PIPESTATUS|match|reply)$/i;
/** A value written out in full: one word, or one quoted string, with nothing the shell expands. */
const WRITTEN = /^(?:"[^"$`]*"|'[^']*'|[^\s"'$`;&|(){}<>]*)(?=$|[\s;&|)])/;
/** `$name`, `${name}` and `${name<op>}` with an operator that holds no `/`. */
const EXPANSION = /\$\{([A-Za-z_]\w*)(?:[%#:][^{}$`/=]*)?\}|\$([A-Za-z_]\w*)/g;
const MAX_NAME = 64;
const MAX_VALUE = 512;

/**
 * Is every value `text` gives the variable written out in the text? Known forms are taken away one
 * by one; a name still standing as a word of its own could be an argument that fills the variable.
 */
function written(name, text) {
  if (name.length > MAX_NAME || BY_THE_SHELL.test(name)) return false;
  if (new RegExp(`(?<!\\w)${name}(?:\\+=|\\[)|\\{${name}:?=`, 'i').test(text)) return false;
  for (const m of text.matchAll(new RegExp(`(?<!\\w)${name}=`, 'gi'))) {
    const from = m.index + m[0].length;
    const value = WRITTEN.exec(text.slice(from, from + MAX_VALUE));
    if (!value || value[0].length >= MAX_VALUE - 1) return false;
  }
  const rest = text
    .replace(new RegExp(`\\bfor\\s+${name}\\s+in\\s[^$\`(){}<;&|\\n]{0,999}(?=[;\\n])`, 'gi'), ' ')
    .replace(new RegExp(`\\bprintf\\s+-v\\s+${name}\\s+[\\w%:+'", -]{0,999}(?=$|[;&|\\n])`, 'gi'), ' ');
  return !new RegExp(`(?:^|[\\s'",(])${name}(?=$|[\\s'",;&|)<>])`, 'i').test(rest);
}

/** What valuesKnown() learned about the last command: a command may hold thousands of targets. */
let last = { text: null, plain: false, names: new Map() };
function about(text) {
  if (last.text !== text) last = { text, plain: !FILLS.test(text) && !HIDDEN.test(text), names: new Map() };
  return last;
}

/** Can no variable of the target bring in a `/` this text does not show? */
function valuesKnown(target, text) {
  if (target.includes(SUBST) || /\$\(|`/.test(target) ) return false;
  const seen = about(text);
  if (!seen.plain) return false;
  const names = new Set();
  const rest = target.replace(EXPANSION, (_, a, b) => { names.add(a ?? b); return ''; });
  return !rest.includes('$') && [...names].every((n) => {
    if (!seen.names.has(n)) seen.names.set(n, written(n, text));
    return seen.names.get(n);
  });
}

/**
 * Do the letters around the variables rule out every place in `names`: the layer files, the
 * directories that hold them and the directories above those?
 *
 * @param {string} target the word as the shell receives it, `$name` included
 * @param {string} spelled the same word with each variable as SUBST
 * @param {{ text: string, names: Set<string> }} known the whole command, and the names, lowercase
 */
export function lettersRuleOut(target, spelled, { text, names }) {
  if (/[*?[\]{}\\]/.test(spelled)) return false;
  const last = toPosix(spelled).split('/').filter((p) => p && p !== '.').pop() ?? '';
  const tail = last.slice(last.lastIndexOf(SUBST) + 1).toLowerCase();
  if (last === '' || last === '..' || /^\.+$/.test(tail)) return false;
  const all = [...names];
  if (tail && !all.some((n) => (last.includes(SUBST) ? n.endsWith(tail) : n === tail))) return true;
  return last.includes(SUBST) && valuesKnown(target, text) && !all.some((n) => globCouldBe(last, n));
}

/** Every name on the way to one of `places`, lowercase. */
export const namesOnTheWay = (places) => new Set(places.flatMap((p) => toPosix(p).toLowerCase().split('/')).filter(Boolean));
