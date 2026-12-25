// M152 · a cost is shown before it is made, and has a limit: REQ-DELIV-066.
// No model is started here: `claude` is a script of this file, given as an explicit command.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { readPrice, startModel, confirmPaidCi } from '../lib/spend.mjs';
import { cleanTemps, project, tenant, tempDir, MARKER_TOKEN } from './fixtures/project.mjs';
import { kernel } from './fixtures/kernel.mjs';

after(cleanTemps);

const MODEL = 'example-model';
const priced = { currency: 'EUR', source: 'https://example.com/prices', asOf: '2026-12-01', models: { [MODEL]: { inputPerMTok: 2, outputPerMTok: 10 } } };

function setup({ limit, prices, answer } = {}) {
  const dir = project();
  if (prices) {
    fs.mkdirSync(path.join(dir, '.emberdoor', 'economics'));
    fs.writeFileSync(path.join(dir, '.emberdoor', 'economics', 'pricing.json'), JSON.stringify(prices));
  }
  const seen = path.join(tempDir(), 'seen.json');
  const script = path.join(tempDir(), 'fake-claude.mjs');
  fs.writeFileSync(script, `import fs from 'node:fs';
fs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ args: process.argv.slice(2), token: process.env.FORGE_READ_TOKEN ?? null }));
`);
  const printed = [];
  const asked = [];
  const t = tenant((x) => { x.limits = limit === undefined ? {} : { modelUsdPerRun: limit }; });
  return {
    printed: () => printed.join('\n'),
    asked,
    started: () => (fs.existsSync(seen) ? JSON.parse(fs.readFileSync(seen, 'utf8')) : null),
    go: () => startModel({
      root: dir, kernel, tenant: t, what: 'describe one task', model: MODEL, prompt: 'hello "world" & more',
      confirm: answer === undefined ? null : async (q) => { asked.push(q); return answer; },
      out: (s) => printed.push(s),
      env: { ...process.env, FORGE_READ_TOKEN: MARKER_TOKEN },
      claude: { command: process.execPath, before: [script] },
    }),
  };
}

describe('a run with nobody to ask', () => {
  test('without a limit it stops with exit 1 and starts nothing', async () => {
    const s = setup();
    assert.equal((await s.go()).exitCode, 1);
    assert.equal(s.started(), null);
    assert.match(s.printed(), /limits\.modelUsdPerRun/);
  });

  test('with a limit it passes it to Claude Code, and says it is an estimate and not the bill', async () => {
    const s = setup({ limit: 1.5 });
    assert.equal((await s.go()).exitCode, 0);
    const { args } = s.started();
    assert.equal(args[args.indexOf('--max-budget-usd') + 1], '1.5');
    assert.ok(args.includes('hello "world" & more'));
    assert.match(s.printed(), /estimate and not the bill/);
  });

  test('it adds nothing that widens a permission, and hands over no credential of the tenant file', async () => {
    const s = setup({ limit: 1 });
    await s.go();
    const { args, token } = s.started();
    assert.deepEqual(args.filter((a) => a.startsWith('-')), ['-p', '--model', '--max-budget-usd']);
    assert.equal(token, null);
  });
});

describe('a run with a person', () => {
  test('shows what will be used before it asks, and a no starts nothing', async () => {
    const s = setup({ limit: 1, answer: false });
    assert.equal((await s.go()).exitCode, 1);
    assert.equal(s.started(), null);
    assert.equal(s.asked.length, 1);
    assert.match(s.printed(), /describe one task/);
  });
  test('a yes starts it', async () => {
    const s = setup({ answer: true });
    assert.equal((await s.go()).exitCode, 0);
    assert.ok(!s.started().args.includes('--max-budget-usd'));
    assert.match(s.printed(), /No limit/);
  });
});

describe('the price', () => {
  test('comes from the user\'s file, with its date and its source', async () => {
    const s = setup({ limit: 1, prices: priced });
    await s.go();
    assert.match(s.printed(), /2 EUR.*10 EUR/);
    assert.match(s.printed(), /2026-12-01/);
  });
  test('is unknown without a file, for another model, with zeros, or with a file that cannot be read', async () => {
    const zero = { ...priced, models: { [MODEL]: { inputPerMTok: 0, outputPerMTok: 0 } } };
    for (const prices of [undefined, { ...priced, models: {} }, zero, { ...priced, asOf: '<<TBC>>' }, 'text']) {
      const s = setup({ limit: 1, prices });
      await s.go();
      assert.match(s.printed(), /price unknown/, JSON.stringify(prices));
    }
    assert.equal(readPrice(project(), MODEL), null);
  });
});

test('paid CI time: a person says yes, and with nobody to ask only the tenant file can', async () => {
  const lines = [];
  const ask = (limits, confirm) => confirmPaidCi({ tenant: { ...tenant(), limits }, what: 'one release run', confirm, out: (s) => lines.push(s) });
  assert.equal((await ask({ confirmPaidCi: true }, null)).exitCode, 1);
  assert.equal((await ask(undefined, null)).exitCode, 1);
  assert.equal((await ask({ confirmPaidCi: false }, null)).exitCode, 0);
  assert.equal((await ask({ confirmPaidCi: true }, async () => true)).exitCode, 0);
  assert.equal((await ask({ confirmPaidCi: true }, async () => false)).exitCode, 1);
  assert.match(lines.join('\n'), /one release run[\s\S]*price unknown/);
});
