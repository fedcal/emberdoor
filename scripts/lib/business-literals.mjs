/**
 * Phase 2 gate of the roadmap: no check in a business plugin ships a rate, a threshold or a deadline as a
 * literal. Such a number changes with a law, a market or a company, so it lives in data with its source, or
 * in the user's configuration. Read from the text of the scripts, libraries and hooks:
 *
 *   a number bound to, or compared with, a name that says rate, threshold, deadline, days and the like
 *   a number in an object with such a name, a multiplication by a decimal, a quoted percentage
 *   a quoted day bound to a name that says deadline, due, until and the like
 *
 * Not seen: a number passed as an argument with no name, one computed, one in an object or a list written over
 * several lines under plain names, and one whose name says only min or max, which is mostly a technical bound. 0 and 1 are not values, 100 is
 * not one for a percentage. A line that is right as it is ends with `// not a business value: <why>`.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The plugins of milestones M18 to M33. One that is not there yet is passed over. */
const PLUGINS = ['accounting', 'tax', 'economics', 'sales', 'marketing', 'support', 'people', 'procurement', 'legal', 'pmo', 'business'].map((n) => `emberdoor-${n}`);
const FOLDERS = ['lib', 'scripts', 'hooks'];
const set = (words) => new Set(words.split(' '));
const VALUE = set('rate rates threshold thresholds deadline deadlines percent percentage pct tolerance due overdue retention vat fee fees quota margin penalty grace notice ratio share ceiling days weeks months years hours age limit limits default defaults contrast');
const DAY = set('deadline deadlines due until expires expiry effective ends end starts start before after');
const TECHNICAL = set('ms bytes rows lines chars files depth buffer decimals digits px');
const NUMBER = String.raw`-?(?:\d[\d_]*(?:\.\d+)?|\.\d+)(?:e-?\d+)?n?`;
const BOUND = new RegExp(String.raw`([A-Za-z_$][\w$]*)['"]?\s{0,4}(?:=(?!=)|:|[<>]=?|[!=]==?)\s{0,4}(${NUMBER})(?![\w.])`, 'g');
const TURNED = new RegExp(String.raw`(?<![\w.])(${NUMBER})\s{0,4}(?:[<>]=?|[!=]==?)\s{0,4}(?:[\w$]{1,60}\.){0,6}([A-Za-z_$][\w$]*)`, 'g');
const TIMES = /\*\s{0,4}0?\.\d+(?![\w.])/g;
const PERCENT = /(['"`])\d{1,3}(?:[.,]\d+)?\s?%\1/g;
const DATED = /([A-Za-z_$][\w$]*)['"]?\s{0,4}(?:=(?!=)|:|[<>]=?|[!=]==?)\s{0,4}['"`]\d{4}-\d{2}-\d{2}['"`]/g;
const OBJECT = /([A-Za-z_$][\w$]*)\s{0,4}[=:]\s{0,4}(?:Object\.freeze\()?\{([^{}\n]{0,400})\}/g;
const ENTRY = new RegExp(String.raw`([A-Za-z_$][\w$]*)['"]?\s{0,4}:\s{0,4}(${NUMBER})(?![\w.])`, 'g');
const EXCUSED = /\/\/ not a business value: \S/;

const wordsOf = (name) => (name.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+/g) ?? []).map((w) => w.toLowerCase());
const has = (words, group) => words.some((w) => group.has(w));

/** `owner` is the object the name is in: `CONTRAST.normal` is a contrast. */
function isValue(name, number, owner = '') {
  const words = [...wordsOf(owner), ...wordsOf(name)];
  const n = Number(number.replace(/_|n$/g, ''));
  if (Math.abs(n) === 0 || Math.abs(n) === 1 || !has(words, VALUE) || has(words, TECHNICAL)) return false;
  return !(n === 100 && has(words, set('percent percentage pct')));
}

/** `{ line, text }` for each literal of `source`, at most one for a line. */
export function literalsIn(source) {
  const code = source.replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  return code.split('\n').flatMap((whole, i) => {
    if (EXCUSED.test(whole)) return [];
    const line = whole.slice(0, 4_000).replace(/(^|\s)\/\/.*$/, '');
    const found = [
      ...[...line.matchAll(BOUND)].filter((m) => isValue(m[1], m[2])),
      ...[...line.matchAll(TURNED)].filter((m) => isValue(m[2], m[1])),
      ...[...line.matchAll(DATED)].filter((m) => has(wordsOf(m[1]), DAY)),
      ...line.matchAll(TIMES), ...line.matchAll(PERCENT),
      ...[...line.matchAll(OBJECT)].flatMap(([, owner, body]) => [...body.matchAll(ENTRY)].filter((m) => isValue(m[1], m[2], owner))),
    ];
    return found.length ? [{ line: i + 1, text: found[0][0].trim().slice(0, 100) }] : [];
  });
}

const scriptsIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true }) : [])
  .filter((e) => e.isFile() && /\.(?:mjs|js|cjs)$/.test(e.name)).map((e) => path.join(e.parentPath, e.name)).sort();

export function checkBusinessLiterals({ root }) {
  const files = PLUGINS.flatMap((p) => FOLDERS.flatMap((d) => scriptsIn(path.join(root, 'plugins', p, d))));
  const errors = files.flatMap((file) => literalsIn(fs.readFileSync(file, 'utf8')).map((h) => `${path.relative(root, file).split(path.sep).join('/')}:${h.line}: ${h.text}: a rate, a threshold or a deadline belongs in data with its source, or in the user's configuration. If it is neither, end the line with "// not a business value: <why>"`));
  return { status: !files.length ? 'unmeasured' : errors.length ? 'drift' : 'clean', errors, unmeasured: files.length ? [] : ['no script of a business plugin was found'], files: files.length };
}
