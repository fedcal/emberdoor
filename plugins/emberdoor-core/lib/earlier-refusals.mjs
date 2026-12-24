/**
 * What the completion gate refused up to 0.3.5, and still refuses (ROADMAP M94, sixth review).
 *
 * The phrase gate (lib/verify-phrase.mjs) refuses the first stop of a turn whose message holds one of a
 * short list of English phrases while no test, build or lint command it knows ended without an error.
 * The gate of today reads more, and where the record leaves room it warns or says nothing. A person
 * who relied on the refusal would lose it, so this is asked first, on the words and the lines the old
 * gate read, and only a run that proves the claim is a way out: not a negative word in the sentence,
 * not "not run" beside the claim, not an unknown stack. That gate never judged a subagent, nor a
 * continuation it had forced itself. `test/verify-gate-floor.test.mjs` compares the two.
 */
import { phraseGate, CLAIM } from './verify-phrase.mjs';
import { lastLines } from './transcript.mjs';

/** What the phrase gate reads of a transcript. */
const LINES = 400;

/**
 * @param {object} input  what the runtime handed the hook
 * @returns {string|null} the phrase for which the old gate refuses this stop, or null
 */
export function refusedBefore(input) {
  if (input.hook_event_name === 'SubagentStop' || input.stop_hook_active === true) return null;
  const message = String(input.last_assistant_message || '');
  const phrase = CLAIM.exec(message)?.[0];
  if (!phrase) return null;
  let lines;
  try { lines = lastLines(input.transcript_path, LINES); } catch { return null; } // it never blocked on a transcript it could not read
  return phraseGate({ message, lines }) === 'unverified' ? phrase : null;
}

/** The decision for such a stop: every kind nothing proves is refused, and so is a pass whose output leaves a doubt. */
export function heldTo({ verdicts, blocking, open }) {
  const doubted = Object.keys(verdicts).filter((k) => verdicts[k].verdict === 'verified' && verdicts[k].run?.outputDoubt);
  const judged = Object.fromEntries(doubted.map((k) => [k, { ...verdicts[k], verdict: 'unread', doubt: `\`${verdicts[k].run.command}\` exited 0, and ${verdicts[k].run.outputDoubt}` }]));
  return { verdicts: { ...verdicts, ...judged }, blocking: [...blocking, ...open, ...doubted], open: [] };
}
