#!/usr/bin/env node
// Emberdoor: does the command of a decision fail when the code stops following it?
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node prove-rule.mjs <adr.md> --break <file> --line "<code that breaks the rule>" [--root .] [--timeout 60]
//        node prove-rule.mjs <adr.md> --check       is the proof in the record?
//
// It takes the first command under the heading "Fitness function" of the record, copies the files that git lists into a
// temporary folder, runs the command there, adds the line to the file and runs it again. Your files are not touched.
// It prints the block to paste under the command. It runs a command of your own record: read the record first.
//
// Exit codes: 0 the command passes, then fails (or: the proof is in the record); 1 it does not, or a part of the record is
// missing; 2 nothing could be run.

import { appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { exitWith, listFiles, parseOptions, rootProblem } from '../../find-existing-code/scripts/sources.mjs';

const SHOWN = 6;
const section = (md, heading) => { const m = new RegExp(`^(#{2,4})\\s+[^\\n]*${heading}[^\\n]*$`, 'im').exec(md); if (!m) return null; const rest = md.slice(m.index + m[0].length); const end = new RegExp(`^#{1,${m[1].length}}\\s`, 'm').exec(rest); return end ? rest.slice(0, end.index) : rest; };

export function readRecord(md) {
  const fitness = section(md, 'fitness function');
  const command = fitness && /```(?:bash|sh|shell|console)?\n([\s\S]*?)```/.exec(fitness)?.[1].trim();
  const missing = [['forces|drivers|context', 'the forces'], ['options', 'the options'], ['consequences|given up|trade-?offs?', 'what was given up']].filter(([h]) => !section(md, `(?:${h})`)?.trim()).map(([, what]) => what);
  return { command: command || null, missing, proof: /seen to fail:?[\s\S]*?exit(?: code)?\s*[1-9]/i.test(fitness ?? '') };
}

function copyOf(root) {
  const to = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-rule-'));
  for (const f of listFiles(root).files) {
    const from = path.join(root, f);
    if (!existsSync(from) || !lstatSync(from).isFile()) continue;
    mkdirSync(path.dirname(path.join(to, f)), { recursive: true });
    cpSync(from, path.join(to, f));
  }
  if (existsSync(path.join(root, 'node_modules'))) symlinkSync(path.resolve(root, 'node_modules'), path.join(to, 'node_modules'), 'junction');
  return to;
}

function run(command, cwd, seconds) {
  const r = spawnSync(command, { cwd, shell: true, encoding: 'utf8', timeout: seconds * 1000, maxBuffer: 16 * 1024 * 1024 });
  if (r.error || r.status === null) throw new Error(`the command did not end: ${r.error?.message ?? r.signal}`);
  // 126 and 127 are a shell that could not run it, 9009 the same on Windows: that is no rule that failed.
  if ([126, 127, 9009].includes(r.status)) throw new Error(`the command could not be run: ${(r.stderr || r.stdout).trim().split('\n')[0]}`);
  return { code: r.status, text: `${r.stdout}${r.stderr}`.replaceAll(cwd, '.').trim() };
}

export function prove(root, command, { file, line, seconds }) {
  const to = copyOf(root);
  try {
    const target = path.resolve(to, file);
    if (!target.startsWith(to + path.sep) || !existsSync(target)) throw new Error(`${file} is not a file that git lists here`);
    const before = run(command, to, seconds);
    if (before.code !== 0) return { before, after: null };
    appendFileSync(target, `\n${line}\n`);
    return { before, after: run(command, to, seconds) };
  } finally { rmSync(to, { recursive: true, force: true }); }
}

export function main(argv, out = console.log, err = console.error) {
  let o; let record;
  try {
    o = parseOptions(argv, { values: { root: '.', break: '', line: '', timeout: 60 }, flags: ['check'] });
    if (o.rest.length !== 1 || (!o.check && (!o.break || !o.line))) throw new Error('usage: prove-rule.mjs <adr.md> --break <file> --line "<code>" | <adr.md> --check');
    if (!(o.timeout > 0)) throw new Error('--timeout is a number of seconds');
    if (rootProblem(o.root)) throw new Error(rootProblem(o.root));
    record = readRecord(readFileSync(o.rest[0], 'utf8').replace(/\r\n/g, '\n'));
  } catch (e) { err(e.message); return 2; }
  const problems = [...record.missing.map((m) => `the record does not say ${m}`), ...(record.command ? [] : ['the record has no command under "Fitness function"'])];
  if (o.check && record.command && !record.proof) problems.push('nobody wrote that the command was seen to fail: run this script without --check and paste what it prints');
  if (problems.length || o.check) { problems.forEach((p) => out(`FINDING  ${p}`)); if (!problems.length) out('The record has its forces, options, price, command and the failure that was seen.'); return problems.length ? 1 : 0; }
  let r;
  try { r = prove(o.root, record.command, { file: o.break, line: o.line, seconds: o.timeout }); } catch (e) { err(`not measured: ${e.message}`); return 2; }
  if (!r.after) { out(`FINDING  the code does not follow the rule today: exit ${r.before.code}\n${r.before.text.split('\n').slice(0, SHOWN).join('\n')}`); return 1; }
  if (r.after.code === 0) { out(`FINDING  the command still passes with the rule broken in ${o.break}: it does not guard the decision`); return 1; }
  out(`Seen to fail, with this line added to ${o.break}:\n\n    ${o.line}\n\nexit ${r.after.code}\n${r.after.text.split('\n').slice(0, SHOWN).map((l) => `    ${l}`).join('\n')}`);
  return 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
