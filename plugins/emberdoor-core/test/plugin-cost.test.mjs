/**
 * The cost of each plugin in the two terms Claude Code shows for a plugin of its marketplace, "every turn"
 * and "when invoked" (REQ-MKT-006). The figures are read by scripts/measure-plugin-cost.mjs and kept in one
 * file; the page and the README may only repeat them. No test starts Claude Code.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLAUDE_CODE_COUNTS, eagerSurface, gapLines } from '../lib/eager-surface.mjs';
import { measureOverhead, renderOverhead } from '../lib/token-overhead.mjs';
import { DATA_REL, invokedRange, measureAll, parseDetails, totals } from '../../../scripts/lib/plugin-cost.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
const number = (text) => Number(text.replace(/[.,]/g, ''));

/** As Claude Code 2.1.358 printed it on 2026-12-31, cut to three components. */
const PRINTED = `Emberdoor Legal (emberdoor-legal) 0.3.10
  Description: Compliance engine. Always-on: ~9 tok

Projected token cost
  Always-on:   ~2,583 tok   added to every session

Per-component (rounded)
  component                         always-on  on-invoke
  privacy-review                         ~170      ~2.7k
  keep-contracts                         < 20       ~970
  accessibility-compliance-analyst       ~220        ~3k

  On-invoke cost is paid each time a skill or agent fires.
  Token counts are estimates and may differ from actual usage.
`;

describe('reading `claude plugin details`', () => {
  test('the every-turn figure and each part when invoked', () => {
    assert.deepEqual(parseDetails(PRINTED), { everyTurn: 2583, whenInvoked: { 'privacy-review': 2700, 'keep-contracts': 970, 'accessibility-compliance-analyst': 3000 } });
    assert.deepEqual(parseDetails(PRINTED.replaceAll('\n', '\r\n')).everyTurn, 2583);
  });
  for (const [what, text] of [
    ['nothing', ''],
    ['no cost section', PRINTED.split('Projected')[0]],
    ['no parts', PRINTED.replace(/^ {2}(privacy|keep|access).*\n/gm, '')],
    ['a part whose figure is not one', PRINTED.replace('~970', 'n/a')],
  ]) test(`${what}: a reason, never a zero`, () => assert.match(parseDetails(text).reason, /\w/));
});

describe('measuring every plugin', () => {
  const plugins = [{ name: 'a', root: '/x/a' }, { name: 'b', root: '/x/b' }];
  test('all of them, or nothing with the reason', () => {
    const ok = measureAll(plugins, { details: () => PRINTED, estimates: { a: 1, b: 2 } });
    assert.deepEqual([Object.keys(ok.plugins), ok.plugins.b.ours], [['a', 'b'], 2]);
    assert.match(measureAll(plugins, { details: (p) => (p.name === 'b' ? '' : PRINTED), estimates: {} }).reason, /^b: /);
    assert.match(measureAll(plugins, { details: () => { throw new Error('not found'); }, estimates: {} }).reason, /^a: not found/);
    assert.match(measureAll([], { details: () => PRINTED, estimates: {} }).reason, /no plugin/);
  });
});

describe('the published figures are those of the last measurement', () => {
  const data = JSON.parse(read(DATA_REL));
  const sum = totals(data);
  const surface = eagerSurface({ pluginsDir: path.join(REPO, 'plugins') });

  test('the file says how, when and with which version, and has every plugin', () => {
    assert.match(data.measuredOn, /^\d{4}-\d\d-\d\d$/);
    assert.match(data.claudeCode, /^\d+\.\d+\.\d+$/);
    assert.deepEqual(Object.keys(data.plugins).sort(), surface.byPlugin.map((p) => p.plugin).sort());
  });
  test('no plugin changed so much since then that it must be measured again', () => {
    for (const p of surface.byPlugin) {
      const then = data.plugins[p.plugin].ours;
      assert.ok(Math.abs(then - p.tokens) <= Math.max(25, p.tokens * 0.05), `${p.plugin}: ${then} when it was measured, ${p.tokens} now. Run node scripts/measure-plugin-cost.mjs --write and copy the figures`);
    }
  });
  test('the commands give the gap between the two estimates as it was measured', () => {
    const gap = (p) => Math.round((p.everyTurn / p.ours - 1) * 100);
    const each = Object.values(data.plugins).map(gap);
    assert.deepEqual(CLAUDE_CODE_COUNTS, { total: gap(sum), low: Math.min(...each), high: Math.max(...each), plugins: each.length, version: data.claudeCode, day: data.measuredOn });
    const said = renderOverhead(measureOverhead(REPO, { pluginsDir: path.join(REPO, 'plugins') }));
    for (const line of gapLines()) assert.ok(said.includes(line), said);
  });
  for (const loc of ['en', 'it']) {
    test(`${loc}: the page repeats the file, row by row`, () => {
      const page = read('site', 'src', 'content', 'docs', loc, 'concepts', 'token-economy.md');
      const rows = [...page.matchAll(/^\| `(emberdoor-[\w-]+)` \| ([\d.,]+) \| ([\d.,]+) (?:to|a) ([\d.,]+) \| ([\d.,]+) \|$/gm)].map((m) => [m[1], ...m.slice(2).map(number)]);
      assert.deepEqual(Object.fromEntries(rows.map(([n, ...r]) => [n, r])), Object.fromEntries(Object.entries(data.plugins).map(([n, p]) => [n, [p.everyTurn, ...invokedRange(p), p.ours]])));
      const last = /^\| \*\*[^|]*\*\* \| \*\*([\d.,]+)\*\* \| ([\d.,]+) (?:to|a) ([\d.,]+) \| \*\*([\d.,]+)\*\* \|$/m.exec(page);
      assert.deepEqual(last.slice(1, 5).map(number), [sum.everyTurn, ...sum.invoked, sum.ours]);
      assert.ok(page.includes(data.claudeCode) && page.includes(data.measuredOn));
    });
    test(`${loc}: the samples of the command carry the gap, and no page calls our estimate a bound`, () => {
      for (const file of [['start', 'quickstart.mdx'], ['concepts', 'token-economy.md']]) {
        const page = read('site', 'src', 'content', 'docs', loc, ...file);
        for (const line of gapLines()) assert.ok(page.includes(line), `${file.at(-1)}: ${line}`);
        assert.doesNotMatch(page, /upper bound|would add at most|limite superiore/);
      }
      assert.ok(read('site', 'src', 'content', 'docs', loc, 'start', 'quickstart.mdx').includes(`would add ~${sum.ours} tokens`));
    });
    test(`${loc}: the README gives the same two figures`, () => {
      const readme = read(loc === 'en' ? 'README.md' : 'README.it.md');
      const m = /\*\*([\d.,]+) token[^*]*\*\*[^.]*?(?:from|da) ([\d.,]+) (?:to|a) ([\d.,]+)/.exec(readme);
      assert.ok(m, 'the README has a sentence with both figures');
      assert.deepEqual(m.slice(1).map(number), [sum.everyTurn, ...sum.invoked]);
      assert.ok(readme.includes(data.claudeCode) && readme.includes(data.measuredOn));
    });
  }
});
