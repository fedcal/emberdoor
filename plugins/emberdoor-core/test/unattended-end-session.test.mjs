/**
 * How the launcher ends a session (ROADMAP M136). Windows is played: no session was ever ended on a real one.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { sessionEnder } from '../lib/unattended/end-session.mjs';

/** A child that notes the signals it gets, and an ender whose timer is moved by hand. */
function played({ platform = 'linux', env = {}, status = 0, exitCode = null, signalCode = null } = {}) {
  const did = [];
  const child = { pid: 4242, exitCode, signalCode, kill: (signal) => { did.push(signal); return true; } };
  const timers = [];
  const ender = sessionEnder(child, {
    platform, env, run: (tool, args) => { did.push([tool, ...args].join(' ')); return { status }; },
    later: (then) => timers.push(then), cancel: () => timers.splice(0),
  });
  return { child, did, ender, ring: () => timers.splice(0).forEach((then) => then()) };
}
const TASKKILL = 'C:\\Windows\\System32\\taskkill.exe /PID 4242 /T /F';

describe('the end of a session', () => {
  test('it is asked once, and killed only when it did not end', () => {
    const p = played();
    p.ender.end(); p.ender.end();
    assert.deepEqual(p.did, ['SIGTERM']);
    p.ring();
    assert.deepEqual(p.did, ['SIGTERM', 'SIGKILL']);
  });

  for (const platform of ['linux', 'win32']) {
    for (const ended of [{ exitCode: 0 }, { signalCode: 'SIGTERM' }]) {
      test(`${platform}: a session that has ended (${Object.keys(ended)[0]}) gets nothing: its number may be another program's`, () => {
        const p = played({ platform, ...ended });
        p.ender.end(); p.ring();
        assert.deepEqual(p.did, []);
      });
    }
  }

  test('one that ends after it was asked is not killed', () => {
    const p = played();
    p.ender.end();
    p.child.signalCode = 'SIGTERM';
    p.ring();
    assert.deepEqual(p.did, ['SIGTERM']);
  });

  test('Windows: the whole tree at once, by the full path of taskkill, because ending cmd.exe alone leaves claude running', () => {
    const p = played({ platform: 'win32' });
    p.ender.end(); p.ender.end();
    assert.deepEqual(p.did, [TASKKILL]);
    const other = played({ platform: 'win32', env: { SYSTEMROOT: 'D:\\Win' } });
    other.ender.end();
    assert.match(other.did[0], /^D:\\Win\\System32\\taskkill\.exe /);
  });

  test('Windows: when taskkill cannot, the program that was started is ended at least', () => {
    const p = played({ platform: 'win32', status: 1 });
    p.ender.end();
    assert.deepEqual(p.did, [TASKKILL, 'SIGKILL']);
  });
});
