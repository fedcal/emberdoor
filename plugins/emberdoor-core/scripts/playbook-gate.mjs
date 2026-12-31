#!/usr/bin/env node
/**
 * playbook-gate.mjs <plan.json> <wave>: reports what the artifacts say of the gate that the plan gives that wave. It decides
 * nothing: whoever runs the waves reads it, and a line that starts with `question` goes to the person.
 * 0 every key passes, 1 one fails, 2 none fails and one could not be measured, or the plan cannot be read. Each key leaves one
 * check-result.v1 in the folder of the check results. In a wave of an engagement the keys that failed are also kept beside it.
 * A line that starts with `note` is said once for each plan and changes no answer: a register whose plugin is off was not checked.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { loadSchema, paths, projectRoot, validate } from '../lib/emberdoor.mjs';
import { keepGate } from '../lib/engagement-gates.mjs';
import { keepResult } from '../lib/engagement-results.mjs';
import { evaluateGate, uncheckedNotes } from '../lib/playbook-gates.mjs';
import { readText } from '../lib/read-whole.mjs';
import { clean } from '../lib/register-values.mjs';
import { safeWrite } from '../lib/safe-write.mjs';

const [file, wave] = process.argv.slice(2);
const stop = (text) => { console.error(text); process.exit(2); };
if (!file || !wave) stop('usage: playbook-gate.mjs <plan.json> <wave>');
let plan;
try { plan = JSON.parse(readText(path.resolve(file)).replace(/^\uFEFF/, '')); } catch { stop('could not measure: the plan cannot be read'); }
if (validate(loadSchema(plan?.schema === 'plan.v2' ? 'plan.v2' : 'plan.v1').schema, plan).length) stop('could not measure: the plan is not a valid plan');
const found = plan.waves.find((w) => w.id === wave);
if (!found) stop(`could not measure: the plan has no wave ${clean(wave)}`);
/** Is this the first wave of the plan that says it? A plan is its file and its goal. When that cannot be kept, it is said again. */
function firstTime(note) {
  const id = crypto.createHash('sha256').update(JSON.stringify([path.resolve(file), plan.goal, note])).digest('hex').slice(0, 16);
  const told = path.join(paths(root).scratch, 'gate-notes', `${id}.told`);
  try {
    if (fs.existsSync(told)) return false;
    safeWrite(root, told, `${note}\n`);
  } catch { /* said twice is better than never */ }
  return true;
}
const since = new Date();
const root = projectRoot(process.cwd());
const rows = evaluateGate(root, found.gate, wave);
if (!rows.length) stop(`could not measure: the wave ${clean(wave)} has an empty gate, so nothing decides when it is done`);
const CODE = { pass: 0, fail: 1, 'could-not-measure': 2, question: 2 };
for (const r of rows) keepResult(root, { name: `gate-${wave}-${r.key}`, target: 'scripts/playbook-gate.mjs', args: [file, wave], code: CODE[r.state], said: `${r.state} ${r.key}: ${r.why}`, since });
keepGate(root, wave, rows);
for (const r of rows) console.log(clean(`${r.state}  ${r.key}: ${r.why}`));
for (const note of uncheckedNotes(root).filter(firstTime)) console.log(clean(`note  ${note}`));
process.exitCode = rows.some((r) => r.state === 'fail') ? 1 : rows.some((r) => CODE[r.state] === 2) ? 2 : 0;
