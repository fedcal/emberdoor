/** A rule that can never fire is refused, so that a clean check means what it says. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { descriptionProblems } from '../lib/register-description.mjs';
import { registerCommand } from '../lib/registers-cli.mjs';
import { checkRows } from '../lib/registers.mjs';
import { cleanUp, put, temp } from './helpers/decision-project.mjs';
import { after } from 'node:test';

after(cleanUp);
const FIELDS = {
  text: { type: 'text' }, other: { type: 'text' }, num: { type: 'number', max: 9 }, yes: { type: 'boolean' }, day: { type: 'date' }, at: { type: 'time' },
  state: { type: 'choice', values: ['open', 'shut'] }, tags: { type: 'list', of: { type: 'text' } }, proof: { type: 'evidence' }, src: { type: 'source' },
  who: { type: 'person' }, sys: { type: 'ref', to: 'landscape' }, file: { type: 'path' },
};
const SETTINGS = { n: { key: 'a.n', type: 'number', ask: 'n?' }, t: { key: 'a.t', type: 'text', ask: 't?' }, l: { key: 'a.l', type: 'list', ask: 'l?' } };
const make = (rule, more = {}) => ({
  format: 'register.1', id: 'sample', title: 't', purpose: 'p', boundary: 'b', requirements: ['REQ-X'], settings: SETTINGS, example: [{ id: 'x' }],
  fields: Object.fromEntries(Object.entries(FIELDS).map(([k, v]) => [k, { about: k, ...v }])), rules: rule ? [{ id: 'r', why: 'w', ...rule }] : [], ...more,
});
const problems = (rule, more) => descriptionProblems(make(rule, more));
const when = (w) => ({ kind: 'forbid', when: w });
const cmp = (field, is, than, more = {}) => ({ kind: 'compare', field, is, than, ...more });

test('M3: refused', () => {
  for (const rule of [
    when({ tags: 'a' }), when({ yes: 'true' }), when({ num: '5' }), when({ text: 5 }), when({ num: 12 }), when({ day: 'soon' }), when({ at: '2026-01-01' }),
    when({ proof: 'x' }), when({ src: { not: 'x' } }), when({ constructor: 'x' }), when({ text: { past: true } }), when({ who: 'the agent' }), when({ state: { not: ['open', 'gone'] } }),
    cmp('text', '<', { field: 'other' }), cmp('day', '<', { field: 'num' }), cmp('num', '<', 'x'), cmp('day', '<', 'soon'), cmp('day', '=', { field: 'at' }), cmp('tags', '=', 'x'),
    cmp('num', '<', { setting: 't' }), cmp('num', '=', { field: 'num' }), cmp('proof', '!=', { field: 'proof' }), cmp('num', '<', { field: 'constructor' }), cmp('num', '<', { setting: 'constructor' }),
    { kind: 'count', min: 3, max: 2 }, { kind: 'count', min: 0 }, { kind: 'count', max: -1 }, { kind: 'count', max: { setting: 't' } },
    { kind: 'age', field: 'day', unit: 'hours', max: 3 }, { kind: 'age', field: 'at', unit: 'hours', max: { setting: 't' } }, { kind: 'age', field: 'day', unit: 'days', max: -1 }, { kind: 'age', field: 'toString', unit: 'days', max: 1 },
    { kind: 'agree', by: ['text'], fields: ['text'] }, { kind: 'total', field: 'num', is: '=', than: { setting: 'l' } },
    { kind: 'files', field: 'num', match: ['a/*'] }, { kind: 'files', field: 'file', match: ['../a'] }, { kind: 'files', field: 'file', match: { setting: 'n' } },
    { kind: 'covered', field: 'num', register: 'landscape' }, { kind: 'covered', field: 'sys', register: 'other' },
    { kind: 'unique', fields: ['valueOf'] }, { ...when({ state: 'open' }), wen: 1 },
  ]) assert.notDeepEqual(problems(rule), [], JSON.stringify(rule));
  assert.notDeepEqual(problems(null, { example: [null] }), []);
  assert.notDeepEqual(problems(null, { fields: { constructor: { type: 'text', about: 'x' } } }), []);
  assert.notDeepEqual(problems(null, { settings: { constructor: SETTINGS.n } }), []);
  assert.notDeepEqual(problems(null, { fields: { a: { type: 'number', about: 'x', min: 3, max: 2 } } }), []);
});

test('M3: still accepted', () => {
  for (const rule of [
    when({ tags: { filled: false } }), when({ yes: true }), when({ num: [5, 6] }), when({ text: 'x' }), when({ day: '2026-01-01' }), when({ proof: { filled: true } }), when({ at: { past: true } }), when({ who: { not: 'Ada Example' } }),
    cmp('text', '=', { field: 'other' }), cmp('day', '<=', { field: 'at' }), cmp('num', '<', 5), cmp('num', '<=', { setting: 'n' }), cmp('day', '>', '2026-01-01'), cmp('day', '<', { setting: 't' }), cmp('yes', '=', true), cmp('who', '!=', 'Ada Example'),
    { kind: 'count', max: 0 }, { kind: 'count', min: 1, max: 1, by: ['tags'] }, { kind: 'files', field: 'proof', match: { setting: 'l' } }, { kind: 'files', field: 'file', match: ['a/*'] },
    { kind: 'covered', field: 'sys', register: 'landscape', when: { anything: 1 } }, { kind: 'covered', field: 'text', register: 'other' },
  ]) assert.deepEqual(problems(rule), [], JSON.stringify(rule));
});

test('M3: a limit that cannot be compared gives 2, not a pass', () => {
  const d = make(cmp('day', '<', { setting: 't' }));
  const run = (t) => checkRows(d, [{ id: 'a', day: '2026-01-01' }], { on: '2026-12-24', root: temp(), settings: { t } }).code;
  assert.deepEqual([run('2026-02-01'), run('2025-02-01'), run('soon')], [0, 1, 2]);
});

test('a file that must be a file is not a folder', () => {
  const root = temp();
  put(root, 'docs/a.md', 'x');
  const d = make(null, { fields: { f: { type: 'path', about: 'f', file: true } } });
  assert.deepEqual(descriptionProblems(d), []);
  const run = (f) => checkRows(d, [{ id: 'a', f }], { root }).code;
  assert.deepEqual([run('docs/a.md'), run('docs')], [0, 1]);
});

test('two moments written in two zones are one moment', () => {
  const d = make(cmp('at', '=', '2026-12-24T10:00:00+01:00'));
  assert.equal(checkRows(d, [{ id: 'a', at: '2026-12-24T09:00:00Z' }], { root: temp() }).code, 0);
});

test('L9: the example of a spreadsheet can be read back, or the command says to use JSON', () => {
  const plugins = temp();
  const root = temp();
  put(plugins, 'one/.claude-plugin/plugin.json', { name: 'one' });
  const src = { title: 't', url: 'https://example.com', checkedOn: '2026-01-01' };
  const csv = (fields, example) => {
    put(plugins, 'one/registers/sample.json', make(null, { settings: {}, fields, example }));
    const said = [];
    const code = registerCommand(['example', 'sample', '--csv', '--plugins-dir', plugins], { root, out: (s) => said.push(s), errOut: (s) => said.push(s) });
    return { code, text: said.join('\n') };
  };
  const lists = csv({ s: { type: 'list', about: 's', of: { type: 'source' } } }, [{ id: 'x', s: [src] }]);
  assert.equal(lists.code, 2);
  assert.match(lists.text, /JSON/);
  const ok = csv({ a: { type: 'text', about: 'a' }, s: { type: 'source', about: 's' } }, [{ id: 'x', a: '=1+1\rb', s: src }]);
  assert.equal(ok.code, 0);
  assert.match(ok.text, /"'=1\+1\rb"/);
});
