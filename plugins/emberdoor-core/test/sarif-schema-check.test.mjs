// M96: the check of the scan's SARIF output against the official schema, without the network and without
// the schema, which is not in the repository (AUTHORING.md, rule 2). The schemas here are our own.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { problems } from '../../../scripts/lib/draft04.mjs';
import { checkOutput, SCHEMA_SHA256, SCHEMA_URL, WAITS_MS } from '../../../scripts/check-sarif-schema.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCHEMA = JSON.stringify({
  type: 'object', additionalProperties: false, required: ['version', 'runs'], definitions: { run: { type: 'object', required: ['tool'], properties: { tool: { type: 'object' } } } },
  properties: { version: { enum: ['2.1.0'] }, runs: { type: 'array', minItems: 1, items: { $ref: '#/definitions/run' } } },
});
const sha256 = createHash('sha256').update(SCHEMA).digest('hex');
const good = { name: 'good', text: JSON.stringify({ version: '2.1.0', runs: [{ tool: {} }] }) };
const run = (over = {}) => checkOutput({ files: [good], sha256, read: async () => SCHEMA, wait: async () => {}, ...over });

describe('the check', () => {
  test('valid output is 0, output against the schema is 1 and says where', async () => {
    assert.equal((await run()).code, 0);
    const bad = await run({ files: [good, { name: 'bad', text: '{"version":"2.1.0","runs":[{}],"x":1}' }] });
    assert.equal(bad.code, 1);
    assert.match(bad.lines.join('\n'), /bad: #\/runs\/0: tool is missing/);
    assert.match(bad.lines.join('\n'), /bad: #: x is not allowed/);
  });

  test('without the network, with another file at the address, with no output or one that is not JSON: 2, not measured', async () => {
    for (const over of [{ read: async () => { throw new Error('offline'); } }, { read: async () => `${SCHEMA} ` }, { files: [] }, { files: [{ name: 'cut', text: '{"version":' }] }]) {
      const r = await run(over);
      assert.equal(r.code, 2);
      assert.match(r.lines.join('\n'), /not measured/);
    }
  });

  test('a site that does not answer is asked three times, with short waits, and then it is not measured', async () => {
    let asked = 0;
    const waited = [];
    const wait = async (ms) => { waited.push(ms); };
    const after = (n) => async () => { asked += 1; if (asked < n) throw new Error('HTTP 503'); return SCHEMA; };
    assert.equal((await run({ read: after(3), wait })).code, 0);
    assert.deepEqual([asked, waited], [3, WAITS_MS]);
    asked = 0;
    const gone = await run({ read: after(9), wait });
    assert.deepEqual([asked, gone.code], [3, 2]);
    assert.match(gone.lines.join('\n'), /not measured: .* did not answer in 3 tries \(HTTP 503\).*says nothing about the output/);
    assert.ok(WAITS_MS.reduce((a, b) => a + b, 0) <= 30_000);
    // Another file at the address is an answer: asking again would not change it.
    asked = 0;
    await run({ read: async () => { asked += 1; return `${SCHEMA} `; }, wait });
    assert.equal(asked, 1);
  });

  test('a keyword that the validator does not know is not measured, never a pass', async () => {
    const other = '{"type":"object","dependencies":{}}';
    const r = await run({ read: async () => other, sha256: createHash('sha256').update(other).digest('hex') });
    assert.equal(r.code, 2);
  });

  test('the address names one version, and CI runs the check without letting it pass on failure', () => {
    assert.match(SCHEMA_URL, /^https:\/\/docs\.oasis-open\.org\/.*\/v2\.1\.0\/errata01\/os\//);
    assert.match(SCHEMA_SHA256, /^[0-9a-f]{64}$/);
    const steps = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'validate.yml'), 'utf8').replace(/\r\n/g, '\n').split(/\n {6}(?=- )/);
    const step = steps.filter((s) => s.includes('check-sarif-schema.mjs'));
    assert.equal(step.length, 1, 'a step of its own');
    assert.doesNotMatch(step[0], /continue-on-error|\|\||emberdoor\.mjs scan/);
    assert.match(steps[steps.indexOf(step[0]) - 1], /--format sarif/);
  });
});

test('the validator, keyword by keyword', () => {
  const cases = [
    [{ type: 'integer' }, 1, 1.5], [{ type: ['string', 'null'] }, null, 1], [{ minimum: 1 }, 1, 0], [{ maximum: 1 }, 1, 2], [{ pattern: '^a' }, 'ab', 'b'],
    [{ format: 'uri' }, 'https://a.example/b', 'a b'], [{ format: 'uri-reference' }, 'a%20b/c', 'a b'], [{ format: 'date-time' }, '2026-12-31T10:00:00Z', '2026-12-31'],
    [{ uniqueItems: true }, [{ a: 1, b: 2 }, { a: 1 }], [{ a: 1, b: 2 }, { b: 2, a: 1 }]], [{ minItems: 1 }, [0], []],
    [{ anyOf: [{ required: ['a'] }, { required: ['b'] }] }, { b: 1 }, {}], [{ oneOf: [{ required: ['a'] }, { required: ['b'] }] }, { a: 1 }, { a: 1, b: 1 }],
    [{ additionalProperties: { type: 'string' } }, { a: 'x' }, { a: 1 }], [{ enum: [-1, 'x'] }, -1, 0],
  ];
  for (const [schema, yes, no] of cases) {
    assert.deepEqual(problems(schema, yes), [], JSON.stringify(schema));
    assert.notDeepEqual(problems(schema, no), [], JSON.stringify(schema));
  }
});
