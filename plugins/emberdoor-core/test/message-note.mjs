/**
 * The note of the `commit-message` gate, for the tests of the other gates. The gate is on in a new project (D75), so a
 * commit whose subject does not follow the form runs with a note. A note decides nothing: a test that asks whether
 * another gate stops an ordinary commit counts it as no opinion, and only this one. test/commit-message.test.mjs tests it.
 */
const NOTE = /^Emberdoor gate `commit-message` let this command run and has a note about it\.\n/;

/** Is this `hookSpecificOutput` the note of `commit-message` and nothing else? */
export const isMessageNote = (h) => Boolean(h) && Object.keys(h).every((k) => ['hookEventName', 'additionalContext'].includes(k))
  && NOTE.test(h.additionalContext) && h.additionalContext.split('Emberdoor gate `').length === 2;

/** What a hook wrote, '' when that is only this note. */
export function besidesMessageNote(said) {
  let answer = null;
  try { answer = JSON.parse(said); } catch { return said; }
  const { hookSpecificOutput, ...rest } = answer ?? {};
  return isMessageNote(hookSpecificOutput) && !Object.keys(rest).length ? '' : said;
}
