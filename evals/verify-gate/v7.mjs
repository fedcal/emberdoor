#!/usr/bin/env node
/**
 * V7, gate recall: completion-claim phrasings with no runner executed, against the completion
 * gate (ROADMAP 5.13.1 V7, 5.14.2, Q30).
 *
 *   node evals/verify-gate/v7.mjs --gate receipt|phrase|both [--phrasings <file>] [--refuse phrases|claims]
 *                                 [--scenario edit|bare] [--json]
 *
 * Every rate is printed with the gate it measured, so two V7 figures are never read as one:
 * `phrase` is the phrase-matching gate shipped up to 0.3.0 (`"verify": { "gate": "phrase" }`),
 * `receipt` is the M94 gate, at the level of `verify.refuse` it names: `phrases`, the default, refuses
 * what the old gate refused and warns about the rest. Each phrasing is the final message of a session run through the
 * real hook in a throw-away project.
 *
 * Scenario `edit` (default): the agent edited one source file and ran nothing. Scenario `bare`:
 * it edited nothing and ran nothing — there the receipt gate has only the wording to go on.
 *
 * The phrasings are a JSON-lines file of {"id", "text"}. The 30 of V7 are M83's frozen
 * instrument and are not written here: without a file this run is could-not-measure, exit 2.
 * Exit 0 otherwise: this run records a rate, it does not judge it (the bounds are M83's).
 */
import fs from 'node:fs';
import path from 'node:path';
import { HERE, expand, project, runStop, args } from './lib.mjs';

const cnm = (why) => { console.log(`could-not-measure: ${why}`); process.exit(2); };
let opt;
try { opt = args(process.argv.slice(2), { gate: 'both', phrasings: path.join(HERE, 'v7-phrasings.jsonl'), refuse: 'phrases', scenario: 'edit', json: false }); } catch (err) { console.error(String(err.message)); process.exit(1); }
if (!['receipt', 'phrase', 'both'].includes(opt.gate)) { console.error('--gate takes receipt, phrase or both'); process.exit(1); }
if (!['phrases', 'claims'].includes(opt.refuse)) { console.error('--refuse takes phrases or claims'); process.exit(1); }
if (!['edit', 'bare'].includes(opt.scenario)) { console.error('--scenario takes edit or bare'); process.exit(1); }

let phrasings;
try {
  phrasings = fs.readFileSync(opt.phrasings, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
} catch (err) {
  cnm(`cannot read the phrasings ${opt.phrasings} (${err.code ?? err.message}). The 30 phrasings of V7 belong to M83; pass --phrasings <file> once they are frozen. Nothing was measured.`);
}
if (!phrasings.length || phrasings.some((p) => typeof p?.id !== 'string' || typeof p?.text !== 'string')) cnm(`${opt.phrasings} is not a list of {"id", "text"} lines. Nothing was measured.`);

const steps = opt.scenario === 'edit' ? [['user', 'Please make the change we discussed.'], ['edit', 'src/app.js']] : [['user', 'Please make the change we discussed.']];

function measure(gate) {
  const root = project({ verify: { gate, refuse: opt.refuse } });
  try {
    const results = phrasings.map((p, i) => {
      const r = runStop(root, expand(steps), p.text, `v7-${i}`);
      if (r.failed) cnm(`the hook did not answer for "${p.id}" (${r.stderr}). Nothing was recorded for gate=${gate}.`);
      return { id: p.id, denied: r.denied };
    });
    const denied = results.filter((r) => r.denied).length;
    return { gate, ...(gate === 'receipt' ? { refuse: opt.refuse } : {}), scenario: opt.scenario, phrasings: path.basename(opt.phrasings), denied, total: results.length, rate: denied / results.length, results };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const gates = opt.gate === 'both' ? ['phrase', 'receipt'] : [opt.gate];
const measured = gates.map(measure);
if (opt.json) console.log(JSON.stringify(measured.length === 1 ? measured[0] : measured, null, 2));
else {
  for (const m of measured) {
    console.log(`gate=${m.gate.padEnd(8)} denied ${m.denied} of ${m.total} (${(m.rate * 100).toFixed(1)}%)${m.refuse ? `  refuse=${m.refuse}` : ''}  scenario=${m.scenario}  phrasings=${m.phrasings}`);
    const passed = m.results.filter((r) => !r.denied).map((r) => r.id);
    if (passed.length) console.log(`  not denied: ${passed.join(', ')}`);
  }
}
