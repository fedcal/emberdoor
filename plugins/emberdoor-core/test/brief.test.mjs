/** brief.v1 (ROADMAP M128, REQ-CONS-MKT-003, and the box "copy is refused its check when no brief exists"). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { artifactProblems } from '../lib/contract-rules.mjs';
import { loadSchema } from '../lib/emberdoor.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'brief-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const put = (name, text) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return name; };
const BRIEF = {
  schema: 'brief.v1', producedBy: 'marketing-planner', id: 'spring-launch', purpose: 'copy',
  objective: { text: 'More teams try the free plan.', metric: 'trial-starts' }, audience: ['small-teams'],
  message: 'You can start without a card.', claims: [{ text: 'Set up takes under ten minutes.', evidence: 'docs/research/setup-times.md' }],
  mandatory: ['the link to the price page'], exclusions: ['any comparison with a named competitor'], approver: 'Ada Example', due: '2027-02-01', tracesTo: ['REQ-1'],
};
const problems = (doc) => artifactProblems('brief.v1', loadSchema('brief.v1', path.join(CORE, 'schemas')), doc);
const emberdoor = (...args) => {
  const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: root } });
  return { code: r.status, text: r.stdout + r.stderr };
};
const keep = (brief, name = `${brief.id}.json`) => put(`.emberdoor/briefs/${name}`, JSON.stringify(brief));
beforeEach(() => { fs.rmSync(path.join(root, '.emberdoor'), { recursive: true, force: true }); put('.emberdoor/config.json', '{}'); });

test('a brief may assert nothing, and each claim it makes says where its evidence is', () => {
  assert.deepEqual(problems(BRIEF), []);
  assert.deepEqual(problems({ ...BRIEF, claims: [] }), []);
  assert.match(problems({ ...BRIEF, claims: [{ text: 'Fast.' }] }).join('\n'), /#\/claims\/0/);
  assert.match(problems({ ...BRIEF, claims: [{ text: 'Fast.', evidence: ' ' }] }).join('\n'), /#\/claims\/0\/evidence/);
});

test('what must be in the text cannot also be left out of it, and the day exists', () => {
  assert.match(problems({ ...BRIEF, exclusions: ['The link to the  price page'] }).join('\n'), /#\/exclusions\/0: .*mandatory/);
  assert.match(problems({ ...BRIEF, due: '2027-02-30' }).join('\n'), /#\/due/);
});

test('copy that names its brief passes, in front matter and in JSON', () => {
  keep(BRIEF);
  put('copy/a.md', '---\ntitle: Spring\nbrief: spring-launch\n---\nStart without a card.\n');
  put('copy/post.json', '{"brief":"spring-launch","posts":[]}');
  const r = emberdoor('brief', 'check', 'copy/a.md', 'copy/post.json');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /copy\/a\.md: answers the brief "spring-launch"/);
  assert.match(r.text, /does not say that the text keeps to it/);
});

test('copy is refused when it names no brief, one that is not there, a broken one, or one for research', () => {
  const said = (text) => { put('copy/a.md', text); const r = emberdoor('brief', 'check', 'copy/a.md'); assert.equal(r.code, 1, r.text); return r.text; };
  const names = '---\nbrief: spring-launch\n---\nText.\n';
  assert.match(said('Text.\n'), /names no brief/);
  assert.match(said('---\nbrief:\n---\nText.\n'), /names no brief/);
  assert.match(said(names), /no brief "spring-launch"/);
  keep({ ...BRIEF, id: 'other' }, 'spring-launch.json');
  assert.match(said(names), /its id is "other"/);
  keep({ ...BRIEF, claims: [{ text: 'Fast.' }] });
  assert.match(said(names), /#\/claims\/0/);
  keep({ ...BRIEF, purpose: 'research' });
  assert.match(said(names), /is for research/);
  put('notes/x.json', JSON.stringify(BRIEF));
  assert.match(said('---\nbrief: ../../notes/x\n---\nText.\n'), /not the id of a brief/);
});

test('nothing is measured when a file cannot be read, and one finding does not hide it', () => {
  keep(BRIEF);
  put('copy/a.md', 'Text.\n');
  put('copy/bad.json', '{');
  for (const args of [[], ['check'], ['nope', 'copy/a.md'], ['check', 'copy/none.md'], ['check', 'copy/bad.json'], ['check', 'copy/a.md', 'copy/none.md']]) assert.equal(emberdoor('brief', ...args).code, 2, args.join(' '));
  put('.emberdoor/briefs/spring-launch.json', '{');
  put('copy/a.md', '---\nbrief: spring-launch\n---\n');
  assert.equal(emberdoor('brief', 'check', 'copy/a.md').code, 2);
});
