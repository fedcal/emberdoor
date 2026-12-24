/**
 * The names a shell line gives a literal value (ROADMAP M94, rule change of 2026-12-24).
 * `S=/tmp/x; cat > $S/run.sh` writes outside the project, and it was read as an edit of code in a
 * file called `$S/run.sh`.
 *
 * Default deny. A name is known only when every place of the line that can set it is a plain
 * assignment of a literal that certainly runs; set in any other way (`read S`, `for S in`, `S=x
 * cmd`, in a pipeline, after `||`), it stays a variable. A wrong value could put an edit of this
 * project outside it. Pure functions. Node standard library only.
 */
/** More names than a person writes on a line: none is followed, and the line is read in bounded time. */
const MAX_NAMES = 40;
/** A path, not a text: a longer word or value is left as it is. */
const MAX_PATH = 4096;
const NAME = /^[A-Za-z_]\w{0,60}$/;
/** What the shell would still expand, split or match: not a literal. */
const OPEN = /[$`*?~[\]{}\s\uE000-\uF8FF\uFFF0-\uFFFF]/;
const USE = /\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*))/g;

/** A name that stands for another, and arithmetic, which assigns: not followed. */
export const setsUnseen = (line) => /\b(?:declare|typeset|local)\s+-\w*n|\(\(/.test(line);

/** How many places of the text can set this name, however they do it. */
function settings(text, name) {
  const direct = text.match(new RegExp(`(?<![\\w$])${name}(?:\\[[^\\]\\n]{0,60}\\])?\\+?=|\\$\\{${name}:?=`, 'g')) ?? [];
  const byCommand = text.match(new RegExp(`\\b(?:for|select)\\s+${name}\\b|\\b(?:read|unset|getopts|mapfile|readarray|wait|vared)\\b[^;\\n|&]{0,200}(?<![\\w$\\{])${name}\\b|-v\\s*['"]?${name}\\b`, 'g')) ?? [];
  return direct.length + byCommand.length;
}

/** Replace the known names of a word by their values; the others stay as they are. */
export function expandNames(word, known) {
  if (typeof word !== 'string' || !word.includes('$') || !known?.size || word.length > MAX_PATH) return word;
  let lost = false;
  const out = word.replace(USE, (all, braced, bare, at) => {
    const v = known.get(braced ?? bare);
    // Set only if what came before it went well: when it did not, `$S/a.js` is outside the project and `${S}src/a.js` is in it.
    if (!v) return all;
    if (v.conditional && (at !== 0 || !/^(?:\/|$)/.test(word.slice(all.length)))) { lost = true; return all; }
    return v.value;
  });
  return lost ? word : out;
}

/**
 * @param {string} text  the plain line
 * @param {Array<{k: number, name: string, conditional: boolean}>} plain  the assignments that stand alone and certainly run if they are reached
 * @returns {Set<string>} the names whose every setting is one of these
 */
export function settledNames(text, plain) {
  const by = new Map();
  for (const a of plain) by.set(a.name, [...(by.get(a.name) ?? []), a]);
  if (by.size > MAX_NAMES) return new Set();
  return new Set([...by].filter(([name, all]) => NAME.test(name) && settings(text, name) === all.length && (all.length === 1 || !all.some((a) => a.conditional))).map(([name]) => name));
}

/** The names known after these assignments. */
export function assign(known, variables, settled, conditional) {
  const next = new Map(known);
  for (const [name, raw] of variables) {
    const value = expandNames(raw, next);
    if (settled.has(name) && value !== '' && value.length <= MAX_PATH && !OPEN.test(value)) next.set(name, { value, conditional });
    else next.delete(name);
  }
  return next;
}

/** The names of an outer line that this one does not set again. */
export const inherit = (known, text) => new Map([...(known ?? [])].filter(([name]) => settings(text, name) === 0));
