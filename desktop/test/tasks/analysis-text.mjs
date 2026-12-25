/** An invented analysis for the tests: whole, in either language, with any of its parts put another way or taken out. */
import { SECTIONS } from '../../src/core/tasks/analysis.mjs';

export const CONDITIONS = '| It is done when | Proof of the code | Proof in the product |\n|---|---|---|\n| **C1.** The customer moves it | From the link to the new time | Move one from a message |\n| **C2.** The old time is free again | It can be booked at once | None: the proof of the code is enough |';

/** `more` puts another text in a section, or takes it out with null. */
export function whole(more = {}, language = 'en') {
  const text = { proofs: CONDITIONS, questions: '- [x] Does it count at once? Yes, said by Marta.', ...more };
  const parts = SECTIONS.filter(({ id }) => text[id] !== null).map(({ id, title }) => `## ${title[language]}\n\n${text[id] ?? `Something about ${id}.`}`);
  return `${['# Move a booking', ...parts].join('\n\n')}\n`;
}
