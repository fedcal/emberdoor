/**
 * The sessions of this computer, as `claude agents --json --all` gives them: the documented way to read
 * them from another program (https://code.claude.com/docs/en/agent-view, read 2026-12-24). It says what a
 * session is doing at the moment it is asked, and nothing of the agents inside it.
 *
 * A session's name is left out: Claude Code can make it from the conversation.
 */
const WAITS = { 'permission prompt': 'permission', 'input needed': 'input' };
const BY_STATE = { working: 'active', blocked: 'waiting', done: 'idle', failed: 'ended', stopped: 'ended' };
const BY_STATUS = { busy: 'active', waiting: 'waiting', idle: 'idle' };

function readOne(entry) {
  const id = entry?.sessionId ?? entry?.id;
  if (typeof id !== 'string' || typeof entry.cwd !== 'string') return null;
  const shown = BY_STATE[entry.state] ?? BY_STATUS[entry.status] ?? 'unknown';
  return Object.freeze({
    id, path: entry.cwd, kind: entry.kind === 'background' ? 'background' : 'interactive', alive: Number.isInteger(entry.pid), shown,
    waitingFor: shown === 'waiting' ? WAITS[entry.waitingFor] ?? 'other' : null, since: Number.isFinite(entry.startedAt) ? entry.startedAt : null,
  });
}

/** The sessions, or null when the text is not a list: "none" and "not known" are not the same. */
export function readSessionList(text) {
  let list;
  try { list = JSON.parse(text); } catch { return null; }
  return Array.isArray(list) ? list.map(readOne).filter(Boolean) : null;
}
