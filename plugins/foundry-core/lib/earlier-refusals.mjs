/**
 * What the completion gate refused before it could read a line (ROADMAP M94, fourth review).
 *
 * The phrase gate (lib/verify-phrase.mjs) knew few test commands by their words and refused a claim
 * when none of them ran: `rake test`, `tox` or `echo x && npm test` were no test to it. The gate of today
 * knows them, and where their result is in doubt it warns. A person who relied on the refusal would
 * lose it, so it stays: what the phrase gate refuses is refused, unless the work is proved. That gate
 * never judged a subagent, nor a continuation it had forced itself.
 */
import { phraseGate } from './verify-phrase.mjs';

/**
 * @param {object} input  what the runtime handed the hook
 * @param {string[]} lines  the end of the transcript, already read
 */
export function refusedBefore(input, lines) {
  if (input.hook_event_name === 'SubagentStop' || input.stop_hook_active === true) return false;
  return phraseGate({ message: input.last_assistant_message, lines }) === 'unverified';
}
