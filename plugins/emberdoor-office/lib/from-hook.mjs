/** What Claude Code tells a hook, reduced to an event of the office. Everything not named here is left behind. */
import { createHash } from 'node:crypto';
import { readEvent, VERSION } from './office-event.mjs';

const COPIED = ['session_id', 'agent_id', 'agent_type', 'tool_name', 'tool_use_id', 'duration_ms', 'task_id'];

/** `error` of StopFailure is a closed list in the hooks reference; the message beside it is never read. */
const FAILURES = {
  rate_limit: 'limit', billing_error: 'limit',
  authentication_failed: 'sign-in', oauth_org_not_allowed: 'sign-in', account_on_hold: 'sign-in', cloud_credential_error: 'sign-in',
};
const failure = (error) => (typeof error === 'string' && Object.hasOwn(FAILURES, error) ? FAILURES[error] : 'failed');
const SAID = {
  PermissionRequest: () => ({ waiting_for: 'permission' }),
  PermissionDenied: () => ({ outcome: 'refused' }),
  PostToolUseFailure: () => ({ outcome: 'failed' }),
  StopFailure: (input) => ({ outcome: failure(input.error) }),
};

/** Says "the same project" without saying which. A hash of a path can be guessed by who knows the path. */
export const projectMark = (folder) => createHash('sha256').update(folder).digest('hex').slice(0, 16);

/** The event in a hook's input, or null when there is none to record. */
export function fromHook(input, { ts, projectDir } = {}) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return null;
  const event = input.hook_event_name;
  const folder = projectDir || input.cwd;
  return readEvent({
    ...Object.fromEntries(COPIED.filter((name) => name in input).map((name) => [name, input[name]])),
    v: VERSION, ts, event,
    ...(typeof folder === 'string' && folder ? { project: projectMark(folder) } : {}),
    ...(typeof event === 'string' && Object.hasOwn(SAID, event) ? SAID[event](input) : {}),
  });
}
