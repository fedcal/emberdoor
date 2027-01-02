/** A copy that a store delivers never looks for a newer version: the store does, and asks for this. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleUpdater } from '../../src/computer/update/assemble.mjs';
import { createUpdateStore } from '../../src/parts/updates/computer.mjs';
import { createJsonStore } from '../../src/computer/json-store.mjs';

/** A packaged release, assembled with an Electron that counts what is asked of the network. */
async function assembled(t, distribution) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-store-copy-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(path.join(directory, 'data'));
  await copyFile(fileURLToPath(new URL('../../src/data/update.json', import.meta.url)), path.join(directory, 'data', 'update.json'));
  await writeFile(path.join(directory, 'data', 'build.json'), JSON.stringify({ release: true, distribution, install: 'notice', built: '2027-01-01T00:00:00.000Z' }));
  const asked = [];
  const own = {
    setPermissionRequestHandler() {}, setUserAgent() {}, webRequest: { onBeforeSendHeaders() {}, onBeforeRequest() {} },
    fetch: async (url) => { asked.push(url); throw new Error('no network in this test'); },
  };
  const result = await assembleUpdater({
    electron: { app: { isPackaged: true, getVersion: () => '0.0.1', getPath: () => directory }, session: { fromPartition: () => own }, autoUpdater: {} },
    source: directory, store: createUpdateStore(createJsonStore(directory)), busy: () => false, changed: () => {}, organisationPath: path.join(directory, 'no-organisation.json'),
  });
  t.mock.method(console, 'error', () => {});
  await result.updater.check();
  return { ...result, asked };
}

test('a copy marked for a store is switched off and asks nobody', async (t) => {
  const { off, asked } = await assembled(t, 'store');
  assert.deepEqual([off, asked], ['store', []]);
});

test('a copy that the system says came from a store is off too, whatever the build says', async (t) => {
  for (const name of ['windowsStore', 'mas']) {
    const had = Object.getOwnPropertyDescriptor(process, name);
    Object.defineProperty(process, name, { value: true, configurable: true });
    t.after(() => { if (had) Object.defineProperty(process, name, had); else delete process[name]; });
    const { off, asked } = await assembled(t, 'direct');
    assert.deepEqual([off, asked], ['store', []], name);
    delete process[name];
  }
});

test('the same copy downloaded directly does ask, so the two above could fail', async (t) => {
  const { off, asked } = await assembled(t, 'direct');
  assert.equal(off, null);
  assert.equal(asked.length, 1);
});
