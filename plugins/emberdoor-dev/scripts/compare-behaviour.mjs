#!/usr/bin/env node
/**
 * Does the new code give the same result as the old one on the same recorded inputs?
 *
 *   node compare-behaviour.mjs <comparison.json> [--on YYYY-MM-DD]
 *
 * { "cases": "cases", "old": "recorded/old", "new": null,
 *   "oldCommand": ["node", "old/run.mjs"] or null, "newCommand": ["node", "new/run.mjs"] or null,
 *   "exclude": [{ "field": "createdAt", "reason": "a clock" }],
 *   "accepted": [{ "case": "refund.json", "by": "Ada Example", "on": "2026-12-30", "reason": "rounds half up now" }] }
 *
 * Paths start at the folder of the file and stay inside it. Each file in `cases` is one input. A command gets it on
 * standard input; what it prints goes to a NEW folder, comparison-run-<something>, whose name is printed. `old` and `new`
 * hold outputs recorded before: this script only reads them. A recorded output is used when there is no command, and for
 * the old code also when its command fails; the answer says so each time. Outputs that are JSON are compared by value, with
 * every digit of a number, others by text. Exit 0: every case is the same, or its difference was accepted by a person. 1: one is
 * different or missing. 2: could not measure, also when an entry of `cases` is no plain file or when a command changed a
 * recorded input or output while it ran. It runs the commands of the file, with your rights: read them first.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const LIMIT_MS = 60_000;
const NOT_A_PERSON = /^((the|our|il|la|un|an?) )?(claude|chatgpt|gpt|codex|gemini|copilot|cursor|emberdoor|ai|llm|agent|agente|assistant|assistente|bot|model|team|user|utente|owner|somebody|someone|nobody|none|tbd|n\/a)\b/i;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const unread = (list) => { for (const s of list) console.error(`could not measure: ${oneLine(s)}`); return 2; };
const text = (v) => typeof v === 'string' && v.trim() !== '';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const command = (v) => v === null || v === undefined || (Array.isArray(v) && v.length > 0 && v.every(text));
const realDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const person = (v) => text(v) && /\p{L}{2}/u.test(v) && !NOT_A_PERSON.test(v.trim());

function shape(c, on) {
  if (!isObject(c)) return ['the file is not an object'];
  const out = text(c.cases) ? [] : ['"cases" names no folder'];
  for (const side of ['old', 'new']) {
    if (!command(c[`${side}Command`])) out.push(`${side}Command is a list of words, or null`);
    if (c[side] !== null && c[side] !== undefined && !text(c[side])) out.push(`"${side}" is a folder, or null`);
    if (!c[`${side}Command`] && !text(c[side])) out.push(`the ${side} code has no command and no folder of recorded outputs`);
  }
  if (!(c.exclude ?? []).every((x) => text(x?.field) && text(x?.reason))) out.push('a field left out needs its reason');
  for (const x of c.accepted ?? []) {
    if (!text(x?.case) || !text(x?.reason)) out.push('an accepted difference needs its case and a reason');
    else if (!person(x.by)) out.push(`the difference of ${x.case} is not accepted by a person`);
    else if (!realDay(x.on) || x.on > on) out.push(`the difference of ${x.case} is not accepted on a day that has been`);
  }
  return out;
}

/** The folder, links resolved, or an error: nothing outside the folder of the comparison is looked at. */
function inside(base, given) {
  const wanted = path.resolve(base, given);
  let real;
  try { real = fs.realpathSync(wanted); } catch { real = wanted; }
  const rel = path.relative(base, real);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`${given} is outside the folder of the comparison`);
  return real;
}

/** A number by its digits: 1.0 is 1, and two numbers too long for a computer number are still told apart. */
function digits(source) {
  const [, sign, whole, part = '', power = '0'] = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(source);
  const all = `${whole}${part}`.replace(/^0+/, '');
  const kept = all.replace(/0+$/, '');
  return kept ? `\u0000${sign}${kept}e${Number(power) - part.length + (all.length - kept.length)}` : '\u00000';
}

/** The value without the fields left out, at any depth. */
function without(value, fields) {
  if (Array.isArray(value)) return value.map((v) => without(v, fields));
  return isObject(value) ? Object.fromEntries(Object.entries(value).filter(([k]) => !fields.includes(k)).map(([k, v]) => [k, without(v, fields)])) : value;
}

function comparable(raw, fields) {
  try { return without(JSON.parse(raw, (_, v, ctx) => (typeof v === 'number' ? digits(ctx.source) : v)), fields); } catch { return raw.replace(/\r\n/g, '\n').trimEnd(); }
}

/** Runs one side over every case and keeps what it prints in a folder nobody used before. */
function record(base, side, [program, ...args], names, cases) {
  fs.mkdirSync(side);
  return names.filter((name) => {
    const r = spawnSync(program, args, { cwd: base, input: fs.readFileSync(path.join(cases, name)), timeout: LIMIT_MS, maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) return true;
    fs.writeFileSync(path.join(side, name), r.stdout, { flag: 'wx' });
    return false;
  });
}

const outputIn = (dir, name) => { const f = dir && path.join(dir, name); return f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };

/** The outputs of one side: { of(name), ran, lines }. */
function sideOf(base, c, side, names, cases, run) {
  const recorded = text(c[side]) ? inside(base, c[side]) : null;
  if (!c[`${side}Command`]) return { of: (n) => outputIn(recorded, n), lines: [`The ${side} code was not run: this rests on its recorded outputs.`] };
  const fresh = path.join(run, side);
  const failed = record(base, fresh, c[`${side}Command`], names, cases);
  const instead = side === 'old' ? failed.filter((n) => outputIn(recorded, n) !== null) : [];
  return {
    of: (n) => outputIn(instead.includes(n) ? recorded : fresh, n),
    lines: failed.map((n) => `${n}: the ${side} code failed or took over a minute${instead.includes(n) ? ', and its recorded output was used' : ''}`),
  };
}

/** Every recorded file with its fingerprint, so that one a command changed while it ran is seen. */
function recorded(folders) {
  return new Map(folders.filter((dir) => fs.existsSync(dir)).flatMap((dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name)).map((f) => [f, createHash('sha256').update(fs.readFileSync(f)).digest('hex')])));
}

function judge(a, b, fields, by) {
  if (a === null || b === null) return 'missing';
  if (isDeepStrictEqual(comparable(a, fields), comparable(b, fields))) return a.trim() ? 'same' : 'empty';
  return by ? 'accepted' : 'different';
}

function main([file, flag, on = new Date().toISOString().slice(0, 10), ...rest]) {
  if (!file || rest.length || (flag && flag !== '--on') || !realDay(on)) { console.error('usage: compare-behaviour.mjs <comparison.json> [--on YYYY-MM-DD]'); return 2; }
  const c = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const wrong = shape(c, on);
  if (wrong.length) return unread(wrong);
  const base = fs.realpathSync(path.dirname(path.resolve(file)));
  const cases = inside(base, c.cases);
  const folders = [cases, ...['old', 'new'].filter((s) => text(c[s])).map((s) => inside(base, c[s]))];
  if (new Set(folders).size < folders.length) return unread(['cases, old and new must be different folders']);
  const entries = fs.readdirSync(cases, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
  const names = entries.filter((e) => e.isFile()).map((e) => e.name).sort();
  const skipped = entries.filter((e) => !e.isFile()).map((e) => `${e.name} in the cases is a folder or a link, and was not run`);
  if (!names.length) return unread(['no input is recorded']);
  const before = recorded(folders);
  const run = c.oldCommand || c.newCommand ? fs.mkdtempSync(path.join(base, 'comparison-run-')) : null;
  const [old, now] = ['old', 'new'].map((side) => sideOf(base, c, side, names, cases, run));
  for (const s of [...old.lines, ...now.lines]) console.log(oneLine(s));
  if (run) console.log(oneLine(`outputs of this run: ${path.basename(run)}`));
  const after = recorded(folders);
  const touched = [...new Set([...before.keys(), ...after.keys()])].filter((f) => before.get(f) !== after.get(f)).map((f) => `a command changed ${path.relative(base, f)} while it ran, so the recording can no longer be trusted: take it back from your copy`);
  if (touched.length) return unread(touched);
  if (names.every((n) => old.of(n) === null)) return unread(['there is no output of the old code, recorded or run']);
  const fields = (c.exclude ?? []).map((x) => x.field);
  const accepted = c.accepted ?? [];
  const judged = names.map((name) => { const by = accepted.find((x) => x.case === name); return { name, by, state: judge(old.of(name), now.of(name), fields, by) }; });
  for (const { name, state, by } of judged.filter((x) => x.state !== 'same')) console.log(oneLine(state === 'accepted' ? `${name}: accepted by ${by.by} on ${by.on}: ${by.reason}` : `${name}: ${state === 'empty' ? 'both printed nothing' : state}`));
  for (const x of c.exclude ?? []) console.log(oneLine(`left out: ${x.field}: ${x.reason}`));
  for (const x of accepted.filter((a) => !judged.some((j) => j.by === a && j.state === 'accepted'))) console.log(oneLine(`note: ${x.case} is accepted as different, and it is not`));
  const count = (state) => judged.filter((j) => j.state === state).length;
  console.log(`${names.length} cases: ${count('same')} same, ${count('accepted')} accepted, ${count('different')} different, ${count('missing')} missing${count('empty') ? `, ${count('empty')} with no output on either side` : ''}`);
  if (count('empty') === names.length) return unread(['neither side printed anything, so nothing was compared']);
  if (skipped.length) return unread(skipped);
  return count('different') + count('missing') ? 1 : 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread([e.code ? `a file or folder cannot be read (${e.code})` : e instanceof SyntaxError ? 'the file is not JSON' : e.message]); }
