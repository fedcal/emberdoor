// M153 · a task and a release move only along their state machine: REQ-DELIV-016.
// The expected pairs are read from the two diagrams of docs/adr/0009, so the code and the record
// cannot drift apart. What the record says only in prose is listed here by hand.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { STATES, allowed, isFinal, startOf, waitsFor } from '../lib/states.mjs';
import { PLUGIN } from './fixtures/project.mjs';

const ADR_DIR = path.join(PLUGIN, '..', '..', 'docs', 'adr');
const ADR = fs.readFileSync(path.join(ADR_DIR, fs.readdirSync(ADR_DIR).find((f) => f.startsWith('0009-'))), 'utf8');
const diagrams = [...ADR.matchAll(/```mermaid\r?\nstateDiagram-v2\r?\n([\s\S]*?)```/g)]
  .map((m) => [...m[1].matchAll(/^\s*(\S+) --> ([a-z_]+)/gm)].map(([, from, to]) => `${from === '[*]' ? null : from}>${to}`));

const before = ['planned', 'in_analysis', 'analysis_ready', 'assigned', 'in_development', 'in_verification', 'dev_queued', 'in_functional_test', 'mergeable'];
const PROSE = {
  // "blocked and cancelled can come from any state before merged"; leaving `blocked` is not in the
  // record: it goes back to the state it came from, or is cancelled.
  // docs/adr/0013, section 2: the two states of an analysis, and a merge that no environment comes before.
  task: ['planned>in_analysis', 'in_analysis>analysis_ready', 'in_analysis>planned', 'analysis_ready>assigned', 'analysis_ready>in_analysis', 'analysis_ready>planned',
    'assigned>analysis_ready', 'assigned>in_analysis', 'assigned>planned', 'in_verification>mergeable', ...before.flatMap((s) => [`${s}>blocked`, `${s}>cancelled`, `blocked>${s}`]), 'blocked>cancelled'],
  // "superseded ends a release that has not reached deploying".
  // The same record, section 1: with one environment, publishing is production, and no acceptance comes before it.
  release: ['cut>awaiting_approval', ...['cut', 'in_acceptance', 'accepted', 'awaiting_approval', 'approval_expired'].map((s) => `${s}>superseded`)],
};

test('the two diagrams were found in the decision record', () => {
  assert.equal(diagrams.length, 2);
  assert.ok(diagrams.every((d) => d.length > 10));
});

for (const [i, kind] of ['task', 'release'].entries()) {
  describe(kind, () => {
    const listed = new Set([...diagrams[i], ...PROSE[kind]]);
    const states = [null, ...STATES[kind]];

    test('every pair of states is accepted only when it is listed', () => {
      let accepted = 0;
      for (const from of states) {
        for (const to of STATES[kind]) {
          const ok = allowed(kind, from, to, { before: to });
          assert.equal(ok, listed.has(`${from}>${to}`), `${from} > ${to}`);
          accepted += ok ? 1 : 0;
        }
      }
      assert.equal(accepted, listed.size, 'a listed pair names a state the table does not have');
    });

    test('a state nobody defined is refused on either side', () => {
      for (const bad of ['done', 'in-development', '__proto__', 'constructor', '', undefined]) {
        assert.equal(allowed(kind, STATES[kind][0], bad), false, String(bad));
        assert.equal(allowed(kind, bad, STATES[kind][0]), false, String(bad));
      }
    });

    test('every state says who acts next and what it waits for, unless it is final', () => {
      for (const s of STATES[kind]) {
        const w = waitsFor(kind, s);
        assert.equal(isFinal(kind, s), w === null, s);
        if (w) assert.ok(w.actor && w.needs, s);
      }
    });
  });
}

test('blocked goes back only to the state it came from', () => {
  assert.equal(allowed('task', 'blocked', 'dev_queued', { before: 'dev_queued' }), true);
  assert.equal(allowed('task', 'blocked', 'mergeable', { before: 'dev_queued' }), false);
  assert.equal(allowed('task', 'blocked', 'mergeable'), false);
});

test('the first state of each', () => {
  assert.deepEqual([startOf('task'), startOf('release')], ['planned', 'cut']);
});
