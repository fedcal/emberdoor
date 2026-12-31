#!/usr/bin/env node
/**
 * Does the new code give the same result as the old one on the same recorded inputs?
 *
 *   node compare-behaviour.mjs <comparison.json>
 *
 * { "cases": "cases", "old": "recorded/old", "new": "recorded/new",
 *   "oldCommand": ["node", "old/run.mjs"] or null, "newCommand": ["node", "new/run.mjs"] or null,
 *   "exclude": [{ "field": "createdAt", "reason": "a clock" }],
 *   "accepted": [{ "case": "refund.json", "by": "Ada Example", "on": "2026-12-30", "reason": "rounds half up now" }] }
 *
 * Paths start at the folder of the file. Each file in `cases` is one input. A command gets it on standard input and its
 * standard output is written to `old` or `new`; with null, the output recorded there under the same name is used, and
 * the result says so. Outputs that are JSON are compared by value, others by text. Exit 0: every case is the same, or its
 * difference was accepted by a person. 1: one is different or missing. 2: could not measure.
 * It runs the commands of the file, with your rights: read them first.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const LIMIT_MS = 60_000;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const unread = (list) => { for (const s of list) console.error(`could not measure: ${oneLine(s)}`); return 2; };
const text = (v) => typeof v === 'string' && v.trim() !== '';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const command = (v) => v === null || v === undefined || (Array.isArray(v) && v.length > 0 && v.every(text));

function shape(c) {
  if (!isObject(c)) return ['the file is not an object'];
  const out = ['cases', 'old', 'new'].filter((k) => !text(c[k])).map((k) => `"${k}" names no folder`);
  if (!command(c.oldCommand) || !command(c.newCommand)) out.push('a command is a list of words, or null');
  if (!(c.exclude ?? []).every((x) => text(x?.field) && text(x?.reason))) out.push('a field left out needs its reason');
  if (!(c.accepted ?? []).every((x) => text(x?.case) && text(x?.by) && /^\d{4}-\d{2}-\d{2}$/.test(x?.on) && text(x?.reason))) out.push('an accepted difference needs its case, a person, a day and a reason');
  return out;
}

/** The value without the fields left out, at any depth. */
function without(value, fields) {
  if (Array.isArray(value)) return value.map((v) => without(v, fields));
  return isObject(value) ? Object.fromEntries(Object.entries(value).filter(([k]) => !fields.includes(k)).map(([k, v]) => [k, without(v, fields)])) : value;
}

function comparable(raw, fields) {
  try { return without(JSON.parse(raw), fields); } catch { return raw.replace(/\r\n/g, '\n').trimEnd(); }
}

/** Runs one side over every case. Returns the names of the cases that failed. */
function record(base, side, [program, ...args], names, cases) {
  fs.mkdirSync(side, { recursive: true });
  return names.filter((name) => {
    const out = path.join(side, name);
    fs.rmSync(out, { force: true });
    const r = spawnSync(program, args, { cwd: base, input: fs.readFileSync(path.join(cases, name)), timeout: LIMIT_MS, maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) return true;
    fs.writeFileSync(out, r.stdout);
    return false;
  });
}

function main([file, ...rest]) {
  if (!file || rest.length) { console.error('usage: compare-behaviour.mjs <comparison.json>'); return 2; }
  const c = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const wrong = shape(c);
  if (wrong.length) return unread(wrong);
  const base = path.dirname(path.resolve(file));
  const [cases, old, now] = [c.cases, c.old, c.new].map((p) => path.resolve(base, p));
  if (new Set([cases, old, now]).size < 3) return unread(['cases, old and new must be three folders']);
  const names = fs.readdirSync(cases, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort();
  if (!names.length) return unread(['no input is recorded']);
  const crashed = [['old', c.oldCommand, old], ['new', c.newCommand, now]].flatMap(([side, cmd, dir]) => (cmd ? record(base, dir, cmd, names, cases).map((n) => `${n}: the ${side} code failed or took over a minute`) : []));
  for (const s of crashed) console.log(oneLine(s));
  const out = (dir, name) => { const f = path.join(dir, name); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  if (names.every((n) => out(old, n) === null)) return unread(['there is no output of the old code, recorded or run']);
  const fields = (c.exclude ?? []).map((x) => x.field);
  const judged = names.map((name) => {
    const [a, b] = [out(old, name), out(now, name)];
    if (a === null || b === null) return { name, state: 'missing' };
    if (isDeepStrictEqual(comparable(a, fields), comparable(b, fields))) return { name, state: 'same' };
    const by = (c.accepted ?? []).find((x) => x.case === name);
    return by ? { name, state: 'accepted', by } : { name, state: 'different' };
  });
  for (const j of judged.filter((x) => x.state !== 'same')) console.log(oneLine(j.by ? `${j.name}: accepted by ${j.by.by} on ${j.by.on}: ${j.by.reason}` : `${j.name}: ${j.state}`));
  for (const x of c.exclude ?? []) console.log(oneLine(`left out: ${x.field}: ${x.reason}`));
  for (const x of (c.accepted ?? []).filter((a) => !judged.some((j) => j.by === a))) console.log(oneLine(`note: ${x.case} is accepted as different, and it is not`));
  const count = (state) => judged.filter((j) => j.state === state).length;
  console.log(`${names.length} cases: ${count('same')} same, ${count('accepted')} accepted, ${count('different')} different, ${count('missing')} missing`);
  if (!c.oldCommand) console.log('The old code was not run: this rests on its recorded outputs.');
  if (!c.newCommand) console.log('The new code was not run: this rests on its recorded outputs.');
  return count('different') + count('missing') ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread([e.code ? `a file or folder cannot be read (${e.code})` : e instanceof SyntaxError ? 'the file is not JSON' : e.message]); }
