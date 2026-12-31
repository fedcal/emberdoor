/** The Vue and Nuxt review pack (ROADMAP M104), on what vue-tsc and ESLint really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readRecording, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);
const RECORDED = readRecording('vue');
const BAD = [['high', 'src/PriceList.vue:3', 'TS2540'], ['high', 'src/PriceList.vue:7', 'TS2339'], ['medium', 'src/PriceList.vue:3', 'vue/no-mutating-props'], ['medium', 'src/PriceList.vue:7', 'vue/require-v-for-key']];
const sorted = (findings) => [...findings].sort((a, b) => (a.join() < b.join() ? -1 : 1));

test('what vue-tsc and ESLint report is found where they say, also when tsconfig.json only lists projects', { skip: NO_STAND_IN }, () => {
  for (const name of ['faulty', 'listed']) {
    const r = replay('vue', name);
    assert.deepEqual([r.code, sorted(r.findings), r.unchanged], [1, BAD, true], name);
  }
});

test('a clean project is 0, and the person is told what runs', { skip: NO_STAND_IN }, () => {
  const r = replay('vue', 'clean');
  assert.deepEqual([r.code, r.item('types').status, r.item('eslint').status, r.unchanged], [0, 'clean', 'clean', true]);
  assert.match(r.said, /vue runs code of this project: ESLint loads the configuration file/);
});

test('no component read, or one that cannot be read, is could-not-measure, with the reason', { skip: NO_STAND_IN }, () => {
  const why = {
    'no-component': { types: /read no \.vue file: tsconfig\.json leaves them out/, eslint: /reads no \.vue file/ },
    'no-parser': { eslint: /could not read src\/AppRoot\.vue: Parsing error/ },
    'wrong-config': { types: /TS5024/, eslint: /could not find plugin "no"/ },
    'not-prepared': { types: /\.nuxt\/tsconfig\.app\.json is not there: nuxt prepare writes it|tsconfig\.app\.json is not there: nuxt prepare writes it/ },
    'unknown-option': { types: /could not do its work \(exit 1/ },
    'not-vue': { types: /there is no \.vue file here/, eslint: /there is no \.vue file here/ },
  };
  for (const [name, items] of Object.entries(why)) {
    const r = replay('vue', name);
    assert.deepEqual([r.code, r.unchanged], [2, true], name);
    for (const [id, reason] of Object.entries(items)) {
      assert.equal(r.item(id).status, 'could-not-measure', `${name} ${id}`);
      assert.match(r.item(id).why, reason, `${name} ${id}`);
    }
  }
});

test('an answer that does not add up is never clean', { skip: NO_STAND_IN }, () => {
  const report = (change) => (r) => ({ stdout: `${JSON.stringify(change(JSON.parse(r.stdout)))}\n` });
  const cases = [
    ['vue-tsc', () => ({ stdout: '' }), 'types', /read no \.vue file/],
    ['vue-tsc', (r) => ({ code: 2, stdout: `error TS18003: No inputs were found.\n${r.stdout}` }), 'types', /TS18003/],
    ['vue-tsc', (r) => ({ code: 1, stdout: `src/a.ts(1,1): error TS6305: Output file has not been built.\n${r.stdout}` }), 'types', /TS6305/],
    ['vue-tsc', () => ({ code: 1 }), 'types', /could not do its work/], ['vue-tsc', () => ({ code: 3 }), 'types', /exit 3/],
    ['eslint', () => ({ stdout: '[]\n' }), 'eslint', /ESLint read no \.vue file/], ['eslint', () => ({ stdout: '' }), 'eslint', /could not do its work/],
    ['eslint', () => ({ code: 1 }), 'eslint', /named none/],
    ['eslint', report((d) => d.map((f) => ({ ...f, errorCount: 2 }))), 'eslint', /counted 2 and 0 could be read/],
  ];
  for (const [tool, change, id, why] of cases) {
    const doc = structuredClone(RECORDED);
    const run = doc.cases.clean.runs.find((r) => r.tool === tool);
    Object.assign(run, change(run));
    const r = replay('vue', 'clean', doc);
    assert.equal(r.code, 2, String(why));
    assert.match(r.item(id).why, why);
  }
});

test('without the packages of the project nothing is fetched, and the answer is could-not-measure', () => {
  const r = withoutTools('vue', 'clean');
  assert.equal(r.code, 2);
  assert.match(r.item('types').why, /vue-tsc is not in node_modules: install the packages/);
  assert.match(r.item('eslint').why, /eslint is not in node_modules/);
});

test('a project that cannot be opened is named before vue-tsc is asked', () => {
  const at = (files) => String(answerOf('vue/check.mjs', ['types'], { 'a.vue': '', 'node_modules/vue-tsc/package.json': '{"bin":{"vue-tsc":"x.cjs"}}', 'node_modules/vue-tsc/x.cjs': 'console.log(require("node:path").resolve("a.vue"));', ...files }));
  assert.equal(at({ 'tsconfig.json': '{}' }), 'true');
  assert.match(at({ 'tsconfig.json': '{ "extends": "./.nuxt/tsconfig.json" }' }), /"extends" names \.\/\.nuxt\/tsconfig\.json, which is not here: nuxt prepare writes it/);
  assert.match(at({ 'tsconfig.json': '{ "files": [], "references": [{ "path": "./web" }] }' }), /web\/tsconfig\.json: tsconfig\.json is not there/);
  assert.match(at({ 'tsconfig.json': '{ "files": [], "references": [] }' }), /read no \.vue file/);
  assert.equal(at({ 'tsconfig.json': '{ "files": [], "references": [{ "path": "./web" }, { "path": "./tsconfig.json" }] }', 'web/tsconfig.json': '{}' }), 'true', 'a list that names itself ends');
});
