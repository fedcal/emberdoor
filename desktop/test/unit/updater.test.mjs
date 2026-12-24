import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UpdateProblem } from '../../src/core/update/problem.mjs';
import { createUpdater } from '../../src/core/update/updater.mjs';

const manifest = (over = {}) => ({
  schema: 1, channel: 'stable', version: '1.2.0', released: '2027-01-02T00:00:00Z', rollout: 100, withdrawn: [],
  plugins: { after: '0.3.4' }, notes: { en: 'Fixes.', it: 'Correzioni.' },
  files: { 'darwin-arm64': { name: 'app-1.2.0.zip', size: 10, sha256: 'a'.repeat(64) } }, ...over,
});

function setup({ feeds = { stable: manifest() }, good = true, off = null, mode = 'restart', blocked = null, busy = false, prefs = null, fail = null, current = '1.1.0' } = {}) {
  const calls = { fetched: [], downloaded: [], applied: [], cleared: 0 };
  let stored = prefs;
  const updater = createUpdater({
    current, target: 'darwin-arm64',
    now: () => Date.parse('2027-01-02T12:00:00Z'),
    off: () => off,
    busy: () => busy,
    bucket: () => 0,
    store: { read: async () => stored, write: async (value) => { stored = value; } },
    feed: async (channel) => {
      calls.fetched.push(channel);
      if (!feeds[channel]) throw new UpdateProblem(feeds[channel] === null ? 'offline' : 'unavailable');
      return { text: JSON.stringify(feeds[channel]), signature: 'sig' };
    },
    verify: () => good,
    downloads: {
      fetch: async (version, file) => { if (fail) throw new UpdateProblem(fail); calls.downloaded.push([version, file.name]); return `/d/${file.name}`; },
      clear: async () => { calls.cleared += 1; },
    },
    install: { mode, blocked: async () => blocked, apply: async (file) => { calls.applied.push(file); } },
    log: () => {},
  });
  return { updater, calls, stored: () => stored };
}

test('a check downloads the later version in the background and waits for the person', async () => {
  const { updater, calls } = setup();
  await updater.check();
  assert.equal(updater.state().phase, 'ready');
  assert.equal(updater.state().version, '1.2.0');
  assert.deepEqual(updater.state().notes, { en: 'Fixes.', it: 'Correzioni.' });
  assert.deepEqual([calls.downloaded.length, calls.applied.length], [1, 0]);
});

test('a manifest whose signature does not check is not even read', async () => {
  const { updater, calls } = setup({ good: false });
  await updater.check();
  assert.deepEqual([updater.state().phase, updater.state().reason, calls.downloaded.length], ['failed', 'bad-signature', 0]);
});

test('offline, a damaged download and a full disk each say so and leave the installed app alone', async () => {
  for (const [options, reason] of [[{ feeds: { stable: null } }, 'offline'], [{ fail: 'damaged' }, 'damaged'], [{ fail: 'no-space' }, 'no-space'], [{ fail: 'interrupted' }, 'interrupted']]) {
    const { updater, calls } = setup(options);
    await updater.check();
    assert.deepEqual([updater.state().phase, updater.state().reason, calls.applied.length], ['failed', reason, 0], reason);
  }
});

test('an app that sits where it cannot be written downloads nothing and says why', async () => {
  const { updater, calls } = setup({ blocked: 'read-only' });
  await updater.check();
  assert.deepEqual([updater.state().phase, updater.state().reason, calls.downloaded.length], ['blocked', 'read-only', 0]);
});

test('switched off by the build, the store or the organisation: nothing is asked of the network, even by hand', async () => {
  for (const off of ['unsigned-build', 'store', 'organisation', 'development', 'no-key']) {
    const { updater, calls } = setup({ off });
    await updater.check({ manual: true });
    assert.deepEqual([updater.state().phase, updater.state().reason, calls.fetched], ['off', off, []], off);
  }
});

test('switched off by the person: no check on its own, and "Check now" still works', async () => {
  const { updater, calls } = setup();
  await updater.change({ enabled: false });
  await updater.check();
  assert.deepEqual(calls.fetched, []);
  await updater.check({ manual: true });
  assert.equal(updater.state().phase, 'ready');
});

test('the beta channel reads both files and lives without a beta one', async () => {
  const { updater, calls, stored } = setup();
  await updater.change({ channel: 'beta' });
  await updater.check();
  assert.deepEqual(calls.fetched, ['stable', 'beta']);
  assert.equal(updater.state().phase, 'ready');
  assert.equal(stored().channel, 'beta');
  await updater.change({ channel: 'nightly' });
  assert.equal(updater.state().channel, 'beta');
});

test('a manifest older than one already seen is refused', async () => {
  const { updater } = setup({ prefs: { seen: { stable: '2027-01-03T00:00:00Z' } } });
  await updater.check();
  assert.deepEqual([updater.state().phase, updater.state().reason], ['failed', 'stale']);
});

test('a version that was withdrawn is removed from what was downloaded', async () => {
  const { updater, calls } = setup({ feeds: { stable: manifest({ withdrawn: ['1.2.0'] }) } });
  await updater.check();
  assert.deepEqual([updater.state().phase, calls.cleared, calls.downloaded.length], ['current', 1, 0]);
});

test('restarting is refused while something is running or not saved, and before anything is ready', async () => {
  const idle = setup();
  assert.equal((await idle.updater.restart()).refused, 'not-ready');
  const working = setup({ busy: true });
  await working.updater.check();
  assert.equal((await working.updater.restart()).refused, 'busy');
  await idle.updater.check();
  assert.equal((await idle.updater.restart({ unsaved: true })).refused, 'unsaved');
  assert.deepEqual([...idle.calls.applied, ...working.calls.applied], []);
  assert.deepEqual(await idle.updater.restart({ unsaved: false }), { refused: null });
  assert.deepEqual(idle.calls.applied, ['/d/app-1.2.0.zip']);
});

test('before signing, a newer version is only announced: nothing is downloaded', async () => {
  const { updater, calls } = setup({ mode: 'notice' });
  await updater.check();
  assert.deepEqual([updater.state().phase, updater.state().version, calls.downloaded.length], ['available', '1.2.0', 0]);
});

test('a beta build follows the beta channel, and a channel with nothing published is skipped', async () => {
  const beta = manifest({ channel: 'beta', version: '1.2.0-beta.2' });
  const { updater, calls } = setup({ feeds: { beta }, current: '1.2.0-beta.1' });
  await updater.check();
  assert.deepEqual([calls.fetched, updater.state().channel, updater.state().phase], [['stable', 'beta'], 'beta', 'ready']);
  const nothing = setup({ feeds: {} });
  await nothing.updater.check();
  assert.deepEqual([nothing.updater.state().phase, nothing.updater.state().reason], ['failed', 'unavailable']);
});

test('where the app cannot install by itself the verified file is only kept', async () => {
  const { updater, calls } = setup({ mode: 'manual' });
  await updater.check();
  assert.equal(updater.state().phase, 'downloaded');
  assert.equal((await updater.restart()).refused, 'not-ready');
  assert.equal(updater.file(), '/d/app-1.2.0.zip');
  assert.deepEqual(calls.applied, []);
});

test('a manifest dated in the future is refused, and never becomes the newest one seen', async () => {
  const feeds = { stable: manifest({ released: '9999-01-01T00:00:00Z' }) };
  const { updater, stored } = setup({ feeds });
  await updater.check();
  assert.deepEqual([updater.state().phase, updater.state().reason], ['failed', 'clock']);
  assert.equal(stored()?.seen?.stable, undefined);
});

test('a date in the future already stored does not block the honest ones', async () => {
  const { updater } = setup({ prefs: { seen: { stable: '9999-01-01T00:00:00Z' } } });
  await updater.check();
  assert.equal(updater.state().phase, 'ready');
});
