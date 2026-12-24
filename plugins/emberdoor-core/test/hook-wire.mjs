/**
 * Read a gate's answer off the wire, both channels.
 *
 * Since 2026-12-05 a PreToolUse deny is exit 2 with the reason on stderr and nothing on stdout
 * (lib/emberdoor.mjs decide(); Claude Code hooks reference, "Exit code 2": exit 2 "routes the same
 * way as deny" and stderr is the reason). `ask` and every other answer stay exit 0 with JSON on
 * stdout and an empty stderr. This turns either into the hookSpecificOutput shape the tests
 * already read, so a test asserts the decision, and this file asserts the channel it came on.
 */
import assert from 'node:assert/strict';

export function hookResult({ stdout, stderr, status, error }, name = 'hook') {
  assert.equal(error, undefined, `${name} failed to spawn: ${error}`);
  if (status === 2) {
    assert.equal(String(stdout).trim(), '', `${name} denied by exit 2 but also wrote stdout: ${stdout}`);
    assert.ok(String(stderr).trim(), `${name} exited 2 with no reason on stderr`);
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: String(stderr).trim(),
      },
    };
  }
  assert.equal(stderr, '', `${name} wrote to stderr: ${stderr}`);
  assert.equal(status, 0, `${name} exited with status ${status}`);
  const trimmed = String(stdout).trim();
  return trimmed ? JSON.parse(trimmed) : null;
}
