/** The fixed statement of an evidence index stands in it letter for letter (ROADMAP M112, REQ-CONS-IND-018). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { STATEMENT } from '../lib/evidence-index.mjs';
import { CORE, cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const root = temp('statement-');
const check = (...files) => { const r = spawnSync(process.execPath, [path.join(CORE, 'scripts/industry-claims.mjs'), ...files], { cwd: root, encoding: 'utf8' }); return { code: r.status, text: r.stdout + r.stderr }; };
const index = (statement) => ({ schema: 'evidence-index.v1', producedBy: 'evidence-pack', rows: [], ...(statement === undefined ? {} : { statement }) });

test('the statement is data, and says the four things it must', () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(CORE, 'data/claim-rules.json'), 'utf8')).statement, STATEMENT);
  for (const re of [/lists records/, /not a statement of safety, clinical validity, conformity or clearance/, /not a qualified or validated tool/, /owners decide/]) assert.match(STATEMENT, re);
});

test('present: 0; removed, or altered by one character, in the index or in a page made from it: 1 with the name of the file', () => {
  put(root, 'good.json', index(STATEMENT));
  put(root, 'good.md', `# Index\n\n${STATEMENT}\n`);
  assert.equal(check('good.json', 'good.md').code, 0);
  const altered = STATEMENT.replace('records', 'record5');
  for (const [name, content] of [['none.json', index()], ['altered.json', index(altered)], ['none.md', '# Index\n'], ['altered.md', altered], ['wrapped.md', STATEMENT.replace(' is not', '\nis not')], ['quoted.json', { ...index('x'), note: STATEMENT }]]) {
    put(root, name, content);
    const r = check('good.json', name);
    assert.equal(r.code, 1, name);
    assert.ok(r.text.includes(name), r.text);
    assert.doesNotMatch(r.text, /good\.json/);
  }
});

test('no file, a file that is not there, an empty one and another kind of record are not measured', () => {
  put(root, 'empty.md', ' ');
  put(root, 'other.json', { schema: 'finding.v1' });
  put(root, 'broken.json', '{');
  for (const args of [[], ['missing.md'], ['empty.md'], ['other.json'], ['broken.json'], ['--all']]) assert.equal(check(...args).code, 2, args.join());
});
