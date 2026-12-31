/** A project adds reserved acts and takes none away; the switch of the notice is never silent (ROADMAP M112). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { engagementCommand } from '../lib/engagement-cli.mjs';
import { MAX_LINE, MAX_LINES, engagementHealth, sessionLines } from '../lib/engagement-health.mjs';
import { projectActs } from '../lib/project-acts.mjs';
import { loadActs } from '../lib/reserved-acts.mjs';
import { CORE, HANDOFF, cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const PERSON = 'Ada Neri';
const OWN = { id: 'land-survey', act: 'Signing a land survey', profession: 'a licensed surveyor', mayPrepare: ['a draft map'], mustNeverClaim: ['certified survey'], notice: 'Draft. A licensed surveyor signs the survey.' };
const project = (acts) => { const root = temp('acts-'); fs.mkdirSync(path.join(root, '.emberdoor')); if (acts) put(root, '.emberdoor/boundaries.json', { acts }); return root; };
async function run(root, ...args) {
  const lines = [];
  const code = await engagementCommand(args, { root, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {}, interactive: true, ask: async (q) => { lines.push(q); return 'eng-0001'; } } });
  return { code, text: lines.join('\n') };
}
const open = (root, more) => run(root, 'open', put(root, 'r.json', { title: 'Survey', request: { text: 'Draw it.', decisionOwner: PERSON }, departments: ['emberdoor-core'], jurisdictions: ['IT'], deliverables: [{ id: 'map', kind: 'page', path: 'map.md' }], ...more }));

test('an act of the project is declared, stamped, asked for at the closing and looked for in the text', async () => {
  const root = project([OWN]);
  assert.equal(projectActs(root).acts.length, loadActs().acts.length + 1);
  assert.equal((await open(root, { boundary: ['land-survey'] })).code, 0);
  assert.match((await run(root, 'check', 'eng-0001')).text, /land-survey: .*Reserved to a licensed surveyor/);
  await run(root, 'accept', 'eng-0001', '--by', PERSON);
  put(root, 'map.md', '# Map\n\nThis certified survey is ready.\n');
  assert.match((await run(root, 'close', 'eng-0001', '--check')).text, /map\.md does not show the notice of land-survey/);
  assert.equal((await run(root, 'stamp', 'eng-0001')).code, 0);
  assert.match(fs.readFileSync(path.join(root, 'map.md'), 'utf8'), /A licensed surveyor signs/);
  const left = await run(root, 'close', 'eng-0001', '--check');
  assert.equal(left.code, 2, 'nothing was found, and without git nobody knows which reviews are due');
  assert.match(left.text, /nothing stands in the way[^]*could not measure: the review/);
  const lint = spawnSync(process.execPath, [path.join(CORE, 'scripts/claims-lint.mjs'), 'map.md'], { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root, EMBERDOOR_PROJECT_DIR: root } });
  assert.deepEqual([lint.status, /certified survey/.test(lint.stdout)], [1, true], lint.stdout + lint.stderr);
  assert.match((await open(project(), { boundary: ['land-survey'] })).text, /not an act of the register/);
});

test('one of ours is not emptied or changed: the project is told which, and ours stays', () => {
  const root = project([{ ...OWN, id: 'legal-advice', mustNeverClaim: [] }, { ...OWN, notice: '' }, OWN, OWN]);
  const { acts, problems } = projectActs(root);
  assert.ok(acts.find((a) => a.id === 'legal-advice').mustNeverClaim.length > 0);
  for (const re of [/legal-advice is one of ours/, /land-survey: notice is missing/, /land-survey.*twice/]) assert.match(problems.join('\n'), re);
  assert.ok(engagementHealth(root).some((h) => h.level === 'error' && h.message.includes('legal-advice')));
  put(root, '.emberdoor/boundaries.json', '{');
  assert.match(projectActs(root).problems.join(), /not JSON/);
  assert.deepEqual(engagementHealth(project()), []);
});

test('the notice can be switched off, and then the check of the project, the session and the closing say so', async () => {
  const root = project();
  await open(root, { boundary: ['legal-advice'] });
  await run(root, 'accept', 'eng-0001', '--by', PERSON);
  put(root, 'map.md', '# Map\n');
  assert.equal((await run(root, 'close', 'eng-0001', '--check')).code, 1);
  put(root, '.emberdoor/engagement-rules.json', { boundaryNotice: 'off' });
  const shut = await run(root, 'close', 'eng-0001', '--by', PERSON, '--learned', 'x');
  assert.equal(shut.code, 0, shut.text);
  assert.match(shut.text, /notice of a reserved act is switched off/);
  assert.match(engagementHealth(root).map((h) => h.message).join('\n'), /boundary notice DISABLED/);
  assert.match(sessionLines(root).join('\n'), /boundary notice DISABLED/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.closure.json'), 'utf8')).switchedOff, ['boundaryNotice']);
});

test('a session starts with a few short lines, however much was forgotten, and with none when nothing was', async () => {
  const root = project();
  assert.deepEqual(sessionLines(root), []);
  await open(root);
  assert.deepEqual(sessionLines(root).length, 1, 'the proposal waits');
  assert.match(sessionLines(root)[0], /Decisions: 1 waiting/);
  for (let i = 0; i < 12; i += 1) put(root, `.emberdoor/blackboard/eng-0001.w/a${i}.json`, { ...HANDOFF, producedBy: 'risk-manager', to: [`nobody-${'x'.repeat(300)}`], status: 'complete' });
  const lines = sessionLines(root);
  assert.equal(lines.length, MAX_LINES);
  assert.ok(lines.every((l) => l.length <= MAX_LINE));
  assert.match(lines.at(-1), /and 9 more/);
});
