/**
 * The names that a word with a variable in it can be, when the command itself settles them (issue #294).
 *
 * lib/shell-values.mjs adds what it learns to what a rule reads as typed, so it may miss a value. Here the answer
 * takes a refusal away, so it is turned round: it is null unless every place that names the variable is one that
 * this file reads. Read are `v=plain` (also after `export`, `local`, … without options), `for v in a b` and
 * `printf -v v '%03d' 4`. Any other mention of the name, and any command that can set a name it does not
 * spell out (`eval`, `.`, `read "$x"`), makes the answer null; so does a value that the shell could split, match
 * against files, or cut.
 *
 * That an assignment is written does not say that it happens, or that it has happened yet. So every name can be
 * empty as well, and every value that the command gives it anywhere counts everywhere.
 *
 * A variable that the command only uses comes from the environment. It is SUBST in the answer, and only where text
 * stands before it in the same part of the path: `dist-$v`.
 * Linear in the command's length. Reads nothing from disk. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { anyNameOpen } from './shell-values.mjs';

const SUBST = '\ufffe';
const REFERENCE = /\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g;
/** No space, pattern, list, quote or escape. Not `=x` or `~x` at the start, which a shell completes. */
const PLAIN = /^(?![=~])[\w./@:+=,%\ufffe-]*$/;
/** `$v:h` and `$v[1]` are a part of the value in zsh. */
const CUT_AFTER = /\$[A-Za-z_]\w*[:[]/;
const ASSIGNMENT = /^([A-Za-z_]\w*)=(.+)$/s;
/** What may stand before an assignment: nothing, another one, or one of these. */
const BEFORE = /^(?:export|readonly|local|declare|typeset|then|else|do|\{|[A-Za-z_]\w*=.*)$/s;
const LOOP_BEFORE = /^(?:then|else|do|\{)$/;
/** Names that a shell sets by itself, and those that change how it splits a word. */
const OF_THE_SHELL = /^(?:_|ifs|reply|opt\w*|mapfile|coproc|m?match|m?begin|mend|argv|status|pipestatus|home|\w*pwd|\w*path|bash\w*|zsh\w*|\w*rematch|random|seconds|lineno)$/i;
/** Text before the variable in the same part of the path, with no dot at its start. */
const NAMED_BEFORE = /(?:^|\/)[\w@+=,%-][^/]*$/;
const NUMBER = /^(?:0|[1-9]\d{0,8})$/;
const FORMAT = /^([\w./-]*)%(0?)(\d{0,2})d([\w./-]*)$/;
const MOST = 16;
const MAX_CHARS = 1024;

/** What `printf FORMAT number` prints. */
function printed(format, number) {
  const m = FORMAT.exec(format);
  if (!m || !NUMBER.test(number)) return null;
  const digits = m[2] ? number.padStart(Number(m[3] || 0), '0') : number;
  return digits.length < Number(m[3] || 0) ? null : m[1] + digits + m[4];
}

/** Every value the command gives to a name: `{ value }` for a text, `{ format, value }` for printf. And how often it is named so. */
function givenValues(segments, meta) {
  const given = new Map();
  const give = (name, entries) => {
    const before = given.get(name) ?? { places: 0, entries: [] };
    given.set(name, { places: before.places + 1, entries: [...before.entries, ...entries] });
  };
  segments.forEach((ws, i) => {
    step(2 * ws.length);
    const opens = meta[i].end === '(' || meta[i].end === '`';
    let at = 0;
    while (LOOP_BEFORE.test(ws[at] ?? '')) at += 1;
    if (ws[at] === 'for' && ws[at + 2] === 'in' && !opens) give(ws[at + 1], ws.slice(at + 3).map((value) => ({ value })));
    if (ws[at] === 'printf' && ws[at + 1] === '-v' && ws.length === at + 5 && !opens) give(ws[at + 2], [{ format: ws[at + 3], value: ws[at + 4] }]);
    for (let k = 0; k < ws.length && BEFORE.test(ws[k]); k += 1) {
      const m = ASSIGNMENT.exec(ws[k]);
      if (m && !(opens && k === ws.length - 1)) give(m[1], [{ value: m[2] }]);
    }
  });
  return given;
}

/**
 * @param {string} text the command, as segments, meta and values were read from it
 * @param {(name: string, values: string[]) => void} onSettled told the values of each variable that an answered word holds
 * @returns {(word: string, options?: { tell?: boolean }) => string[] | null} `tell: false`: the caller's word is no target
 */
export function settledNames(text, { segments, meta }, values, onSettled = () => {}) {
  let given = null;
  const known = new Map();
  const blocked = () => anyNameOpen(values) || /\bIFS\b/.test(text);

  /** The values of a name, [SUBST] when only the environment gives it one, null when it is not settled. */
  const valuesOfName = (name) => {
    if (known.has(name)) return known.get(name);
    known.set(name, null); // a value that holds its own name is not settled
    step(text.length);
    const mentions = [...text.matchAll(new RegExp(`(?<!\\w)${name}(?!\\w)`, 'g'))];
    const uses = mentions.filter((m) => text[m.index - 1] === '$' || (text.slice(m.index - 2, m.index) === '${' && text[m.index + name.length] === '}'));
    const { places, entries } = given.get(name) ?? { places: 0, entries: [] };
    if (mentions.length - uses.length !== places || OF_THE_SHELL.test(name)) return null;
    const found = !places ? ['', SUBST] : ['', ...entries.flatMap(({ value, format }) => {
      const texts = namesOf(value) ?? [null];
      return format === undefined ? texts : texts.filter((t) => t !== '').map((t) => (t === null ? null : printed(format, t)));
    })];
    known.set(name, found.includes(null) || found.length > MOST ? null : [...new Set(found)]);
    return known.get(name);
  };

  /** Every text that `word` can be, or null. */
  const namesOf = (word) => {
    if (word.length > MAX_CHARS || CUT_AFTER.test(word) || !PLAIN.test(word.replace(REFERENCE, '')) || word.includes(SUBST)) return null;
    let texts = [''];
    let at = 0;
    for (const m of word.matchAll(REFERENCE)) {
      const inPlace = valuesOfName(m[1] ?? m[2]);
      if (!inPlace || texts.length * inPlace.length > MOST) return null;
      const before = word.slice(at, m.index);
      texts = texts.flatMap((t) => inPlace.map((v) => t + before + v));
      at = m.index + m[0].length;
    }
    texts = texts.map((t) => t + word.slice(at));
    step(texts.length * word.length);
    return texts.every((t) => t.length <= MAX_CHARS && PLAIN.test(t)) ? texts : null;
  };

  return (word, { tell = true } = {}) => {
    if (!word.includes('$') || blocked()) return null;
    given ??= givenValues(segments, meta);
    const names = namesOf(word);
    if (!names) return null;
    if (!names.every((t) => !t.includes(SUBST) || NAMED_BEFORE.test(t.slice(0, t.indexOf(SUBST))))) return null;
    if (tell) for (const m of word.matchAll(REFERENCE)) { const name = m[1] ?? m[2]; if (!known.get(name).some((t) => t.includes(SUBST))) onSettled(name, known.get(name)); }
    return names;
  };
}
