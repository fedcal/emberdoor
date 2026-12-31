/** M98, REQ-K410E-015 and REQ-ECCA-007: from a correction to an enforced rule, with who accepted it and what proves it. */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { recordCorrections } from '../lib/corrections.mjs';
import { candidateId } from '../lib/rule-promotion.mjs';
import { rulesCommand } from '../lib/user-rules-cli.mjs';
import { rulesProblems } from '../lib/user-rules.mjs';
import { makeRoot, outcome, runShell, runWrite } from './shell-corpus.mjs';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
const SAID = 'Never edit the files under generated/ by hand';
const project = () => { const root = makeRoot(); roots.push(root); recordCorrections(root, [SAID]); return root; };
const draft = (over) => ({ id: 'no-generated', kind: 'path', action: 'block', paths: ['generated/**'], message: 'Change the source.', reason: 'A hand edit is lost.', examples: { stops: ['generated/a.ts'], passes: ['src/a.ts'] }, ...over });
const run = (root, ...args) => { const lines = []; const code = rulesCommand(['promote', ...args], { root, out: (t) => lines.push(t), errOut: (t) => lines.push(t) }); return { code, text: lines.join('\n') }; };
const save = (root, data) => { const file = path.join(root, 'draft.json'); fs.writeFileSync(file, JSON.stringify(data)); return file; };
const rulesFile = (root) => path.join(root, '.emberdoor', 'rules.json');
const promote = (root, rule, ...more) => run(root, candidateId(SAID), '--rule', save(root, rule), '--accepted-by', 'Ada', ...more);
const printed = (text) => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

test('the corrections are listed with an id that stays the same however the words are typed', () => {
  const root = project();
  const { code, text } = run(root);
  assert.equal(code, 0);
  assert.ok(text.includes(candidateId(SAID)) && text.includes(SAID), text);
  assert.match(candidateId(SAID), /^c-[0-9a-f]{12}$/);
  assert.equal(candidateId(`${SAID.toUpperCase()}. `), candidateId(SAID));
});

test('a promoted rule records the correction, the person, the day and its examples, and nothing is written', () => {
  const root = project();
  const { code, text } = promote(root, draft());
  assert.equal(code, 0, text);
  const rule = printed(text);
  assert.deepEqual(rule.origin, { candidate: candidateId(SAID), acceptedBy: 'Ada', on: new Date().toISOString().slice(0, 10) });
  assert.deepEqual(rule.examples, draft().examples);
  assert.deepEqual(rulesProblems({ schema: 'rules.v1', rules: [rule] }), []);
  assert.equal(fs.existsSync(rulesFile(root)), false);
});

test('the rule comes to hold only when a person confirms the edit of the file: an agent is asked, and refused in the shell', async () => {
  const root = project();
  const text = JSON.stringify({ schema: 'rules.v1', rules: [printed(promote(root, draft()).text)] });
  assert.equal(outcome(await runWrite(root, '.emberdoor/rules.json', text)).decision, 'ask');
  assert.equal(outcome(await runShell(root, "echo '{}' > .emberdoor/rules.json")).decision, 'deny');
  assert.equal(outcome(await runWrite(root, 'generated/a.ts', 'x')).decision, 'none');
  fs.writeFileSync(rulesFile(root), text);
  assert.equal(outcome(await runWrite(root, 'generated/a.ts', 'x')).rule, 'rule:no-generated');
  assert.match(run(root).text, /no-generated/, 'the list says which rule a correction became');
});

describe('nothing is proposed', () => {
  test('without a person, with examples that are missing or do not hold, or for an id that is taken', () => {
    const root = project();
    const id = candidateId(SAID);
    assert.equal(run(root, id, '--rule', save(root, draft())).code, 2);
    assert.equal(run(root, id, '--rule', save(root, draft()), '--accepted-by', '  ').code, 2);
    for (const [rule, said] of [[draft({ examples: undefined }), /examples/], [draft({ examples: { stops: ['src/a.ts'], passes: ['src/b.ts'] } }), /does not match/], [draft({ kind: 'path', paths: ['generated/'] }), /names a directory/], [draft({ pack: 'x' }), /pack/]]) {
      const { code, text } = promote(root, rule);
      assert.equal(code, 1, text);
      assert.match(text, said);
      assert.doesNotMatch(text, /"origin"/);
    }
    fs.writeFileSync(rulesFile(root), JSON.stringify({ schema: 'rules.v1', rules: [draft()] }));
    assert.match(promote(root, draft()).text, /no-generated.*taken|taken.*no-generated/);
  });

  test('when the correction or the draft is not there', () => {
    const root = project();
    assert.equal(run(root, 'c-000000000000', '--rule', save(root, draft()), '--accepted-by', 'Ada').code, 2);
    assert.equal(run(root, candidateId(SAID), '--rule', path.join(root, 'none.json'), '--accepted-by', 'Ada').code, 2);
  });
});

test('a rule that says it began as a correction, with no example, makes the file one that cannot be applied', () => {
  const origin = { candidate: 'c-0123456789ab', acceptedBy: 'Ada', on: '2026-12-31' };
  assert.match(rulesProblems({ schema: 'rules.v1', rules: [draft({ origin, examples: undefined })] }).join(), /examples/);
  assert.notDeepEqual(rulesProblems({ schema: 'rules.v1', rules: [draft({ origin: { ...origin, acceptedBy: '' } })] }), []);
});
