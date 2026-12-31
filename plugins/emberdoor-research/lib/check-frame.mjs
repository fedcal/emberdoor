/**
 * The frame of a check: how it reads, prints and ends. Node standard library only. The same file, byte for byte, is in
 * each plugin that uses it; plugins/emberdoor-core/test/check-frame.test.mjs compares the copies, so change them all.
 *
 *   text(v), isObject(v)      a filled text; an object that is no list
 *   day(v)                    the time of a YYYY-MM-DD that exists, else NaN
 *   json(file)                its content; a byte order mark is allowed
 *   oneLine(s)                text of a file made safe to print: one line, no control or direction signs, 300 characters
 *   unread(one or a list)     says "could not measure" for each on stderr, and gives 2
 *   ADDRESS                   finds the web addresses of a text
 *   readProblem(s, on)        why a text does not say which page was read and when, or null
 *   runForm(o)                the whole of a check on the form of one artifact: <file> [--on YYYY-MM-DD]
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

export const ADDRESS = /https?:\/\/[^\s,;)]+/g;

/** A day inside the address is not the day the page was read. */
export function readProblem(s, on) {
  if (!text(s) || !s.match(ADDRESS)) return 'has no address';
  const days = [...s.replace(ADDRESS, ' ').matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map(([d]) => day(d)).filter((d) => !Number.isNaN(d));
  if (!days.length) return 'does not say the day it was read';
  return days.some((d) => d <= on) ? null : 'was read on a day that has not come';
}

/** `problems(doc, on)` gives sentences; `clean` says what a clean form does not prove. The text of the artifact is not printed. */
export const runForm = ({ name, schema, problems, clean }) => runCheck(([file, flag, value, ...more]) => {
  const on = day(value ?? new Date().toISOString().slice(0, 10));
  if (!file || file.startsWith('--') || (flag !== undefined && (flag !== '--on' || value === undefined)) || more.length || Number.isNaN(on)) return unread(`usage: ${name} <${schema} file> [--on YYYY-MM-DD]`);
  const doc = json(file);
  if (!isObject(doc) || doc.schema !== schema) return unread(`the file is not ${/^[aeiou]/.test(schema) ? 'an' : 'a'} ${schema}`);
  const found = problems(doc, on);
  found.forEach((p) => console.log(p));
  console.log(found.length ? `${found.length} to correct` : `the form is kept; ${clean}`);
  return found.length ? 1 : 0;
});
