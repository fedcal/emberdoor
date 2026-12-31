/** Text of a project, of an agent or of a command, as a person may be shown it. No dependencies. */

/** Letters that show as an empty space: the Hangul fillers and the empty Braille pattern. */
const BLANK = '\\u115f\\u1160\\u2800\\u3164\\uffa0';
const UNSAFE = new RegExp(`[\\p{Cc}\\p{Cf}\\p{Cs}\\u2028\\u2029${BLANK}]+`, 'gu');
/** A space for each run of control, direction and blank characters: they could redraw what a person reads. */
export const flat = (v) => String(v).replace(UNSAFE, ' ');
/** The same with nothing around it: what a person reads before saying yes. */
export const clean = (v) => flat(v).trim();
export const cut = (s, max) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

/** The joiner that makes one emoji of two is part of the picture; anywhere else it hides. */
const IN_EMOJI = '(?<=[\\p{Extended_Pictographic}\\p{Emoji_Modifier}]\\ufe0f?)\\u200d(?=\\p{Extended_Pictographic})';
const HIDDEN = new RegExp(`(?!${IN_EMOJI})[\\p{Cc}\\p{Cf}\\p{Cs}\\u2028\\u2029${BLANK}]`, 'gu');
const ESCAPED_IN_JSON = new RegExp(`[\\p{Cc}\\p{Cf}\\u2028\\u2029${BLANK}]`, 'u');
const ESCAPES = { '\n': '\\n', '\r': '\\r', '\t': '\\t' };
/**
 * Text that came from outside, as (part of) one line of a report. Every such text is printed through this, or
 * a line break in it makes a line that reads like the result of the check. Characters that break, redraw or
 * hide are written out (`\n`, `\u{1b}`), a run of spaces is shortened because it can wrap to a row of its own,
 * and a long text loses its middle, not its end, where the check says what is wrong.
 */
export function visibleLine(v, max = 1_000) {
  const s = String(v).replace(HIDDEN, (c) => ESCAPES[c] ?? `\\u{${c.codePointAt(0).toString(16)}}`).replace(/\p{Zs}{3,}/gu, '  ');
  if (s.length <= max) return s;
  const head = Math.floor((max * 2) / 3);
  return `${s.slice(0, head)} … ${s.slice(s.length - (max - head - 3))}`;
}
/** JSON for a program that a person may also look at: the same characters, written as \u escapes. */
export const printJson = (v, indent = 2) => JSON.stringify(v, null, indent).replace(/[^\n]/gu, (c) => (ESCAPED_IN_JSON.test(c)
  ? Array.from({ length: c.length }, (_, i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, '0')}`).join('') : c));
