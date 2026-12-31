#!/usr/bin/env node
// For each control of the adopted standards: is there a record, a gap, a statement of a person, or an open question?
//
//   node gap-analysis.mjs [--root <project>] [--on YYYY-MM-DD] [--from YYYY-MM-DD] [--markdown] [--json]
//
// The standards are the facts adopts.* of .emberdoor/compliance/profile.json. A standard without a pack is named with
// "no checks". Exit 0 no gap; 1 a gap; 2 something could not be read, nothing was measured, or
// nothing is adopted. 2 wins over 1.
import { runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { gapAnalysis } from '../lib/gap-analysis.mjs';
import { exitOf } from '../lib/flow-state.mjs';
import { open } from '../lib/readiness-command.mjs';
import { gapDocument } from '../lib/readiness.mjs';
import { print } from '../lib/state-report.mjs';

const BOUNDARY = 'this reads records. It does not judge them, and it does not say that a standard is met: that is for an auditor.';

export async function run(argv) {
  const { args, project } = await open(argv, { flags: ['--markdown'] });
  const gaps = gapAnalysis(project);
  if (gaps.why) throw new Error(gaps.why);
  if (!gaps.adopted.length) throw new Error('the project profile adopts no standard, so there is nothing to compare');
  if (args.markdown) { console.log(gapDocument(project, gaps)); return exitOf(gaps.rows); }
  const extra = gaps.bare.map((b) => `${b}: listed, no checks; its evidence lives outside Emberdoor`);
  const code = print(gaps.rows, { json: args.json, project, boundary: BOUNDARY, extra, more: { noChecks: gaps.bare } });
  return gaps.rows.length ? code : 2;
}

if (startedDirectly(import.meta.url)) runCommand(run);
