// M152 · a cost is shown before it is made, and has a limit: REQ-DELIV-066. The `claude` of these tests is a
// script of the test, first on PATH: no model is started and nothing is paid.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/cli.mjs';
import { priceOf } from '../lib/spend.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanEnv, cleanTemps, emberdoor, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';

after(cleanTemps);

/** A `claude` that writes its arguments to a file and spends nothing. */
function fakeClaude(exit = 0) {
  const dir = tempDir('fake-claude-');
  const seen = path.join(dir, 'arguments.json');
  const script = path.join(dir, 'claude.mjs');
  fs.writeFileSync(script, `import fs from 'node:fs';\nlet stdin = '';\ntry { stdin = fs.readFileSync(0, 'utf8'); } catch {}\nfs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ args: process.argv.slice(2), stdin }));\nprocess.exit(${exit});\n`);
  if (process.platform === 'win32') fs.writeFileSync(path.join(dir, 'claude.cmd'), `@"${process.execPath}" "${script}" %*\r\n`);
  else fs.writeFileSync(path.join(dir, 'claude'), `#!/bin/sh\nexec '${process.execPath}' '${script}' "$@"\n`, { mode: 0o755 });
  const PATH = `${dir}${path.delimiter}${process.env.PATH ?? process.env.Path}`;
  return { env: { PATH, Path: PATH }, called: () => (fs.existsSync(seen) ? JSON.parse(fs.readFileSync(seen, 'utf8')) : null) };
}
const limited = (usd) => tenant((t) => { t.limits = { modelUsdPerRun: usd }; });
const MODEL = 'claude-sonnet-5-6';
function withPrices(dir, prices) {
  fs.mkdirSync(path.join(dir, '.emberdoor', 'economics'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.emberdoor', 'economics', 'pricing.json'), JSON.stringify(prices));
  return dir;
}

describe('a headless run', () => {
  test('with no limit prints what it would use, starts nothing and exits 1', () => {
    const claude = fakeClaude();
    const r = emberdoor(project(tenant()), ['start', 'ORD-142'], { env: claude.env });
    assert.equal(r.status, 1, r.all);
    assert.match(r.all, /Claude Code, one run without a person, on item ORD-142/);
    assert.match(r.all, /on your account/i);
    assert.match(r.all, /price unknown/);
    assert.match(r.all, /limits\.modelUsdPerRun/);
    assert.equal(claude.called(), null);
  });

  test('with a limit passes it to the command line, and says that it is an estimate and not the bill', () => {
    const claude = fakeClaude();
    const r = emberdoor(project(limited(2.5)), ['start', 'ORD-142'], { env: claude.env });
    assert.equal(r.status, 0, r.all);
    const { args, stdin } = claude.called();
    assert.equal(args[args.indexOf('--max-budget-usd') + 1], '2.5');
    assert.equal(args.filter((a) => a === '--max-budget-usd').length, 1);
    assert.ok(`${args.join(' ')} ${stdin}`.includes('ORD-142'));
    assert.match(r.all, /estimate/);
    assert.match(r.all, /not the bill/);
  });

  test('that ends badly is exit 1, and a missing program is exit 2', () => {
    const claude = fakeClaude(3);
    assert.equal(emberdoor(project(limited(1)), ['start', 'ORD-142'], { env: claude.env }).status, 1);
    const none = tempDir();
    const r = emberdoorJson(project(limited(1)), ['start', 'ORD-142'], { env: { PATH: none, Path: none } });
    assert.deepEqual([r.status, r.data?.verdict], [2, 'could-not-measure'], r.all);
  });

  test('--json keeps standard output to one document', () => {
    const r = emberdoorJson(project(limited(1)), ['start', 'ORD-142', '--model', MODEL], { env: fakeClaude().env });
    assert.deepEqual([r.status, r.data.verdict, r.data.limitUsd, r.data.item, r.data.model], [0, 'finished', 1, 'ORD-142', MODEL]);
  });

  test('a key or a model that is not one starts nothing', () => {
    const claude = fakeClaude();
    for (const args of [['start'], ['start', '../x'], ['start', 'a;b'], ['start', 'ORD-1', '--model', 'x y']]) {
      assert.equal(emberdoor(project(limited(1)), args, { env: claude.env }).status, 2, args.join(' '));
    }
    assert.equal(claude.called(), null);
  });

  test('a file that cannot be used starts nothing', () => {
    const claude = fakeClaude();
    assert.equal(emberdoor(project(), ['start', 'ORD-142'], { env: claude.env }).status, 2);
    assert.equal(emberdoor(project(tenant((t) => { t.limits = { modelUsdPerRun: -1 }; })), ['start', 'ORD-142'], { env: claude.env }).status, 1);
    assert.equal(claude.called(), null);
  });
});

describe('a person at a terminal', () => {
  async function asked(answer, file = tenant()) {
    const claude = fakeClaude();
    const lines = [];
    const root = project(file);
    const person = { interactive: true, ask: async (question) => { lines.push(question); return answer; } };
    const status = await run(['start', 'ORD-142'], { root, kernel, env: { ...cleanEnv(), ...claude.env }, person, out: (s) => lines.push(s), errOut: (s) => lines.push(s) });
    return { status, text: lines.join('\n'), called: claude.called() };
  }

  test('sees the cost first, and only a yes starts it', async () => {
    for (const no of ['', 'n', 'no', 'later', 'yesterday']) {
      const r = await asked(no);
      assert.deepEqual([r.status, r.called], [1, null], no);
      assert.ok(r.text.indexOf('price unknown') < r.text.indexOf('Start it?'), r.text);
    }
    const yes = await asked('yes');
    assert.equal(yes.status, 0, yes.text);
    assert.ok(yes.called);
    assert.ok(!yes.called.args.includes('--max-budget-usd'), 'no limit was set, and none is invented');
    assert.match(yes.text, /no limit/i);
    assert.equal((await asked('y', limited(4))).called.args.includes('--max-budget-usd'), true);
  });
});

describe('the price comes from the user\'s own file, with its date', () => {
  const prices = { currency: 'EUR', source: 'https://example.com/prices', asOf: '2026-12-01', models: { [MODEL]: { inputPerMTok: 2, outputPerMTok: 9 } } };

  test('known, unknown, zero, no date, and a file that is not JSON', () => {
    const root = withPrices(project(tenant()), prices);
    assert.deepEqual(priceOf(root, MODEL, kernel), { known: true, input: 2, output: 9, currency: 'EUR', asOf: '2026-12-01' });
    assert.equal(priceOf(root, 'claude-opus-5-6', kernel).known, false);
    assert.equal(priceOf(root, null, kernel).known, false, 'the model of the run is not known, so nor is its price');
    for (const edit of [(p) => { p.models[MODEL].inputPerMTok = 0; }, (p) => { p.asOf = '<<TBC>>'; }, (p) => { p.currency = '\u001b[31m'; }]) {
      const other = structuredClone(prices);
      edit(other);
      assert.equal(priceOf(withPrices(project(tenant()), other), MODEL, kernel).known, false);
    }
    const broken = withPrices(project(tenant()), prices);
    fs.writeFileSync(path.join(broken, '.emberdoor', 'economics', 'pricing.json'), '{');
    assert.equal(priceOf(broken, MODEL, kernel).known, false);
  });

  test('is printed before the run', () => {
    const r = emberdoor(withPrices(project(limited(1)), prices), ['start', 'ORD-142', '--model', MODEL], { env: fakeClaude().env });
    assert.match(r.all, /2 EUR per million tokens in, 9 EUR per million out, read on 2026-12-01/);
  });
});
