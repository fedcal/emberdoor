/**
 * F04: which result of a check is the one of the tests, of weak code, of weak dependencies and of secrets. A name counts only
 * when it is exactly the name of a tool or of an action in the lists below, or when the project gives it in its configuration.
 * Words are not compared: "dependency-licence-audit" and "secret-rotation-check" hold the right words and mean something
 * else. Every other name is a question. Node standard library only.
 */
import path from 'node:path';
import { artefacts, invalid } from './artefacts.mjs';
import { isDay } from './catalogue.mjs';
import { joined, state } from './flow-state.mjs';
import { setting } from './settings.mjs';

const KEY = 'standards.buildChecks';
/** The exact names of tools, and of actions that mean one thing only. */
export const KINDS = {
  tests: { name: 'tests', known: ['test', 'tests', 'unit-test', 'unit-tests', 'integration-test', 'integration-tests', 'e2e', 'e2e-test', 'e2e-tests', 'npm-test', 'vitest', 'jest', 'mocha', 'pytest', 'junit', 'playwright', 'cypress', 'phpunit', 'rspec', 'xunit', 'nunit', 'go-test', 'cargo-test', 'dotnet-test'] },
  weakCode: { name: 'a search for weak code', known: ['sast', 'codeql', 'codeql-action', 'semgrep', 'bandit', 'gosec', 'brakeman', 'spotbugs'] },
  weakDependencies: { name: 'a search for weak dependencies', known: ['sca', 'dependency-audit', 'dependency-check', 'dependency-review', 'dependency-review-action', 'osv-scanner', 'trivy', 'grype', 'govulncheck', 'npm-audit', 'pnpm-audit', 'yarn-audit', 'pip-audit', 'cargo-audit', 'composer-audit', 'bundler-audit'] },
  secrets: { name: 'a search for secrets', known: ['secret-scan', 'secret-scanning', 'gitleaks', 'gitleaks-action', 'trufflehog', 'detect-secrets', 'ggshield', 'secretlint'] },
};
const PASSED = ['pass', 'review'];

/** The names that the project gives, by kind: { value } or { why }. */
function ownNames(project) {
  const { value, why } = setting(project, KEY);
  if (why || value === undefined) return { why, value: {} };
  const fine = value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(value).every(([k, all]) => Object.hasOwn(KINDS, k) && Array.isArray(all) && all.every((id) => typeof id === 'string' && id));
  return fine ? { value } : { why: `${KEY} in .emberdoor/config.json must give lists of check names under ${Object.keys(KINDS).join(', ')}` };
}

function kindState(project, [key, kind], { results, names, strangers }) {
  const mine = names[key] ? results.filter((a) => names[key].includes(a.value.checkId)) : results.filter((a) => kind.known.includes(a.value.checkId));
  if (!mine.length) {
    const lacking = `no result of ${kind.name} from ${project.from} to ${project.on}`;
    if (names[key] || !strangers.length) return state('gap', { why: lacking });
    return state('undetermined', { ask: `${lacking} has a name that this knows. Is it one of ${strangers.join(', ')}? Write its name in ${KEY}.${key} of .emberdoor/config.json, or an empty list when there is none.` });
  }
  const records = mine.map((a) => a.file);
  const ran = mine.filter((a) => a.value.status !== 'could-not-measure').sort((a, b) => a.value.finishedAt.localeCompare(b.value.finishedAt));
  if (!ran.length) return state('undetermined', { ask: `Why did ${kind.name} never give an answer? Each result says that it could not measure.`, records });
  const last = ran.at(-1).value;
  if (!PASSED.includes(last.status)) return state('undetermined', { ask: `The last result of ${kind.name}, of ${last.finishedAt.slice(0, 10)}, is a failure. What was done about it?`, records });
  return state('evidence-complete', { records });
}

/** The state of F04: one result of each kind in the period, and the last one of each did not fail. */
export function buildChecks(project) {
  const found = artefacts(project, ['check-result.v1']);
  if (!found.length) return state('gap', { why: 'no check-result.v1 in .emberdoor/blackboard or docs: no build left the result of a check' });
  const { value: names, why } = ownNames(project);
  if (why) return state('could-not-measure', { why });
  const wrong = found.flatMap((a) => (a.why ? [state('could-not-measure', { why: a.why })] : invalid(project, a).map((w) => state('gap', { why: w, records: a.file }))));
  const valid = found.filter((a) => a.value && !invalid(project, a).length);
  // The contract takes any time that JavaScript can read, "12/15/2026" too, and that cannot be compared with a period.
  const undated = valid.filter((a) => !isDay(a.value.finishedAt.slice(0, 10))).map((a) => state('could-not-measure', { why: `${path.relative(project.root, a.file)}: finishedAt does not begin with a day as YYYY-MM-DD` }));
  const results = valid.filter((a) => a.value.finishedAt.slice(0, 10) >= project.from && a.value.finishedAt.slice(0, 10) <= project.on);
  const claimed = Object.values(names).flat();
  const strangers = [...new Set(results.map((a) => a.value.checkId))].filter((id) => !claimed.includes(id) && !Object.entries(KINDS).some(([k, kind]) => !names[k] && kind.known.includes(id))).sort().slice(0, 10);
  return joined([...wrong, ...undated, ...Object.entries(KINDS).map((entry) => kindState(project, entry, { results, names, strangers }))]);
}
