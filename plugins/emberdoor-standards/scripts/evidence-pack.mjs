#!/usr/bin/env node
// The folder an auditor opens first: five documents, read-only copies of the records, and an index with a SHA-256 for each file.
//
//   node evidence-pack.mjs --out <new folder> [--root <project>] [--on YYYY-MM-DD] [--from YYYY-MM-DD]
//   node evidence-pack.mjs --verify <folder> [--json]          is every file still the one that was indexed?
//
// The records can name people: look at the folder before you send it. Gaps and records that cannot be read do not stop the set, they are written in it.
// Exit 0 done, or nothing changed; 1 a file changed, or a document says what it may not say; 2 it could not be made or read,
// or it was made and something in it was not measured.
import fs from 'node:fs';
import path from 'node:path';
import { readArgs, runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { profileNote } from '../lib/adopted.mjs';
import { exitOf } from '../lib/flow-state.mjs';
import { gapAnalysis } from '../lib/gap-analysis.mjs';
import { open } from '../lib/readiness-command.mjs';
import { documentsOf, recordsOf, writeSet, wrongDocuments, wrongSet } from '../lib/readiness.mjs';
import { soaState } from '../lib/soa.mjs';
import { readJson } from '../lib/standards-catalogue.mjs';

function verify(argv) {
  const args = readArgs(argv, { values: ['--verify'] });
  if (args.problems.length || args.paths.length) throw new Error([...args.problems, ...args.paths.map((p) => `${p} is not expected`)].join('; '));
  const dir = path.resolve(args.verify);
  const { value, why } = readJson(path.join(dir, 'index.json'));
  if (why || !Array.isArray(value?.files) || !value.files.length) throw new Error(why ?? 'index.json lists no file');
  const wrong = wrongSet(dir, value);
  if (args.json) console.log(JSON.stringify({ code: wrong.length ? 1 : 0, files: value.files.length, wrong }, null, 2));
  else console.log(wrong.length ? wrong.join('\n') : `${value.files.length} files, each one as it was indexed`);
  return wrong.length ? 1 : 0;
}

export async function run(argv) {
  if (argv.includes('--verify')) return verify(argv);
  const { args, project } = await open(argv, { values: ['--out'] });
  if (!args.out) throw new Error('--out <new folder> or --verify <folder> is needed');
  const dir = path.resolve(args.out);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`${args.out} is not empty: name a new folder`);
  const gaps = gapAnalysis(project);
  if (gaps.why || !gaps.adopted.length) throw new Error(gaps.why ?? 'the project profile adopts no standard');
  const soa = soaState(project);
  const documents = documentsOf(project, { gaps, soa });
  const wrong = wrongDocuments(documents);
  if (wrong.length) { console.error(wrong.join('\n')); return 1; }
  const { files, refused } = recordsOf(project, [...gaps.rows, soa.state]);
  const index = writeSet(dir, project, { documents, records: files, rows: gaps.rows });
  const note = profileNote(project.root);
  const count = (s) => gaps.rows.filter((r) => r.state === s).length;
  console.log([...(note ? [note] : []), `${index.files.length} files in ${args.out}, ${files.length} of them records`, `Controls: ${gaps.rows.length}, ${count('gap')} with a gap, ${count('undetermined')} with an open question, ${count('could-not-measure')} not measured`, `Statement of applicability: ${soa.state.state}`, 'The records can name people: look at the folder before you send it.', ...refused.map((r) => `not copied: ${r}`)].join('\n'));
  return refused.length || [gaps.rows, [soa.state]].some((part) => exitOf(part) === 2) ? 2 : 0;
}

if (startedDirectly(import.meta.url)) runCommand(run);
