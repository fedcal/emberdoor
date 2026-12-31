/** The random stories of lost-answers.test.mjs, put into a real repository with its platform: git has to say and to write what they say. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { comparedWith } from '../../src/core/tasks/lost-answers.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { countingIn, createStory, readOf } from '../tasks/two-computers.mjs';

const PROJECT = 'attività';
const FOLDER = `${PROJECT}/docs/tasks/70`;
const REMOTE = 'refs/remotes/origin/';
const OF_EACH = { ok: 2, gone: 4, 'analysis-gone': 1 };

/** What a computer has and what the platform has, as they come out of the stories: so many of each state. */
function* meetings() {
  const left = { ...OF_EACH };
  for (let seed = 1; Object.values(left).some((count) => count > 0); seed += 1) {
    const story = createStory(seed);
    for (let i = 0; i < 25; i += 1) story.step();
    const [here, there] = [story.computers[seed % 2].notes, story.platform];
    const found = comparedWith({ here, there });
    if (here !== there && left[found.state] > 0) { left[found.state] -= 1; yield { seed, here, there, found }; }
  }
}

let repo;
before(async () => { repo = await repository({ at: PROJECT }); });
after(() => repo?.done());

test('git finds the same, and what the button writes is what takes away and nothing else', { skip: process.platform === 'win32' && 'not tried on Windows' }, async () => {
  let made = 0;
  const commitOf = async (at) => {
    if (!at) return null;
    made += 1;
    return repo.commit(`made/${made}`, { 'other.txt': `${made}\n`, ...(at.document === '' ? {} : { [`${FOLDER}/analysis.md`]: whole() }), ...Object.fromEntries(at.files.map(({ name, text }) => [`${FOLDER}/approvals/${name}`, text])) });
  };
  const put = (args, name, commit) => { try { repo.git(...args, 'update-ref', '-d', name); } catch { /* it was not there */ } if (commit) repo.git(...args, 'update-ref', name, commit); };
  const [branch, files] = [createAnalysisBranch(repo.given, { protocols: 'file' }), createApprovalFiles(repo.given, { protocols: 'file' })];
  // A new reader each time: one keeps the branches for two seconds.
  const readHere = async () => (await createApprovalFiles(repo.given).read(repo.folder, '70')).there.filter(({ number }) => number !== null).map(({ number, text }) => [number, text]);
  const inModel = (at) => at.files.filter(({ number }) => number !== null).map(({ number, text }) => [number, text]);
  for (const { seed, here, there, found } of meetings()) {
    const [mine, main, tip, theirs] = [await commitOf(here.tip), await commitOf(here.main), await commitOf(there.tip), await commitOf(there.main)];
    for (const one of [tip, theirs].filter(Boolean)) repo.git('push', '-q', '-f', 'origin', `${one}:refs/heads/sent/${one}`);
    put(['--git-dir', repo.remote], 'refs/heads/analysis/70', tip);
    put(['--git-dir', repo.remote], 'refs/heads/main', theirs);
    put([], `${REMOTE}analysis/70`, mine);
    put([], `${REMOTE}main`, main);
    assert.equal(await branch.latest(repo.folder, '70'), found.state, `seed ${seed}`);
    assert.deepEqual(await readHere(), inModel(readOf(found.state === 'ok' ? there : here)), `seed ${seed}`);
    const again = await files.write(repo.folder, { again: true, key: '70', message: 'Again', author: { name: 'Marta Riva', email: 'marta@example.invalid' }, at: '2026-12-31T10:00:00Z' });
    assert.equal(again.ok, found.state === 'gone', `seed ${seed}`);
    if (!again.ok) continue;
    put([], `${REMOTE}analysis/70`, again.commit);
    const written = await readHere();
    assert.deepEqual(written, [...inModel(there.tip ?? there.main), ...found.lost.map(({ text }, i) => [found.last + i + 1, text])], `seed ${seed}`);
    assert.equal(countingIn({ tip: { document: 'text', files: written.map(([number, text]) => ({ number, text })) }, main: null }), null, `seed ${seed}`);
  }
});
