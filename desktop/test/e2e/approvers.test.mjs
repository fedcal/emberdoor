/**
 * Screens E-46, E-47 and E-30 in the real app, hidden: from the ticks to the file on the disk, then to the main branch and to what
 * happens by itself. The tests are one story, in order. git is the real one with a folder in place of the platform (stand-in-git.mjs),
 * and `gh` is a stand-in: nothing reaches the network. The dialog of the system is answered in place of a person.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { PRODUCT } from '../../src/core/identity.mjs';
import { pathsIn } from '../../src/core/tasks/github-write-paths.mjs';
import { ON } from '../../src/parts/index.mjs';
import { deliveryText } from '../named-there.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { loadAxe, runAxe } from './axe.mjs';
import { CUT, setSize } from './drawn.mjs';
import { goTo, launch } from './launch.mjs';
import { answerAsPlatform } from './stand-in-gh.mjs';
import { addressOf, folderAsPlatform, setPlatform } from './stand-in-git.mjs';
import { NO_STAND_IN } from './start.mjs';

const skip = ON.tasks ? NO_STAND_IN : 'the switch of the tasks is off';
const PLACE = 'acme/room-booking';
const RULES = `${PRODUCT.folder}/tasks.json`;
const PATHS = pathsIn(PLACE);
const GITHUB = {
  [PATHS.me]: { body: { id: 2, login: 'luca-conti' } },
  [PATHS.writers(1)]: { body: [{ id: 1, login: 'marta-riva', permissions: { push: true } }, { id: 2, login: 'luca-conti', permissions: { push: true } }] },
  [PATHS.person('1')]: { body: { id: 1, name: 'Marta Riva' } },
  [PATHS.person('2')]: { body: { id: 2, name: null } },
};
const [MARTA, LUCA] = ['1', '2'].map((accountId) => ({ provider: 'github', accountId }));

/** A project of GitHub whose main branch can be read, and has no file of the group yet. */
async function projectOf() {
  const project = await repository();
  const { git, remote, folder, commit } = project;
  const delivery = deliveryText({ forge: { repository: PLACE } });
  await mkdir(path.join(folder, PRODUCT.folder), { recursive: true });
  await writeFile(path.join(folder, DELIVERY_FILE), delivery);
  /** What somebody merges into the main branch, and sends. */
  async function merge(files) {
    await commit('main', files);
    git('push', '-q', remote, 'main');
    git('update-ref', 'refs/remotes/origin/main', 'refs/heads/main');
  }
  await merge({ [DELIVERY_FILE]: delivery });
  git('remote', 'set-url', 'origin', addressOf(PLACE));
  return { ...project, merge };
}

describe('who approves, and what happens by itself', { skip }, () => {
  let s, project;
  const at = (id) => s.page.locator(`#${id}`);
  const says = (words) => s.page.getByText(words).first().waitFor();
  const file = () => readFile(path.join(project.folder, RULES), 'utf8').catch(() => null);
  /** Wide and narrow: nothing is cut and no program finds a barrier. */
  async function sound(what) {
    await loadAxe(s);
    for (const [width, height] of [[1280, 800], [320, 640]]) {
      await setSize(s, width, height);
      assert.deepEqual(await s.script(CUT), [], `${what}, ${width}`);
      const { checked, wrong } = await runAxe(s);
      assert.ok(checked > 0, what);
      assert.deepEqual(wrong, [], `${what}, ${width}`);
    }
    await setSize(s, 1280, 800);
  }
  before(async () => {
    project = await projectOf();
    s = await launch({ claude: false });
    await folderAsPlatform(s, { place: PLACE, bare: project.remote });
    await answerAsPlatform(s, { answers: GITHUB });
    await s.chooseFolder(project.folder);
    await at('choose').click();
    // A page without an entry in the navigation reads only a project that is open already.
    await goTo(s.page, 'tasks');
    await at('create-task').waitFor();
  });
  after(async () => { await s?.close(); await project?.done(); });

  test('while the main branch does not answer no new file is prepared, and the page says why', async () => {
    await setPlatform(s, false);
    await goTo(s.page, 'taskApprovers');
    await at('person-1-ok').click();
    await says('The main branch could not be read, so nothing is prepared');
    assert.equal(await at('see-approvers').isDisabled(), true);
    await sound('E-46 held');
    assert.equal(await file(), null);
  });

  test('once it says that it has none, the first file goes from the ticks to the disk, after a no and then a yes', async () => {
    await setPlatform(s, true);
    await at('read-approvers').click();
    // The tick of before is kept over the reading.
    await at('approvers-means').getByText('Marta Riva works alone.').waitFor();
    await at('person-2-in').click();
    await at('approvers-means').getByText('Only Marta Riva can approve.').waitFor();
    await sound('E-46');
    const [inGroup, approves] = await Promise.all(['person-1-in', 'person-1-ok'].map((id) => at(id).boundingBox()));
    assert.equal(inGroup.y, approves.y, 'the two ticks of a person stand on one row');
    await at('see-approvers').click();
    await at('save-approvers').waitFor();
    await sound('E-47');
    await s.answerDialogs(0);
    await at('save-approvers').click();
    await says('Nothing was written.');
    assert.equal(await file(), null);
    await s.answerDialogs(1);
    await setPlatform(s, false);
    await at('save-approvers').click();
    await says('in the meantime the main branch changed or did not answer');
    assert.equal(await file(), null, 'a yes is not enough when nobody knows what the main branch has');
    await setPlatform(s, true);
    await at('read-approvers').click();
    await at('approvers-means').getByText('Only Marta Riva can approve.').waitFor();
    await at('see-approvers').click();
    await at('save-approvers').click();
    await at('look-approvers').waitFor();
    assert.match((await s.asked()).detail, /tasks\.json[\s\S]*marta-riva, luca-conti[\s\S]*Approve the analyses: marta-riva/);
    assert.deepEqual(JSON.parse(await file()), { schema: 'task-rules.v1', members: [MARTA, LUCA], approvers: { analysis: [MARTA] } });
  });

  test('it counts only from when it is on the main branch', async () => {
    await at('look-approvers').click();
    await says('On the main branch the file is not there yet.');
    await sound('E-47 saved');
    await project.merge({ [RULES]: await file() });
    await at('look-approvers').click();
    await says('On the main branch the file is there, as it was written.');
  });

  test('from there to what happens by itself: a choice of the group is shown as a difference, and leaving it writes nothing', async () => {
    const before = await file();
    await at('approvers-rules').click();
    await at('group-done-alone-and-tell').check();
    await sound('E-30');
    await at('preview-rules').click();
    await at('save-rules').waitFor();
    await sound('E-30 difference');
    await at('leave-rules').click();
    await at('preview-rules').waitFor();
    assert.equal(await file(), before);
  });

  test('"Save in the file" asks in the dialog of the system: a no writes nothing, a yes writes the choice', async () => {
    const before = await file();
    const save = async (answer) => {
      await at('preview-rules').click();
      await s.answerDialogs(answer);
      await at('save-rules').click();
      await at('save-rules').waitFor({ state: 'detached' });
    };
    await save(0);
    await says('Nothing was written.');
    assert.equal(await file(), before);
    await save(1);
    await at('rules-written').waitFor();
    assert.match((await s.asked()).detail, /tasks\.json[\s\S]*Lines added: \d+/);
    assert.deepEqual(JSON.parse(await file()), { ...JSON.parse(before), automatic: { done: 'alone-and-tell' } });
    await says('Your folder and the main branch say different things here');
    await sound('E-30 saved');
  });

  test('a main branch that does not answer is not known, and nobody can choose for the group', async () => {
    await setPlatform(s, false);
    await goTo(s.page, 'tasks');
    await goTo(s.page, 'taskRules');
    await at('rules-unread-title').waitFor();
    assert.equal(await at('preview-rules').count(), 0);
    await sound('E-30 unread');
    await setPlatform(s, true);
  });

  test('a file that only the main branch has is not written again from here', async () => {
    await rm(path.join(project.folder, RULES));
    await goTo(s.page, 'taskApprovers');
    await says('The main branch has a file that your folder does not have.');
    await at('person-1-in').click();
    assert.equal(await at('see-approvers').isDisabled(), true);
    await sound('E-46 behind');
    assert.equal(await file(), null);
  });

  test('with the folder up to date the page goes on; what somebody merges while the difference is there holds the save', async () => {
    const mine = JSON.stringify({ schema: 'task-rules.v1', members: [MARTA, LUCA], approvers: { analysis: [MARTA] } }, null, 2);
    const theirs = JSON.stringify({ schema: 'task-rules.v1', members: [LUCA], approvers: { analysis: [LUCA] } }, null, 2);
    await project.merge({ [RULES]: mine });
    await writeFile(path.join(project.folder, RULES), mine);
    await at('read-approvers').click();
    // The tick of before is kept, and the button waits no more.
    await s.page.locator('#see-approvers:not([disabled]):not([aria-disabled=true])').waitFor();
    assert.equal(await at('approvers-main').count(), 0, 'the two files say the same');
    await at('see-approvers').click();
    await at('save-approvers').waitFor();
    await project.merge({ [RULES]: theirs });
    await at('save-approvers').click();
    await at('approvers-main').getByText('On the main branch the file has other people').waitFor();
    assert.equal(await file(), mine);
    await sound('E-46 other people');
  });

  test('git asked nobody but the folder that stands for the platform', async () => {
    const asked = (await readFile(path.join(s.home, 'git.txt'), 'utf8')).trim().split('\n');
    assert.ok(asked.length > 0);
    assert.deepEqual(asked.filter((line) => !line.endsWith(' file')), []);
  });
});
