#!/usr/bin/env node
// The statement of applicability of ISO/IEC 27001, from .emberdoor/ims/soa (json or csv).
//
//   node soa-build.mjs --check [--root <project>] [--json]     is every control of Annex A decided, and every one left out explained?
//   node soa-build.mjs [--root <project>]                      print it as a document
//
// Emberdoor does not hold the whole list of Annex A, because the text is sold. The project writes the numbers, from its own
// copy, in .emberdoor/ims/annex-controls. Without that list nobody can say that none is missing, and the answer is 2.
// Exit 0 no gap; 1 a control is missing, or left out without a reason; 2 not measured. 2 wins over 1.
import { runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { exitOf } from '../lib/flow-state.mjs';
import { open } from '../lib/readiness-command.mjs';
import { soaDocument, soaState } from '../lib/soa.mjs';
import { print } from '../lib/state-report.mjs';
import { wrongDocument } from '../lib/wording.mjs';

const BOUNDARY = 'this says that each control was decided by somebody. It does not say that the decision is right, or that a control works.';

export async function run(argv) {
  const { args, project } = await open(argv, { flags: ['--check'] });
  const { state, rows } = soaState(project);
  if (args.check || args.json) return print([{ id: 'soa', title: 'Statement of applicability', ...state }], { json: args.json, project, boundary: BOUNDARY });
  const text = soaDocument(rows);
  const wrong = wrongDocument('the statement', text);
  if (wrong.length) { console.error(wrong.join('\n')); return 1; }
  console.log(text);
  for (const w of state.why) console.error(w);
  return exitOf([state]);
}

if (startedDirectly(import.meta.url)) runCommand(run);
