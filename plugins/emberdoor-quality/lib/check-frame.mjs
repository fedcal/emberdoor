/**
 * The frame of a check: how it reads, prints and ends. Node standard library only. The same file, byte for byte, is in
 * each plugin that uses it; plugins/emberdoor-core/test/check-frame.test.mjs compares the copies, so change them all.
 *
 *   text(v), isObject(v)      a filled text; an object that is no list
 *   day(v)                    the time of a YYYY-MM-DD that exists, else NaN
 *   json(file)                its content; a byte order mark is allowed
 *   oneLine(s)                text of a file made safe to print: one line, no control or direction signs, 300 characters
 *   unread(one or a list)     says "could not measure" for each on stderr, and gives 2
 *   runCheck(main, says)      runs main(argv); its number is the exit code. What it throws is 2, and so is no number
 */
import fs from 'node:fs';

const LONGEST = 300;

export const text = (v) => typeof v === 'string' && v.trim() !== '';
export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, LONGEST);

export function day(v) {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') ? Date.parse(`${v}T00:00:00Z`) : NaN;
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(v) ? t : NaN;
}

export function unread(what) {
  for (const s of [what].flat()) console.error(`could not measure: ${oneLine(s)}`);
  return 2;
}

/** The message of a JSON error repeats the text of the file, so it is never printed. */
function reason(e, { unreadable = 'a file cannot be read', notJson = 'a file is not JSON', other } = {}) {
  if (e instanceof SyntaxError) return notJson;
  if (e?.code && e.syscall) return `${unreadable} (${e.code})`;
  return other ?? e?.message ?? 'the check stopped';
}

export function runCheck(main, says) {
  try {
    const code = main(process.argv.slice(2));
    process.exitCode = Number.isInteger(code) ? code : unread('the check gave no answer');
  } catch (e) { process.exitCode = unread(reason(e, says)); }
}
