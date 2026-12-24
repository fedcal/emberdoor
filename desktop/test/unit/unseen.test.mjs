import { test } from 'node:test';
import assert from 'node:assert/strict';
import unseen from '../quiet/unseen.cjs';

/** The processes of a check on Linux: check.sh, xvfb-run with its Xvfb, npm, the tests, the app. */
const PROCESSES = { 1: ['init', 0], 10: ['check.sh', 1], 20: ['xvfb-run', 10], 21: ['Xvfb', 20], 30: ['npm', 20], 40: ['node', 30], 50: ['electron', 40], 60: ['Xvfb', 40], 70: ['Xorg', 1], 80: ['xvfb-run', 1], 81: ['Xvfb', 80] };
const LOCKS = { 99: 21, 77: 60, 0: 70, 98: 81 };
function read(file) {
  const [, number] = /^\/tmp\/\.X(\d+)-lock$/.exec(file) ?? [];
  if (number && LOCKS[number]) return `      ${LOCKS[number]}\n`;
  const [, id, what] = /^\/proc\/(\d+)\/(comm|status)$/.exec(file) ?? [];
  if (!PROCESSES[id]) throw Object.assign(new Error(file), { code: 'ENOENT' });
  const [name, parent] = PROCESSES[id];
  return what === 'comm' ? `${name}\n` : `Name:\t${name}\nPid:\t${id}\nPPid:\t${parent}\n`;
}
const says = (env = {}, platform = 'linux') => unseen.isUnseen({ platform, env: { UNSEEN_DISPLAY: '1', DISPLAY: ':99', ...env }, pid: 50, read });

test('a window is shown only on the display that xvfb-run has started above the app', () => {
  assert.equal(says(), true);
  assert.equal(says({ DISPLAY: ':99.0' }), true);
  const seen = { 'a person\'s': { DISPLAY: ':0' }, 'an Xvfb of somebody else': { DISPLAY: ':77' }, 'an xvfb-run that is not above': { DISPLAY: ':98' }, 'none with this number': { DISPLAY: ':5' }, 'on another computer': { DISPLAY: 'there:99' }, 'no display': { DISPLAY: undefined }, 'a Wayland one beside it': { WAYLAND_DISPLAY: 'wayland-0' }, 'not asked for': { UNSEEN_DISPLAY: undefined }, 'another word': { UNSEEN_DISPLAY: 'yes' } };
  for (const [what, env] of Object.entries(seen)) assert.equal(says(env), false, what);
});

test('on macOS and Windows the variable means nothing', () => {
  for (const platform of ['darwin', 'win32']) assert.equal(says({}, platform), false);
});
