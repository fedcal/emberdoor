/**
 * The way to an agent program, whichever it is. src/computer/agents/claude-session.mjs is the one there is;
 * another program, or Anthropic's own library, would be another file with the same parts.
 *
 *   start({ id, resume, limitUsd })  begins a session and gives back a session with the parts below
 *
 *   send(text)          a message of the person; the only thing that makes a model work
 *   answer(id, yes)     to one call that waits, once; false when it no longer waits
 *   interrupt()         stops the turn and forgets what was queued
 *   stopAgent(id)       stops one agent that is running; false when it is not
 *   end()               stops what this session started, and resolves when it is gone
 *
 * What happens comes out through `onNews`, in the words of stream.mjs and these:
 *   { say: 'ready', signIn, agents }   the program answered: who pays, and which agents exist
 *   { say: 'over', reason, unread }    the program is gone, and why (one of ENDINGS)
 */
export const SESSION_PARTS = Object.freeze(['send', 'answer', 'interrupt', 'stopAgent', 'end']);

/**
 * `ended` by the person, `finished` on its own, `limit` the person's own spending limit; the others are troubles:
 * the program did not start, did not answer, stopped by itself, came without Foundry's gates, or in a mode
 * that does not ask.
 */
export const ENDINGS = Object.freeze(['ended', 'finished', 'limit', 'not-started', 'no-answer', 'crashed', 'no-gates', 'mode']);

export const LONGEST_MESSAGE = 32_000;
export const HIGHEST_LIMIT_USD = 1000;

export const isLimit = (value) => value === null || (Number.isFinite(value) && value > 0 && value <= HIGHEST_LIMIT_USD);
export const isMessage = (text) => typeof text === 'string' && text.trim() !== '' && text.length <= LONGEST_MESSAGE;
