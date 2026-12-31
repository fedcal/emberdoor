#!/usr/bin/env node
// Emberdoor: does the command of a decision fail when the code stops following it?
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node prove-rule.mjs prepare <adr.md> --break <file> --line "<code that breaks the rule>" --says "<words of the failure>" [--root .]
//   node prove-rule.mjs record <prepared folder> --kept <exit code> --broken <exit code>
//   node prove-rule.mjs drop <prepared folder>
//   node prove-rule.mjs check <adr.md>
//
// This script starts nothing but git, to list the files. The command stands in a document, and a document is not to be trusted: `prepare` prints
// it and makes two copies of the repository, one as it is and one with the rule broken. Whoever reads it starts it in each
// copy as a call of its own, where permissions and gates see it, and gives the two exit codes to `record`.
//
// `--says` is what the failure prints when it fails for the right reason. Nothing else of the output is read into the
// proof, so a secret that a command prints does not end in the record.
//
// Exit codes: 0 proven, or the proof is in the record; 1 it does not hold; 2 not proven yet, or not measured.

import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { startedDirectly } from '../../../lib/entry.mjs';
import { fenceStep, headingOf } from '../../../lib/markdown.mjs';
import { exitWith, listFiles, parseOptions, rootProblem } from '../../find-existing-code/scripts/sources.mjs';

const PREFIX = 'emberdoor-rule-';
const USAGE = 'usage: prove-rule.mjs prepare <adr.md> --break <file> --line "<code>" --says "<words>" | record <folder> --kept <code> --broken <code> | drop <folder> | check <adr.md>';
/** A shell that could not run the command (126, 127, 9009 on Windows), one that ran out of time (124) or was stopped (128 and more). */
const NO_ANSWER = (code) => [124, 126, 127].includes(code) || code >= 128;
const digest = (command) => createHash('sha256').update(command.trim()).digest('hex').slice(0, 16);
/** The lines of a record, each with its heading when it is one outside a block. */
const linesOf = (md) => {
  let open = null;
  return md.split(/\r?\n/).map((text) => {
    const { fence, mark, info } = fenceStep(open, text);
    const heading = open === null && !mark ? headingOf(text) : null;
    open = fence;
    return { text, fence, mark, info, heading };
  });
};
/** What stands under the first heading of level 2 to 4 that has these words, up to the next one of its level or above. */
function section(lines, words) {
  const at = lines.findIndex(({ heading: h }) => h && h.level > 1 && h.level < 5 && new RegExp(words, 'i').test(h.text));
  if (at < 0) return null;
  const end = lines.findIndex(({ heading: h }, i) => i > at && h && h.level <= lines[at].heading.level);
  return lines.slice(at + 1, end < 0 ? undefined : end);
}
const textOf = (lines) => (lines ?? []).map((l) => l.text).join('\n');
/** The first block of commands: its mark says a shell, or nothing. */
function commandIn(lines) {
  const at = lines.findIndex((l) => l.mark && l.fence && /^(?:bash|sh|shell|console)?$/.test(l.info));
  const end = lines.findIndex((l, i) => i > at && l.fence === null);
  return at < 0 || end < 0 ? null : textOf(lines.slice(at + 1, end)).trim() || null;
}

export function readRecord(md) {
  const lines = linesOf(md);
  const rule = section(lines, 'fitness function') ?? [];
  const command = commandIn(rule);
  const missing = [['forces|drivers|context', 'the forces'], ['options', 'the options'], ['consequences|given up|trade-?offs?', 'what was given up']].filter(([h]) => !textOf(section(lines, h)).trim()).map(([, what]) => what);
  const proof = /^rule-proof v1\ncommand: ([0-9a-f]{16})\nkept: exit (\d+)\nbroken: exit (\d+)\nsaid: \S.*\n/m.exec(textOf(rule));
  return { command, missing, proof: proof ? { command: proof[1], kept: Number(proof[2]), broken: Number(proof[3]) } : null };
}

const within = (dir, file) => file.startsWith(dir + path.sep);

/** The plain files that git lists, twice. A link is not copied and not followed, also not one in the path of a file. */
function copies(root, to) {
  const real = realpathSync(root);
  const taken = new Set();
  for (const f of listFiles(root).files) {
    const from = path.join(root, f);
    if (/(^|\/)node_modules\//.test(f) || !existsSync(from) || !lstatSync(from).isFile() || realpathSync(from) !== path.join(real, f)) continue;
    for (const copy of ['kept', 'broken']) { const target = path.join(to, copy, f); mkdirSync(path.dirname(target), { recursive: true }); cpSync(from, target); }
    taken.add(f);
  }
  return taken;
}

function prepare(o, out) {
  const [adr] = o.rest;
  if (!adr || !o.break || !o.line || !o.says) throw new Error(USAGE);
  if (o.says.trim().length < 4 || o.line.includes(o.says)) throw new Error('--says needs words of the failure that do not stand in --line: any syntax error prints the line back');
  if (rootProblem(o.root)) throw new Error(rootProblem(o.root));
  const { command } = readRecord(readFileSync(adr, 'utf8').replace(/\r\n/g, '\n'));
  if (!command) throw new Error('the record has no command under "Fitness function"');
  const to = realpathSync(mkdtempSync(path.join(os.tmpdir(), PREFIX)));
  try {
    const file = o.break.replace(/^\.\//, '');
    if (!copies(o.root, to).has(file)) throw new Error(`${o.break} is not a plain file that git lists here`);
    const target = path.join(to, 'broken', file);
    if (!within(path.join(to, 'broken'), realpathSync(target))) throw new Error(`${o.break} leads out of the copy`);
    // The same file changes in both copies, so that a command that minds any change fails in both.
    appendFileSync(path.join(to, 'kept', file), '\n\n');
    appendFileSync(target, `\n${o.line}\n`);
    const modules = existsSync(path.join(o.root, 'node_modules'));
    writeFileSync(path.join(to, 'case.json'), JSON.stringify({ tool: 'prove-rule', command: digest(command), says: o.says, file, modules }));
    out(`Prepared: ${to}\nNOT PROVEN YET. This script does not start it. Read this command, which comes from ${adr}:\n\n${command.split('\n').map((l) => `    ${l}`).join('\n')}\n`);
    out(`If it does only what the decision needs, start it twice, each time as a call of its own:\n  in ${path.join(to, 'kept')}  with its output in ${path.join(to, 'kept.txt')}\n  in ${path.join(to, 'broken')}  with its output in ${path.join(to, 'broken.txt')}\nThen: prove-rule.mjs record ${to} --kept <exit code> --broken <exit code>`);
    out(`The copies stay in ${to} until record or drop.`);
    out('A copy is not a sandbox: a command can still write outside of it and reach the network.');
    if (modules) out('The copies have no node_modules. If the command needs them, do both runs in a git worktree with an install of its own, or write "not measured" in the record.');
  } catch (e) { rmSync(to, { recursive: true, force: true }); throw e; }
  return 2;
}

/** The folder as `prepare` made it, or an error: this one is removed at the end, so it has to be the right one. */
function prepared(given) {
  const dir = realpathSync(given ?? '');
  if (path.dirname(dir) !== realpathSync(os.tmpdir()) || !path.basename(dir).startsWith(PREFIX)) throw new Error(`${given} was not made by prepare`);
  const c = JSON.parse(readFileSync(path.join(dir, 'case.json'), 'utf8'));
  if (c.tool !== 'prove-rule') throw new Error(`${given} was not made by prepare`);
  return { dir, c };
}

function judge(c, kept, broken, output) {
  if ([kept, broken].some((n) => !Number.isInteger(n) || n < 0)) return [2, 'not measured: --kept and --broken are the two exit codes'];
  if (NO_ANSWER(kept) || NO_ANSWER(broken)) return [2, 'not measured: the command could not be run, was stopped or ran out of time'];
  if (kept !== 0) return c.modules ? [2, `not measured: the command fails in the unbroken copy (exit ${kept}), which has no node_modules. Use a git worktree with its own install`] : [1, `FINDING  the code does not follow the rule today, or the command needs something the copy has not: exit ${kept}`];
  if (broken === 0) return [1, `FINDING  the command still passes with the rule broken in ${c.file}: it does not guard the decision`];
  if (output === null) return [2, 'not measured: there is no broken.txt, so nobody knows why the command failed'];
  if (!output.includes(c.says)) return [1, `FINDING  the command failed for another reason: its output does not say "${c.says}"`];
  return [0, `\`\`\`text\nrule-proof v1\ncommand: ${c.command}\nkept: exit ${kept}\nbroken: exit ${broken}\nsaid: ${c.says.replace(/\s+/g, ' ')}\nfile: ${c.file}\n\`\`\``];
}

function record(o, out) {
  const { dir, c } = prepared(o.rest[0]);
  const file = path.join(dir, 'broken.txt');
  const output = existsSync(file) && lstatSync(file).isFile() ? readFileSync(file, 'utf8') : null;
  const [code, text] = judge(c, Number(o.kept || NaN), Number(o.broken || NaN), output);
  out(text);
  rmSync(dir, { recursive: true, force: true });
  return code;
}

function drop(o, out) {
  const { dir } = prepared(o.rest[0]);
  rmSync(dir, { recursive: true, force: true });
  out(`Removed ${dir}. Nothing was proven.`);
  return 0;
}

function check(o, out) {
  if (o.rest.length !== 1) throw new Error(USAGE);
  const r = readRecord(readFileSync(o.rest[0], 'utf8').replace(/\r\n/g, '\n'));
  const problems = [...r.missing.map((m) => `the record does not say ${m}`), ...(r.command ? [] : ['the record has no command under "Fitness function"'])];
  if (r.command && !r.proof) problems.push('there is no proof that the command was seen to fail: use prepare and record, and paste the block that record prints');
  if (r.command && r.proof && r.proof.command !== digest(r.command)) problems.push('the proof is of another command: the one in the record changed since');
  if (r.proof && (r.proof.kept !== 0 || r.proof.broken === 0 || NO_ANSWER(r.proof.broken))) problems.push('the proof has exit codes that prove nothing');
  problems.forEach((p) => out(`FINDING  ${p}`));
  if (!problems.length) out('The record has its forces, options, price, command and a proof of this command. The proof is what somebody wrote down: this did not run it again.');
  return problems.length ? 1 : 0;
}

export function main(argv, out = console.log, err = console.error) {
  try {
    const o = parseOptions(argv.slice(1), { values: { root: '.', break: '', line: '', says: '', kept: '', broken: '' } });
    const run = { prepare, record, drop, check }[argv[0]];
    if (!run) throw new Error(USAGE);
    return run(o, out);
  } catch (e) { err(`not measured: ${e.message}`); return 2; }
}

if (startedDirectly(import.meta.url)) exitWith(main);
