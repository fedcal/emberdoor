/** The list of programs the gate knows. A name that can never be a command would leave its program outside the gate in silence. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findRuns, mayStart } from '../lib/command-runs.mjs';
import { GATE_MODULES, loadKernel } from '../lib/kernel.mjs';
import { CATEGORIES, loadPrograms, programProblems, readFile } from '../lib/programs.mjs';

const doc = readFile();
const kernel = await loadKernel({ modules: GATE_MODULES });
const change = (edit) => { const copy = structuredClone(doc); edit(copy.categories); return programProblems(copy); };
const add = (entry) => change((c) => c['web-scanning'].programs.push(entry));

test('the list as shipped has no problem and covers the six kinds of test', () => {
  assert.deepEqual(programProblems(doc), []);
  assert.deepEqual(Object.keys(doc.categories).sort(), [...CATEGORIES].sort());
});

test('every name in the list is found where a command stands, and nowhere else', () => {
  const programs = loadPrograms();
  for (const [name, { category }] of programs) {
    for (const command of [`${name} x y`, `sudo /opt/${name} x y`, `sh -c "${name} x y"`]) {
      assert.ok(mayStart(command, programs), command);
      assert.deepEqual(findRuns(command, {}, programs, kernel).map((r) => [r.program, r.category]), [[name, category]], command);
    }
    for (const command of [`echo ${name} x`, `cat docs/${name}`, `x-${name} y`, `${name}-notes y`]) assert.deepEqual(findRuns(command, {}, programs, kernel), [], command);
  }
});

test('a name that can never match, a common command, a double and an entry with no targets are found', () => {
  for (const name of ['two words', 'path/tool', 'Tool', 'tool.exe', 'tool*', '^tool', '']) assert.match(add({ names: [name], reads: 'never' })[0], /can never be the name/, name);
  assert.match(add({ names: ['curl'], reads: 'never' })[0], /common command/);
  assert.match(add({ names: ['nmap'], reads: 'never' })[0], /stands in network-scanning and in web-scanning/);
  assert.match(add({ names: ['tool'] })[0], /where its targets stand/);
  assert.match(add({ names: ['tool'], reads: 'option' })[0], /"option" needs the options of "to"/);
  assert.match(add({ names: ['tool'], reads: 'words', takes: ['p'] })[0], /is not an option/);
  assert.match(add({ names: ['tool'], reads: 'words', takes: ['-p'], from: ['-p'] })[0], /two lists/);
  assert.match(change((c) => { delete c.exploitation; })[0], /exploitation is missing/);
  assert.match(change((c) => { c.phishing = { programs: [{ names: ['tool'], reads: 'never' }] }; })[0], /phishing is not an activity/);
  assert.throws(() => loadPrograms({ ...doc, categories: {} }), /cannot be used/);
});
