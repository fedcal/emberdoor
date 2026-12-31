/** The rule of the build that keeps this plugin from having a say, and the format written in two places. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { checkRecordOnly } from '../../../scripts/lib/record-only.mjs';
import { EVENTS, FIELDS, OUTCOMES, WAITS } from '../lib/office-event.mjs';
import { dataFolder, PLUGIN } from './helpers.mjs';

const REPO = path.resolve(PLUGIN, '..', '..');
const HOOK = { type: 'command', async: true, command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/a.mjs'] };
function tree(t, { hook = HOOK, event = 'PreToolUse', script = '', imported = '' } = {}) {
  const root = dataFolder(t);
  const dir = path.join(root, 'plugins', 'emberdoor-office');
  for (const folder of ['hooks', 'lib']) fs.mkdirSync(path.join(dir, folder), { recursive: true });
  fs.writeFileSync(path.join(dir, 'hooks', 'hooks.json'), JSON.stringify({ hooks: { [event]: [{ hooks: [hook] }] } }));
  fs.writeFileSync(path.join(dir, 'hooks', 'a.mjs'), `import '../lib/b.mjs';\n${script}\nprocess.exitCode = 0;\n`);
  fs.writeFileSync(path.join(dir, 'lib', 'b.mjs'), imported);
  return root;
}

test('the plugin as it is only records', () => {
  const { hookFiles, ...result } = checkRecordOnly({ root: REPO });
  assert.deepEqual(result, { status: 'clean', errors: [], unmeasured: [] });
  assert.equal(hookFiles, 4, 'the recorder and the three files it imports');
});

test('a hook that could answer, block or wait is refused, also through a file it imports', (t) => {
  assert.equal(checkRecordOnly({ root: tree(t) }).status, 'clean');
  const wrong = [
    { script: 'const permissionDecision = "allow";' }, { script: 'x({ decision: "block" });' }, { script: 'console.log("{}");' },
    { script: 'process.exit(2);' }, { script: 'process.exitCode = code;' }, { imported: 'process.stdout.write("{}");' },
    { hook: { ...HOOK, async: false } }, { hook: { ...HOOK, onFailure: 'block' } }, { hook: { ...HOOK, type: 'prompt' } },
  ];
  for (const one of wrong) assert.equal(checkRecordOnly({ root: tree(t, one) }).status, 'drift', JSON.stringify(one));
  assert.equal(checkRecordOnly({ root: tree(t, { event: 'SessionEnd', hook: { ...HOOK, async: undefined } }) }).status, 'clean');
});

test('a script or a list of hooks that cannot be read is not a pass', (t) => {
  const missing = tree(t, { hook: { ...HOOK, args: ['${CLAUDE_PLUGIN_ROOT}/hooks/none.mjs'] } });
  const broken = tree(t);
  fs.writeFileSync(path.join(broken, 'plugins', 'emberdoor-office', 'hooks', 'hooks.json'), '{');
  for (const root of [missing, broken]) assert.equal(checkRecordOnly({ root }).unmeasured.length, 1);
});

test('the schema and the page say the same fields, events and words as the reader', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'references', 'office-event.schema.json'), 'utf8'));
  const { event, outcome, waiting_for: waiting } = schema.properties;
  assert.deepEqual([Object.keys(schema.properties).sort(), event.enum, outcome.enum, waiting.enum], [[...FIELDS].sort(), [...EVENTS], [...OUTCOMES], [...WAITS]]);
  const page = fs.readFileSync(path.join(PLUGIN, 'references', 'event-format.md'), 'utf8');
  for (const name of [...FIELDS, ...EVENTS, ...OUTCOMES, ...WAITS]) assert.ok(page.includes(`\`${name}\``), name);
});
