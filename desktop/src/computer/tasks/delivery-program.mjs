/**
 * What the record of the delivery engine says of one task: `emberdoor delivery status <item> --json`, offline.
 *
 *   status(project, key) -> { state: 'shown'|'findings'|'unknown', task } | { state: 'could-not-measure', task: null }
 *
 * Exit 1 is an answer of the record: it has a problem, or it does not hold the task. Exit 2, a program that did not
 * end, what is not JSON, and a verdict that does not go with the exit are all "could not measure", never "no".
 */

/** The verdicts that are an answer, each with the exit that it goes with. */
const ANSWERS = Object.freeze({ shown: 0, findings: 1, unknown: 1 });
/** A key of a platform; one that begins with a dash would be read as an option. */
const KEY = /^[A-Za-z0-9#][A-Za-z0-9#_./-]{0,199}$/;
const NOTHING = Object.freeze({ state: 'could-not-measure', task: null });

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

export function createDeliveryProgram({ workbench }) {
  return Object.freeze({
    async status(project, key) {
      if (!KEY.test(key)) return NOTHING;
      const said = await workbench.delivery(project, ['status', key, '--json']);
      const report = said.refused ? null : parsed(said.stdout);
      const verdict = report?.verdict;
      if (!Object.hasOwn(ANSWERS, verdict ?? '') || ANSWERS[verdict] !== said.code || report.exitCode !== said.code) return NOTHING;
      return { state: verdict, task: report.tasks?.find(({ id }) => id === key) ?? null };
    },
  });
}
