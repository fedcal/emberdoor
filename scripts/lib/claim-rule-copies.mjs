/**
 * The claim rule in one place (ROADMAP M181). `OWNER` is edited; `COPIES` are written from it, because a plugin is
 * installed alone and cannot import from another one.
 *
 *   syncCopies(root, { check })   [{ file, state }]: 'current', 'written', or with `check` 'differs' or 'missing'
 *   secondCopies(root)            scripts that hold a piece of the rule and are neither
 */
import fs from 'node:fs';
import path from 'node:path';

export const OWNER = 'plugins/emberdoor-marketing/lib/claim-rule.mjs';
export const COPIES = Object.freeze(['plugins/emberdoor-growth/lib/claim-rule.mjs']);
const TREES = ['plugins', 'desktop/src', 'desktop/scripts', 'scripts'];
const SKIP = new Set(['node_modules', 'test', 'dist', 'build']);
const HEADER = `// Generated copy of ${OWNER}: edit that file, then run node scripts/sync-claim-rule.mjs\n`;

const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const expected = (root) => HEADER + read(root, OWNER);

export function syncCopies(root, { check = false } = {}) {
  const text = expected(root);
  return COPIES.map((file) => {
    const full = path.join(root, file);
    const there = fs.existsSync(full);
    if (there && read(root, file) === text) return { file, state: 'current' };
    if (check) return { file, state: there ? 'differs' : 'missing' };
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
    return { file, state: 'written' };
  });
}

function scriptsIn(root, dir) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : scriptsIn(root, rel);
    return /\.(?:mjs|cjs|js|jsx)$/.test(e.name) ? [rel] : [];
  });
}

/** The lines of the rule that are patterns: long enough that two files do not hold one by chance. */
const patternsOf = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l.length >= 40 && !/^(?:\/\/|\*|\/\*)/.test(l) && /\\[bsdp]|\|/.test(l));
/** A pattern for a score, in the two languages: what a rule written anew cannot do without. */
const ANEW = /★\{|stars\?\|stelle|stelle\|stars/;

export function secondCopies(root) {
  const own = new Set([OWNER, ...COPIES, 'scripts/lib/claim-rule-copies.mjs']);
  const patterns = patternsOf(read(root, OWNER));
  return TREES.flatMap((dir) => scriptsIn(root, dir)).filter((rel) => !own.has(rel)).filter((rel) => {
    const text = read(root, rel);
    return ANEW.test(text) || patterns.some((p) => text.includes(p));
  });
}
