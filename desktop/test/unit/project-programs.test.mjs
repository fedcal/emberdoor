/** A program inside the opened project is not started, also when the person's own PATH names that folder in full. Real programs, real files. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as files from '../../src/computer/files.mjs';
import { createConnections } from '../../src/computer/connections.mjs';
import { createPlugins } from '../../src/computer/plugins.mjs';
import { createRemote } from '../../src/computer/remote.mjs';
import { run } from '../../src/computer/run.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const GITHUB = { id: 'github', sections: [{ part: 'check', items: [{ commands: [{ run: 'gh auth status' }] }] }] };

describe('programs and the opened project', { skip: process.platform === 'win32' && 'the stand-ins are shell scripts' }, () => {
  let root;
  let count = 0;
  before(async () => { root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'programs-'))); });
  after(() => rm(root, { recursive: true, force: true }));

  /** Stand-ins that write who they are: `good` ones, and those that a project brings in its folder `bin`. */
  async function computer() {
    const home = path.join(root, `home-${count += 1}`);
    const [project, good] = [path.join(home, 'work', 'project'), path.join(home, 'good')];
    for (const [who, folder] of [['project', path.join(project, 'bin')], ['good', good]]) {
      await mkdir(folder, { recursive: true });
      for (const name of ['gh', 'node', 'claude']) {
        const program = path.join(folder, name);
        await writeFile(program, `#!/bin/sh\necho "${who} ${name}" >> "${home}/started"\necho "$PATH" >> "${home}/path"\ncase "$*" in\n  --version) echo ${name === 'node' ? 'v24.0.0' : '2.1.358'};;\n  "plugin list --json") echo '[]';;\nesac\n`);
        await chmod(program, 0o700);
      }
    }
    /** What starts when PATH has these folders. Without a shell, PATH is that of the app. */
    async function startedWith(folders, folder = project) {
      const env = { HOME: home, PATH: [...folders, '/usr/bin', '/bin'].join(':') };
      const workbench = createWorkbench({ env, platform: process.platform, home, files, run });
      const { describe: about } = workbench;
      await workbench.inspect(folder);
      await createPlugins({ describe: about }).read({ folder });
      await createConnections({ describe: about, env }).check(GITHUB, folder);
      await createRemote({ describe: about, env }).read({ folder, repository: 'acme/rooms', environments: [] });
      const [started, given] = await Promise.all(['started', 'path'].map((name) => readFile(path.join(home, name), 'utf8').catch(() => '')));
      await Promise.all(['started', 'path'].map((name) => rm(path.join(home, name), { force: true })));
      return { started: [...new Set(started.trim().split('\n'))].toSorted(), given };
    }
    return { home, project, good, startedWith };
  }
  const GOOD = ['good claude', 'good gh', 'good node'];

  test('gh, node and claude of the project are passed over, and the others are found', async () => {
    const { project, good, startedWith } = await computer();
    const inside = path.join(project, 'bin');
    const { started, given } = await startedWith([inside, good]);
    assert.deepEqual(started, GOOD);
    assert.ok(!given.split(/[:\n]/).includes(inside), 'nor can a program that was started find one there');
    assert.deepEqual((await startedWith([inside])).started, [''], 'with no other there is none');
  });

  test('the folder itself, one written in another way and a link to it are inside too', async () => {
    const { home, project, good, startedWith } = await computer();
    const link = path.join(home, 'link');
    await symlink(path.join(project, 'bin'), link);
    await mkdir(path.join(project, '..bin'));
    for (const folder of [link, `${project}/x/../bin`, `${project}/bin/`]) assert.deepEqual((await startedWith([folder, good])).started, GOOD, folder);
    const other = path.join(home, 'the-project');
    await symlink(project, other);
    assert.deepEqual((await startedWith([path.join(project, 'bin'), good], other)).started, GOOD, 'a project opened through a link');
    assert.equal(await files.isWithin(project, path.join(project, '..bin')), true);
    assert.equal(await files.isWithin(project, project), true);
    assert.equal(await files.isWithin(project, `${project}-other`), false);
  });

  test('a project that is the home folder, or above it, leaves out nothing: the programs of the person are there', async () => {
    const { home, good, startedWith } = await computer();
    assert.deepEqual((await startedWith([good], home)).started, GOOD);
    assert.deepEqual((await startedWith([good], root)).started, GOOD);
  });
});

test('the open project is named to who looks for the program', async () => {
  const asked = [];
  const guides = { guides: [GITHUB] };
  const host = testHost({
    cycle: { read() {} }, approvals: {}, guides, chooseFolder: async () => '/work/rooms',
    delivery: { read: async () => ({ state: 'found', repository: 'acme/rooms', environments: [] }) },
    connections: { check: async (guide, folder) => { asked.push(['check', folder]); return { state: 'connected', why: 'check-passed', checkedAt: 'now' }; } },
    remote: { read: async ({ folder }) => { asked.push(['remote', folder]); return {}; } },
  });
  const commands = await createCommands(PARTS, host);
  await commands['connections.check']({ id: 'github' });
  await commands['project.choose']();
  await commands['connections.check']({ id: 'github' });
  await commands['remote.ask']({ project: '/work/rooms' });
  assert.deepEqual(asked, [['check', null], ['check', '/work/rooms'], ['remote', '/work/rooms']]);
});
