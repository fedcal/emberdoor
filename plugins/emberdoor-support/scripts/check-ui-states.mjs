#!/usr/bin/env node
// Does every screen of a flow have its empty, loading and error states, each implemented by a file?
//
//   node check-ui-states.mjs [--flows ui-flows.json] [--root <project>]
//
// { "screens": [ { "id", "states": { "empty": "<file>", "loading": "<file>", "error": "<file>" },
// "notNeeded": { "empty": "<why>" } } ] }. A screen may declare more states; each needs its file.
import { inProject, json } from '../lib/inputs.mjs';
import { isText, program } from '../lib/report.mjs';

const BOUNDARY = 'Boundary: this proves a file is named for each state and exists. It does not render the screen or judge the state.';
const STATES = ['empty', 'loading', 'error'];

program(import.meta.url, ['flows'], BOUNDARY, (args, out) => {
  const doc = json(args, out, args.flows ?? 'ui-flows.json');
  if (!doc) return;
  if (!Array.isArray(doc.screens) || !doc.screens.length) { out.unmeasured.push('the flow inventory has no "screens"'); return; }
  for (const s of doc.screens) {
    for (const state of STATES) if (!s.states?.[state] && !isText(s.notNeeded?.[state])) out.findings.push(`${s.id}: no ${state} state`);
    for (const [state, file] of Object.entries(s.states ?? {})) if (!inProject(args.root, file)) out.findings.push(`${s.id}: the ${state} state names ${file}, which does not exist`);
  }
  out.lines.push(`${doc.screens.length} screen(s)`);
});
