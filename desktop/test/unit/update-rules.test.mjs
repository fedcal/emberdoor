import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, isVersion } from '../../src/core/update/version.mjs';
import { readManifest } from '../../src/core/update/manifest.mjs';
import { nameFor } from '../../src/core/update/packages.mjs';
import { offerFrom } from '../../src/core/update/policy.mjs';

const file = { size: 10, sha256: 'a'.repeat(64) };
const manifest = (over = {}) => ({
  schema: 1, channel: 'stable', version: '1.2.0', released: '2027-01-02T00:00:00Z', expires: '2027-03-03T00:00:00Z', rollout: 100, withdrawn: [],
  plugins: { from: '0.3.5' }, notes: { en: 'Fixes.', it: 'Correzioni.' }, files: { 'darwin-arm64': { name: nameFor('darwin-arm64', over.version ?? '1.2.0'), ...file } }, ...over,
});
const read = (over) => readManifest(JSON.stringify(manifest(over)), 'stable');

test('versions have three numbers and an optional beta, and a beta comes before its release', () => {
  for (const good of ['0.1.0', '1.2.3-beta.1']) assert.ok(isVersion(good), good);
  for (const bad of ['1.2', 'v1.2.3', '1.2.3-rc', '1.2.3+x', '01.2.3', '', undefined]) assert.ok(!isVersion(bad), String(bad));
  const ordered = ['0.9.9', '0.10.0-beta.2', '0.10.0-beta.10', '0.10.0', '0.10.1'];
  for (let i = 1; i < ordered.length; i += 1) {
    assert.ok(compareVersions(ordered[i], ordered[i - 1]) > 0, ordered[i]);
    assert.ok(compareVersions(ordered[i - 1], ordered[i]) < 0, ordered[i]);
  }
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
});

test('a manifest that is not exactly as expected is refused, so that nothing in it can name a place', () => {
  assert.equal(read().version, '1.2.0');
  const wrong = [
    { schema: 2 }, { channel: 'beta' }, { version: '1.2' }, { released: 'yesterday' }, { released: '1' }, { released: '2027-01-02' }, { released: '2027-01-02T00:00:00Z and more' }, { released: '2027-13-02T00:00:00Z' }, { expires: undefined }, { expires: 'later' }, { expires: '2027-01-02T00:00:00Z' }, { expires: '2027-03-04T00:00:00Z' }, { rollout: 101 }, { rollout: -1 },
    { withdrawn: ['x'] }, { files: {} }, { files: { 'darwin-arm64': { ...file, name: '../evil.zip' } } }, { files: { 'darwin-arm64': { ...file, name: nameFor('darwin-arm64', '1.1.0') } } }, { files: { 'darwin-arm64': { ...file, name: 'con.zip' } } },
    { files: { 'darwin-arm64': { ...file, name: 'https://evil.example/x.zip' } } }, { files: { 'darwin-arm64': { ...file, name: nameFor('darwin-arm64', '1.2.0'), sha256: 'short' } } },
    { files: { 'darwin-arm64': { ...file, name: nameFor('darwin-arm64', '1.2.0'), size: 0 } } }, { files: { 'darwin-arm64': { ...file, name: nameFor('darwin-arm64', '1.2.0'), size: 2 ** 40 } } }, { notes: { en: 'only' } },
  ];
  for (const over of wrong) assert.throws(() => read(over), { reason: 'bad-manifest' }, JSON.stringify(over));
  assert.throws(() => readManifest('{', 'stable'), { reason: 'bad-manifest' });
});

const offer = (over = {}, context = {}) => offerFrom([read(over)], { current: '1.1.0', target: 'darwin-arm64', bucket: 50, manual: false, ...context });

test('a later version for this system is offered; the same or an earlier one never', () => {
  assert.equal(offer().offer.version, '1.2.0');
  assert.equal(offer({}, { current: '1.2.0' }).offer, null);
  assert.equal(offer({}, { current: '1.3.0' }).offer, null);
  assert.equal(offer({}, { target: 'linux-x64' }).offer, null);
});

test('a withdrawn version is not offered, and whoever has it is told', () => {
  assert.equal(offer({ withdrawn: ['1.2.0'] }).offer, null);
  assert.equal(offer({ withdrawn: ['1.1.0'] }).installedWithdrawn, true);
  assert.equal(offer().installedWithdrawn, false);
});

test('a staged release reaches the share it names; asking by hand reaches it unless the share is none', () => {
  assert.equal(offer({ rollout: 50 }).offer, null);
  assert.equal(offer({ rollout: 51 }).offer.version, '1.2.0');
  assert.equal(offer({ rollout: 10 }, { manual: true }).offer.version, '1.2.0');
  assert.equal(offer({ rollout: 0 }, { manual: true }).offer, null);
});

test('with two channels the latest of both is offered', () => {
  const beta = readManifest(JSON.stringify(manifest({ channel: 'beta', version: '1.3.0-beta.1' })), 'beta');
  const context = { current: '1.1.0', target: 'darwin-arm64', bucket: 0, manual: false };
  assert.equal(offerFrom([read(), beta], context).offer.version, '1.3.0-beta.1');
  assert.equal(offerFrom([read({ version: '1.3.0' }), beta], context).offer.version, '1.3.0');
});

test('the notes keep their lines, and what is hidden in them is shown as a mark', () => {
  assert.equal(read({ notes: { en: 'One\r\nTwo\n\n\n\n\nThree\u202e\u200b', it: 'x' } }).notes.en, 'One\nTwo\n\nThree\ufffd\ufffd');
});
