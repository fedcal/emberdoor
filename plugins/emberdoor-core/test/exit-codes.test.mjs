/**
 * How a check ends (AUTHORING.md 1.9): 1 with a finding, also when something was not measured, and the output
 * then says what was not. 2 when nothing was measured, a wrong argument included.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { REPO, cleanUp, each, folder, start } from './helpers/start-script.mjs';

after(cleanUp);
const KERNEL = 'plugins/emberdoor-core/bin/emberdoor.mjs';
const plugin = (name, rest) => `plugins/emberdoor-${name}/${rest}`;

/** The registers a plugin ships, filled with their own examples, the first row without a field it must have. */
function brokenRegisters(name) {
  const dir = path.join(REPO, plugin(name, 'registers'));
  return Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
    const { fields, example } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const field = Object.keys(fields).find((n) => fields[n].required && n !== 'id');
    const rows = example.map((r, i) => (i ? r : Object.fromEntries(Object.entries(r).filter(([n]) => n !== field))));
    return [`.emberdoor/registers/${f}`, { register: f.replace('.json', ''), rows }];
  }));
}
/** No setting is chosen, so each of these has a limit it must ask for. */
const onRegisters = (name, ...scripts) => scripts.map((s) => ({ script: plugin(name, `scripts/${s}.mjs`), files: { '.emberdoor/config.json': {}, ...brokenRegisters(name) }, args: ['--root', '.'] }));

const week = { week: 1, start: '2026-12-28', end: '2027-01-03', opening: '1.00', receipts: '0.00', payments: '0.00', closing: '2.00', items: [] };
const inRoom = (id, file) => ({ id, state: 'in-room', document: { path: file } });
const holding = { schema: 'handoff.v2', from: 'emberdoor-core:runbook-author', to: ['user'], taskId: 't', status: 'awaiting-reply', summary: 's', requestedAction: 'Which budget?', artifacts: [] };

/** Each has one finding and one thing nobody could measure. */
const BOTH = [
  ...onRegisters('accounting', 'check-journal', 'check-invoice-rules', 'check-invoice-statuses', 'check-nexus-facts', 'check-records-chain'),
  ...onRegisters('economics', 'check-cutoff', 'cost-statement-check', 'reconcile-ledger-budget', 'timesheet-check'),
  ...onRegisters('security', 'check-incident', 'triage-vulnerabilities'),
  { script: plugin('economics', 'scripts/cash-forecast-check.mjs'), files: { 'f.json': { format: 'cash-forecast.1', currency: 'EUR', decimals: 2, weeks: [week], bank: {} } }, args: ['f.json', '--root', '.'] },
  { script: plugin('security', 'scripts/check-ir-runbook.mjs'), files: { 'a.md': '# Steps\n\n1. Reinstall the server.\n' }, args: ['a.md', 'gone.md'] },
  { script: plugin('deals', 'scripts/index-data-room.mjs'), files: { 'a.txt': 'a', '.emberdoor/registers/data-room.json': { register: 'data-room', rows: [inRoom('a', 'a.txt'), inRoom('b', 'gone.txt')] } }, args: ['--check'], says: /gone\.txt cannot be read/ },
  { script: plugin('business', 'scripts/fleet-lint.mjs'), files: { 'agents/a.md': '---\nname: other\ndescription: x\n---\nbody\n' }, args: ['agents', 'gone'], says: /gone.*could-not-measure/ },
  { script: plugin('procurement', 'scripts/vendor-score.mjs'), files: { '.emberdoor/config.json': {}, '.emberdoor/registers/vendors.json': { register: 'vendors', rows: [{ id: 'v1', name: 'Example', category: 'c', state: 'active' }] }, 's.csv': 'vendor,amount,currency\nOther,10.00,EUR\nExample,1.500,EUR\n' }, args: ['--spend', 's.csv', '--root', '.'] },
  { script: KERNEL, name: 'register check, two registers', files: { '.emberdoor/config.json': {}, ...Object.fromEntries(Object.entries(brokenRegisters('tax')).slice(0, 1)), '.emberdoor/registers/Other.json': '{' }, args: ['register', 'check'] },
  { script: KERNEL, name: 'notice check', files: { '.emberdoor/config.json': {}, 'a.md': 'This contract was reviewed by our lawyer and is legally valid.\n' }, args: ['notice', 'check', 'a.md', 'gone.md', '--acts', 'legal-advice'] },
  { script: KERNEL, name: 'decisions', files: { '.emberdoor/config.json': {}, '.emberdoor/blackboard/w/a.json': holding, '.emberdoor/blackboard/w/b.json': '{' }, args: ['decisions'] },
];

test('with a finding the code is 1, and what was not measured is named', async () => {
  const bad = [];
  await each(BOTH, async ({ script, name = script, files, args, says = /could not measure|not measured|could-not-measure/i }) => {
    const r = await start(script, args, folder(files));
    if (r.code !== 1 || !says.test(r.text)) bad.push(`${name}: exit ${r.code}\n${r.text.slice(0, 700)}`);
  });
  assert.deepEqual(bad.sort(), []);
});

const NOTHING = [
  [KERNEL, 'validate'], [KERNEL, 'validate', 'no-such.v1', 'a.json'], [KERNEL, 'models', 'audit', '--no-such'], [KERNEL, 'models'],
  [KERNEL, 'models', 'audit', '--today', 'soon'],
  [plugin('economics', 'skills/ai-spend-report/scripts/aggregate-events.mjs'), '--root', '.', '--since', 'soon'],
  [plugin('dev', 'skills/find-existing-code/scripts/find-existing.mjs'), 'a the of'],
  [plugin('quality', 'skills/perf-budget/scripts/perf-probe.mjs')],
  [plugin('deals', 'scripts/index-data-room.mjs'), '--check'],
];
test('with nothing measured the code is 2, also for a wrong argument', async () => {
  const bad = [];
  await each(NOTHING, async ([script, ...args]) => {
    const r = await start(script, args, folder({ '.emberdoor/config.json': {}, '.emberdoor/metrics/events.jsonl': '{"ts":"2026-12-01T00:00:00Z","kind":"usage"}\n', '.emberdoor/registers/data-room.json': { register: 'data-room', rows: [inRoom('b', 'gone.txt')] } }));
    if (r.code !== 2 || !r.text.trim()) bad.push(`${script} ${args.join(' ')}: exit ${r.code} ${r.text.slice(0, 300)}`);
  });
  assert.deepEqual(bad.sort(), []);
});
