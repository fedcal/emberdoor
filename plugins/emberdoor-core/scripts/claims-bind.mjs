#!/usr/bin/env node
/**
 * Is every number in the documents of a case tied to a claim with evidence?
 *
 *   node claims-bind.mjs <case folder> [--on YYYY-MM-DD]
 *
 * The case holds claims.json, in the format of the grade-evidence skill, and a folder `deliverables` with Markdown files.
 * A number with a unit, a currency or a percent sign has [[claim:<id>]] in its sentence or table row. The claim needs
 * evidence that was observed, told first-hand or intended (grades A, B, C), with a day that has been, and with a record:
 * `ref`, or `record` when `ref` is a command or an address, names a file that is there, in the case or in the project.
 * An empty file, claims.json itself and a deliverable, or a copy of one, are no record. What somebody remembers has none. A claim may say `synthetic: true`, and an `expires` day.
 * Exit 0: each number is tied, which a person still has to review. 1: one is not. 2: not measured.
 */
import fs from 'node:fs';
import path from 'node:path';

import { otherNumbers, statements, statutoryValues } from '../lib/bound-text.mjs';
import { projectRoot } from '../lib/emberdoor.mjs';
import { readText, why } from '../lib/read-whole.mjs';
import { brief, isDate, isFilled, isObject } from '../lib/register-values.mjs';
import { today } from '../lib/registers.mjs';
import { fingerprint } from '../lib/workpaper.mjs';

const USAGE = 'usage: claims-bind.mjs <case folder> [--on YYYY-MM-DD]';
const MARK = /\[\[claim:([^\]\s]+)\]\]/g;
const GRADED = ['observed', 'account', 'intent'];
/** A source that is somebody's memory, or a model's. */
const REMEMBERED = /^\s*(?:as\s+)?(?:recalled|remembered|(?:from\s+)?memory|general knowledge)\s*$/i;
/** A count of something, beside the rates and amounts of bound-text: "4 billion", "300 customers". */
const COUNT = /(?<![\p{L}\p{N}.,])\d[\d.,\u00a0\u202f]{0,30}(?:\s?(?:thousand|million|billion|trillion|mila|milioni|miliardi|bn|mln)|\s?(?:km|kg|kWh|GB|TB|MB|ms|m²)|\s(?:people|users?|customers?|clients?|companies|firms|teams?|employees|developers|downloads|visits|orders|seats|units|hours?|persone|utenti|clienti|aziende|imprese|dipendenti|ordini|unità|ore))(?![\p{L}\p{N}])/giu;
const unread = (s) => { console.error(`could not measure: ${brief(s)}`); return 2; };

function numbersIn(text) {
  // The number of a chapter is not a figure: "4.4 People".
  const bare = text.replace(MARK, (m) => ' '.repeat(m.length)).replace(/^(#{1,6}\s+)\d+(\.\d+)*\.?(?=\s+\p{Lu})/u, '$1');
  const seen = statutoryValues(bare).filter((v) => ['rate', 'amount', 'span'].includes(v.kind));
  const inside = (at) => seen.some((v) => at >= v.index && at < v.index + v.text.length);
  const counts = [...bare.matchAll(COUNT)].filter((m) => !inside(m.index)).map((m) => ({ text: m[0], index: m.index }));
  return { found: [...seen, ...counts].map((v) => v.text), other: otherNumbers(bare, [...statutoryValues(bare), ...counts]) };
}

/** Does the evidence name a file that is there? A line or a heading may follow the name: notes/a.md:12, notes/a.md#costs. */
function onRecord(e, { roots, own, copies }) {
  const given = isFilled(e.record) ? e.record : e.ref;
  if (!isFilled(given) || typeof given !== 'string') return false;
  return [given, given.replace(/(#[^/]*|:\d+(-\d+)?)$/, '')].some((name) => roots.some((root) => {
    const { file, sha256 } = fingerprint(root, name);
    if (!file || copies.has(sha256) || readText(file).trim() === '') return false;
    const real = fs.realpathSync(file);
    return !own.some((o) => real === o || real.startsWith(o + path.sep));
  }));
}

function claimProblem(id, claims, { on, ...places }) {
  const c = claims.get(id);
  if (!c) return ['UNKNOWN_CLAIM', 'is not in claims.json'];
  if ([c.source, c.source?.title].some((x) => typeof x === 'string' && REMEMBERED.test(x))) return ['NO_SOURCE', 'was remembered, and nobody can open a memory'];
  const items = Array.isArray(c.evidence) ? c.evidence.filter(isObject) : [];
  const real = items.filter((e) => e.kind !== 'synthetic');
  if (c.synthetic === true || (items.length && !real.length)) return ['SYNTHETIC_EVIDENCE', 'rests on something a model made'];
  const graded = real.filter((e) => GRADED.includes(e.kind) && isDate(e.date) && e.date <= on);
  if (!graded.length) return ['WEAK_EVIDENCE', 'has no evidence that was observed, told first-hand or intended, on a day that has been'];
  if (!graded.some((e) => onRecord(e, places))) return ['NO_SOURCE', 'names no record that is there and says something of its own: save the page or the output of the command in the case, and name that file in "record"'];
  const until = c.expires ?? c.source?.expires;
  if (isFilled(until) && !isDate(until)) return ['EVIDENCE_EXPIRED', 'has a last day that is not written as YYYY-MM-DD'];
  return isFilled(until) && until < on ? ['EVIDENCE_EXPIRED', `was good until ${until}`] : null;
}

function readClaims(file) {
  if (!fs.existsSync(file)) return new Map();
  const list = JSON.parse(readText(file).replace(/^\uFEFF/, ''))?.claims;
  if (!Array.isArray(list)) throw new Error('claims.json has no list of claims');
  return new Map(list.filter(isObject).map((c) => [c.id, c]));
}

function documents(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).filter((e) => !e.name.startsWith('.')).sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.isDirectory() ? documents(path.join(folder, e.name)) : [path.join(folder, e.name)]));
}

/** What one document says that is not tied: [{ line, code, text }], and how many numbers it has. */
function readDocument(file, claims, ctx) {
  const findings = [];
  let numbers = 0;
  const other = [];
  for (const s of statements(readText(file))) {
    const { found, other: more } = numbersIn(s.text);
    if (!s.text.includes('[[claim:')) other.push(...more.map((n) => `${s.line}: ${n}`));
    const ids = [...s.text.matchAll(MARK)].map((m) => m[1]);
    numbers += found.length;
    if (!ids.length) findings.push(...found.map((text) => ({ line: s.line, code: 'UNBOUND_NUMBER', text })));
    findings.push(...ids.map((id) => ({ id, bad: claimProblem(id, claims, ctx) })).filter((x) => x.bad).map(({ id, bad }) => ({ line: s.line, code: bad[0], text: `the claim ${id} ${bad[1]}` })));
  }
  return { findings, numbers, other };
}

function main([dir, flag, on = today(), ...rest]) {
  if (!dir || dir.startsWith('--') || rest.length || (flag && flag !== '--on') || !isDate(on)) { console.error(USAGE); return 2; }
  const base = path.resolve(dir);
  const folder = path.join(base, 'deliverables');
  if (!fs.existsSync(folder)) return unread('the case has no deliverables folder');
  const files = documents(folder);
  if (!files.length) return unread('the deliverables folder is empty');
  const claims = readClaims(path.join(base, 'claims.json'));
  const own = [folder, path.join(base, 'claims.json')].filter((f) => fs.existsSync(f)).map((f) => fs.realpathSync(f));
  const copies = new Set(files.map((f) => fingerprint(base, path.relative(base, f)).sha256).filter(Boolean));
  const name = (file) => path.relative(base, file).split(path.sep).join('/');
  const other = files.filter((f) => path.extname(f).toLowerCase() !== '.md');
  const read = files.filter((f) => !other.includes(f)).map((f) => ({ name: name(f), ...readDocument(f, claims, { on, roots: [base, projectRoot(process.cwd())], own, copies }) }));
  for (const d of read) for (const f of d.findings) console.log(brief(`${d.name}:${f.line}  ${f.code}  ${f.text}`));
  for (const f of other) unread(`${name(f)} is not Markdown, so its numbers were not looked at`);
  if (other.length) return 2;
  const numbers = read.reduce((sum, d) => sum + d.numbers, 0);
  const unknown = read.flatMap((d) => d.other.map((n) => `${d.name}:${n}`));
  if (unknown.length) (numbers ? console.log : console.error)(brief(`${numbers ? 'not judged' : 'could not measure'}: ${unknown.length} number${unknown.length === 1 ? '' : 's'} with no unit this check knows (${unknown.slice(0, 5).join(', ')}${unknown.length > 5 ? ', ...' : ''})`));
  if (read.some((d) => d.findings.length)) return 1;
  if (!numbers && unknown.length) return 2;
  console.log(numbers ? `review: ${numbers} number${numbers === 1 ? '' : 's'}, each tied to a claim with evidence. Whether the evidence supports it is for a person to read.` : 'review: no number was found.');
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e instanceof SyntaxError ? 'claims.json is not JSON' : e.code ? `a file cannot be read (${why(e)})` : e.message); }
