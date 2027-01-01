import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameFor } from '../../src/core/update/packages.mjs';
import { UpdateProblem } from '../../src/core/update/problem.mjs';
import { createUpdater } from '../../src/core/update/updater.mjs';
import { until } from '../wait.mjs';

const manifest = (over = {}) => ({
  schema: 1, channel: 'stable', version: '1.2.0', released: '2027-01-02T00:00:00Z', expires: '2027-03-03T00:00:00Z', rollout: 100, withdrawn: [],
  plugins: { from: '0.3.5' }, notes: { en: 'Fixes.', it: 'Correzioni.' },
  files: { 'darwin-arm64': { name: nameFor('darwin-arm64', over.version ?? '1.2.0'), size: 10, sha256: 'a'.repeat(64) } }, ...over,
});

function setup({ feeds = { stable: manifest() }, good = true, off = null, built, mode = 'restart', blocked = null, slow = () => {}, busy = false, today = '2027-01-02T12:00:00Z', intact = () => true, prefs = null, fail = null, current = '1.1.0' } = {}) {
  const calls = { fetched: [], downloaded: [], applied: [], compared: [], cleared: 0 };
  let stored = prefs;
  const updater = createUpdater({
    current, target: 'darwin-arm64',
    built,
    now: () => Date.parse(today),
    off: () => off,
    busy: () => (typeof busy === 'function' ? busy() : busy),
    bucket: () => 0,
    store: { read: async () => stored, write: async (value) => { stored = value; } },
    feed: async (channel) => {
      calls.fetched.push(channel);
      if (!feeds[channel]) throw new UpdateProblem(feeds[channel] === null ? 'offline' : 'unavailable');
      return { text: JSON.stringify(feeds[channel]), signature: 'sig' };
    },
    verify: () => good,
    downloads: {
      fetch: async (version, file) => { await slow(); if (fail) throw new UpdateProblem(fail); calls.downloaded.push([version, file.name]); return `/d/${file.name}`; },
      intact: async (file) => { calls.compared.push(file.name); return intact(); },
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
  const { updater } = setup({ prefs: { enabled: true, seen: { stable: '2027-01-03T00:00:00Z' } } });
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
  assert.deepEqual(idle.calls.applied, ['/d/Emberdoor-1.2.0-mac-arm64.zip']);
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
  assert.equal(await updater.file(), '/d/Emberdoor-1.2.0-mac-arm64.zip');
  assert.deepEqual(calls.applied, []);
});

test('a manifest dated in the future is refused, and never becomes the newest one seen', async () => {
  const feeds = { stable: manifest({ released: '9999-01-01T00:00:00Z', expires: '9999-02-01T00:00:00Z' }) };
  const { updater, stored } = setup({ feeds });
  await updater.check();
  assert.deepEqual([updater.state().phase, updater.state().reason], ['failed', 'clock']);
  assert.equal(stored()?.seen?.stable, undefined);
});

test('a date in the future already stored does not block the honest ones', async () => {
  const { updater } = setup({ prefs: { enabled: true, seen: { stable: '9999-01-01T00:00:00Z' } } });
  await updater.check();
  assert.equal(updater.state().phase, 'ready');
});

test('a list that is past its date is refused: the app does not say that it is up to date', async () => {
  for (const [today, phase, reason] of [['2027-03-02T23:59:59Z', 'ready', null], ['2027-03-03T00:00:00Z', 'failed', 'expired'], ['2028-01-01T00:00:00Z', 'failed', 'expired']]) {
    const { updater, calls } = setup({ today });
    await updater.check();
    assert.deepEqual([updater.state().phase, updater.state().reason, calls.downloaded.length], [phase, reason, phase === 'ready' ? 1 : 0], today);
  }
  const nothingNew = setup({ today: '2028-01-01T00:00:00Z', current: '1.2.0' });
  await nothingNew.updater.check();
  assert.equal(nothingNew.updater.state().reason, 'expired');
});

test('the file is compared again just before it is installed or shown, and one that changed is dropped', async () => {
  for (const [mode, use, refusal] of [['restart', 'restart', { refused: 'not-ready' }], ['manual', 'file', null]]) {
    let good = true;
    const { updater, calls } = setup({ mode, intact: () => good });
    await updater.check();
    assert.equal(calls.compared.length, 0);
    good = false;
    assert.deepEqual(await updater[use](), refusal);
    assert.deepEqual([updater.state().phase, updater.state().reason, updater.state().version, calls.applied, calls.compared, calls.cleared], ['failed', 'damaged', '1.2.0', [], ['Emberdoor-1.2.0-mac-arm64.zip'], 1]);
    good = true;
    assert.deepEqual(await updater[use](), refusal, 'it does not come back by itself');
    await updater.check();
    assert.notDeepEqual(await updater[use](), refusal);
  }
});

test('no list is older than the app itself, whatever was seen before', async () => {
  for (const [given, reason] of [[{}, null], [{ built: '2027-01-02T00:00:01Z' }, 'stale'], [{ built: '2027-01-01T00:00:00Z' }, null], [{ built: 'never' }, null]]) {
    for (const seen of [undefined, 'a word', ['x'], { stable: 'x' }, { stable: 7 }]) {
      const { updater } = setup({ ...given, prefs: { enabled: true, seen } });
      await updater.check();
      assert.equal(updater.state().reason, reason, JSON.stringify([given, seen]));
    }
  }
});

test('a list that was there and is gone is not taken for no news, and what is latest has a date', async () => {
  const beta = manifest({ channel: 'beta', version: '1.0.0-beta.1', released: '2027-01-01T00:00:00Z', expires: '2027-02-01T00:00:00Z' });
  const prefs = (seen) => ({ enabled: true, channel: 'beta', seen });
  const gone = setup({ feeds: { beta }, prefs: prefs({ stable: '2026-12-01T00:00:00Z' }) });
  await gone.updater.check();
  assert.deepEqual([gone.updater.state().phase, gone.updater.state().reason], ['failed', 'gone']);
  const nonsense = setup({ feeds: { beta }, prefs: prefs({ stable: 'x' }) });
  await nonsense.updater.check();
  assert.equal(nonsense.updater.state().phase, 'current', 'what is not a date says nothing');
  const never = setup({ feeds: { beta }, prefs: prefs({}) });
  await never.updater.check();
  assert.deepEqual([never.updater.state().phase, never.updater.state().asOf], ['current', '2027-01-01T00:00:00Z']);
  const both = setup({ feeds: { beta, stable: manifest() }, current: '1.2.0', prefs: prefs({}) });
  await both.updater.check();
  assert.equal(both.updater.state().asOf, '2027-01-01T00:00:00Z', 'the older of the two');
});

test('a channel chosen while a version is on its way counts: what was found on the other is not offered', async () => {
  const feeds = { stable: manifest(), beta: manifest({ channel: 'beta', version: '2.0.0-beta.1' }) };
  let arrive;
  const { updater, calls } = setup({ feeds, prefs: { enabled: true, channel: 'beta', seen: {} }, slow: () => (arrive ? null : new Promise((resolve) => { arrive = resolve; })) });
  const checking = updater.check();
  await until('the download of the version found has started', () => arrive);
  assert.equal(updater.state().version, '2.0.0-beta.1');
  await updater.change({ channel: 'stable' });
  arrive();
  await checking;
  assert.deepEqual([updater.state().phase, updater.state().version, calls.fetched], ['ready', '1.2.0', ['stable', 'beta', 'stable']]);
  assert.equal(await updater.file(), '/d/Emberdoor-1.2.0-mac-arm64.zip');
});

test('only a yes is a yes, and a choice is written only when it changes something that counts', async () => {
  for (const [prefs, enabled] of [[null, true], [{ enabled: true }, true], [{ enabled: false }, false], [{ enabled: 'no' }, false], [{ enabled: 0 }, false], [{}, false]]) {
    const { updater } = setup({ prefs });
    await updater.load();
    assert.equal(updater.state().enabled, enabled, JSON.stringify(prefs));
  }
  const same = setup();
  await same.updater.change({ enabled: true, channel: 'stable' });
  assert.equal(same.stored(), null);
  const off = setup({ off: 'no-key' });
  await off.updater.change({ enabled: false, channel: 'beta' });
  assert.deepEqual([off.stored(), off.updater.state().enabled], [null, true]);
});

test('what begins, or changes, while the file is compared still stops the restart', async () => {
  let working = false;
  const { updater, calls } = setup({ busy: () => working, intact: () => { working = true; return true; } });
  await updater.check();
  assert.deepEqual(await updater.restart(), { refused: 'busy' });
  const other = setup({ intact: () => { other.updater.change({ channel: 'beta' }); return new Promise((resolve) => { setTimeout(() => resolve(true), 5); }); } });
  await other.updater.check();
  assert.deepEqual(await other.updater.restart(), { refused: 'not-ready' });
  assert.deepEqual([...calls.applied, ...other.calls.applied], []);
});
