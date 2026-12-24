// The counts the home page prints, and the rule that none of them may be silently zero or absent.

/** Rows of the generated gates index, one per gate. The site is served from the root of its domain. */
export const countGateRows = (indexText) =>
  (indexText.match(/^\| \[`[^`]+`\]\(\/en\/reference\/gates\//gm) ?? []).length;

const positive = (n) => Number.isInteger(n) && n > 0;

/** What is wrong with a status object; empty when every expected count is there. */
export function statusProblems(status, gatePages) {
  const { gates, pluginCount, plugins = [], roadmap = {}, tests = {} } = status;
  const sum = (key) => plugins.reduce((total, p) => total + p[key], 0);
  return [
    !positive(gates) && `gates is ${gates}`,
    gates !== gatePages && `the gates index has ${gates} rows for ${gatePages} gate pages`,
    !positive(pluginCount) && `pluginCount is ${pluginCount}`,
    !positive(sum('agents')) && 'no agent was counted',
    !positive(sum('skills')) && 'no skill was counted',
    ...plugins.filter((p) => !p.version).map((p) => `${p.id} has no version`),
    !positive(roadmap.ticked) && `roadmap.ticked is ${roadmap.ticked}`,
    !positive(roadmap.total) && `roadmap.total is ${roadmap.total}`,
    !positive(tests.passed) && `tests.passed is ${tests.passed}`,
    !Number.isInteger(tests.failed) && `tests.failed is ${tests.failed}`,
  ].filter(Boolean);
}
