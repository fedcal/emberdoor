#!/usr/bin/env node
// The statement of applicability of ISO/IEC 27001, from .emberdoor/ims/soa (json or csv).
//
//   node soa-build.mjs --check [--root <project>] [--json]     is every control of Annex A decided, and every one left out explained?
//   node soa-build.mjs [--root <project>]                      print it as a document
//
// Emberdoor does not hold Annex A, because the text is sold. It knows the numbers that a public file of NIST names, which are
// not all. Write those of your own copy in .emberdoor/ims/annex-controls. A number that no public file confirms is asked
// about, always, and is never reported as complete.
// Exit 0 no gap; 1 a control is missing, or left out without a reason; 2 not measured. 2 wins over 1.
import { profileNote } from '../lib/adopted.mjs';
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
  const note = profileNote(project.root);
  const text = `${note ? `**${note}**\n\n` : ''}# Statement of applicability\n\n${soaDocument(rows)}`;
  const wrong = wrongDocument('the statement', text);
  if (wrong.length) { console.error(wrong.join('\n')); return 1; }
  console.log(text);
  for (const w of [...state.why, ...state.ask]) console.error(w);
  return exitOf([state]);
}

if (startedDirectly(import.meta.url)) runCommand(run);
