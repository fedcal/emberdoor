/** What makes a text a version of an analysis, whoever wrote it: a person by hand, or the team in a run. */
import { movedNumbers, readAnalysis } from './analysis.mjs';

/** The message of the commit. It names the text of the task that the version was made from. */
export const messageOf = (task, number, digest) => `Analysis of ${task.key}, version ${number}\n\nTask-Text: ${digest}\n`;

/** What a version says and lacks. A number that became another condition is a gap like the others: the proofs would be of something else. */
export function judged({ language, versions, text }) {
  const now = readAnalysis(text, { language });
  if (!now.ok) return now;
  const before = versions.map((one) => (one.text === null ? null : readAnalysis(one.text, { language }))).filter((one) => one?.ok).map(({ conditions }) => conditions);
  return { ...now, missing: [...now.missing, ...movedNumbers(before, now.conditions).map((id) => `number-moved:${id}`)] };
}
