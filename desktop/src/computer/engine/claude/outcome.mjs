/**
 * What the first message has to show, and how a run ended, out of the fields that the documentation of Claude Code names
 * (docs/engine.md). A text that the program writes for people is never read for it.
 */
import { PRODUCT } from '../../../core/identity.mjs';
import { MODE } from './options.mjs';

const isCore = (name) => typeof name === 'string' && (name === PRODUCT.plugin || name.startsWith(`${PRODUCT.plugin}@`));
const listOf = (value) => (Array.isArray(value) ? value : []);

export const isFirst = ({ type, subtype }) => type === 'system' && subtype === 'init';

/**
 * Why this run may not work, or null: another mode, or without the plugin that has the gates. The plugin can be among those
 * that loaded and among the errors too, when a part of it is missing: that part can be the gates. A plugin that is there
 * without the skill of the phase is too old for the work. When the program lists no commands at all, nobody knows it.
 * `version` is the one that was checked, or null when that was not known: another one was not looked at, and gets no work.
 */
export function wrongIn({ permissionMode, plugins, plugin_errors: errors, slash_commands: commands, claude_code_version: now }, skill, version = null) {
  if (permissionMode !== MODE) return 'mode';
  const hasLoaded = listOf(plugins).some((one) => isCore(one?.name)) && !listOf(errors).some((one) => isCore(one?.plugin));
  const hasSkill = !Array.isArray(commands) || commands.some((name) => name === skill || name === `/${skill}`);
  if (!hasLoaded || !hasSkill) return 'plugins-missing';
  return version === null || now === version ? null : 'changed';
}
/** The mode can change while it works, and then the program says so. */
export const hasOtherMode = ({ type, subtype, permissionMode }) => type === 'system' && subtype === 'status' && permissionMode !== undefined && permissionMode !== MODE;

/** What stopped an answer of the main conversation, as the program names it, and what it means here. */
const STOPPED_BY = Object.freeze({ authentication_failed: 'signed-out', oauth_org_not_allowed: 'signed-out', billing_error: 'limit', rate_limit: 'limit' });
const isOfMain = ({ parent_tool_use_id: parent, agent_id: agent }) => (parent ?? null) === null && agent === undefined;

/**
 * Follows what the program says of its work. `hear` gives back the news for the port, or null: what a result says of the
 * phase. When something outside has cut the work short there is no such news, and `ended` says what it was.
 */
export function createOutcome() {
  /** Why the service answered nothing the last time, until it answers again. */
  let cut = null;
  let hasNoAnswer = false;
  let last = null;

  function hearResult({ subtype, is_error: isError }) {
    if (subtype === 'success' && isError === false) { cut = null; last = 'completed'; return { kind: 'phase-ended', status: 'completed' }; }
    if (subtype === 'error_max_budget_usd') cut = 'limit';
    else if (cut === null && hasNoAnswer) cut = 'no-network';
    last = 'failed';
    return cut === null ? { kind: 'phase-ended', status: 'failed' } : null;
  }
  return {
    hear(message) {
      const { type, subtype } = message;
      if (type === 'result') return hearResult(message);
      if (type === 'system' && subtype === 'api_retry') hasNoAnswer = message.error_status === null;
      if (type === 'system' && subtype === 'model_refusal_no_fallback') cut = 'refused';
      if (type === 'assistant' && isOfMain(message)) {
        if (message.error === undefined) { cut = null; hasNoAnswer = false; } else cut = STOPPED_BY[message.error] ?? cut;
      }
      return null;
    },
    /** One of ENDINGS. `code` is that of the program: 0 when it says that all went well, and null when it was ended. */
    ended: (code) => cut ?? (last === 'completed' && code === 0 ? 'finished' : 'program-ended'),
  };
}
