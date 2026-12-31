/** M112, REQ-CONS-IND-008: the state of a record comes from one closed list with no verdict in it. */
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROLLUPS, STATES } from '../lib/evidence-index.mjs';
import { askHook, ROOT } from './shell-gate-fixture.mjs';

const FILE = '.emberdoor/industry/index.json';
const at = (file) => path.join(ROOT, file);
const write = (file, content) => askHook('guard-write.mjs', { tool_name: 'Write', tool_input: { file_path: at(file), content } }, ROOT);
const edit = (file, change) => askHook('guard-write.mjs', { tool_name: 'Edit', tool_input: { file_path: at(file), ...change } }, ROOT);
const shell = (command, tool = 'Bash') => askHook('guard-bash.mjs', { tool_name: tool, tool_input: { command } }, ROOT);
const asked = (said) => /"permissionDecision":"ask"/.test(said) && said.includes('gate `record-state`:');
const wrong = async (list, call, want) => { const out = []; for (const x of list) { const said = await call(x); if (asked(said) !== want) out.push([x, said]); } return out; };

describe('a verdict as the state of a record', () => {
  test('is asked about, and the question names the field and the allowed values', async () => {
    const said = await write(FILE, '{"state": "compliant"}');
    assert.ok(asked(said), said);
    assert.match(said, /`state`/);
    for (const value of STATES) assert.ok(said.includes(value), value);
    const rollup = await write(FILE, '{"rollup":"approved"}');
    for (const value of ROLLUPS) assert.ok(rollup.includes(value), value);
  });

  test('is found at any depth, in any spelling JSON allows, beside a good one and in a text that is not JSON', async () => {
    assert.deepEqual(await wrong(['{"rows":[{"state":"present"},{"a":{"state":"certified"}}]}', '{"st\\u0061te":"approved"}', '{"state":"compliant","state":"present"}',
      '{"state":true}', '{"state":"Present"}', '{"state": "compliant"', '\uFEFF{"state":"pass"}'], (text) => write(FILE, text), true), []);
    assert.ok(asked(await write('.emberdoor/industry/health/a.json', '{"state":"pass"}')));
  });

  test('an Edit is judged by the file it leaves', async () => {
    fs.mkdirSync(path.dirname(at(FILE)), { recursive: true });
    fs.writeFileSync(at(FILE), '{"state": "present", "note": "a"}');
    assert.ok(asked(await edit(FILE, { old_string: 'present', new_string: 'compliant' })));
    assert.equal(asked(await edit(FILE, { old_string: '"a"', new_string: '"compliant"' })), false);
    fs.rmSync(at(FILE));
  });

  test('is asked about in what a shell command writes inline', async () => {
    assert.deepEqual(await wrong([`echo '{"state":"compliant"}' > ${FILE}`, `cat > ${FILE} <<'E'\n{"rollup": "certified"}\nE`, `echo '{"state":"approved"}' | tee ${FILE}`], shell, true), []);
    assert.ok(asked(await shell(`Set-Content -Path ${FILE} -Value '{"state":"compliant"}'`, 'PowerShell')));
  });
});

test('every listed value, other files and other commands pass', async () => {
  assert.deepEqual(await wrong([...STATES.map((s) => JSON.stringify({ rows: [{ state: s }] })), ...ROLLUPS.map((r) => JSON.stringify({ rollup: r })), '{}', '{"note":"compliant"}'], (text) => write(FILE, text), false), []);
  for (const file of ['src/industry/a.json', '.emberdoor/industry/notes.md', '.emberdoor/scratch/a.json']) assert.equal(asked(await write(file, '{"state":"compliant"}')), false, file);
  assert.deepEqual(await wrong([`echo '{"state":"present"}' > ${FILE}`, `cat ${FILE}`, `rm -f ${FILE}`, `echo '{"state":"compliant"}' > docs/a.json`], shell, false), []);
});

test('no value of the two lists, and no state enum of the two schemas, is a verdict', () => {
  const verdict = /complian|certif|approv|valid|safe|pass|conform/i;
  assert.deepEqual([...STATES, ...ROLLUPS].filter((v) => verdict.test(v)), []);
  const schema = JSON.parse(fs.readFileSync(new URL('../schemas/evidence-index.v1.schema.json', import.meta.url), 'utf8'));
  const enums = [];
  const walk = (at, key) => { if (!at || typeof at !== 'object') return; if (Array.isArray(at.enum) && ['state', 'rollup'].includes(key)) enums.push(...at.enum); for (const [k, v] of Object.entries(at)) walk(v, k); };
  walk(schema, '');
  assert.deepEqual([...new Set(enums)].sort(), [...STATES, ...ROLLUPS].sort());
});
