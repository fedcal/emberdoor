/**
 * F04: which result of a check is the one of the tests, of weak code, of weak dependencies and of secrets. The name of a
 * check is read word by word against tools and pairs of words that we know, never by a part of a word: "disaster-recovery"
 * holds "sast". A name that nobody knows is a question, and the project settles it in its configuration. Node standard
 * library only.
 */
import { artefacts, invalid } from './artefacts.mjs';
import { joined, state } from './flow-state.mjs';
import { setting } from './settings.mjs';

const KEY = 'standards.buildChecks';
const LOOK = ['scan', 'scanning', 'audit', 'check', 'review', 'analysis', 'detection'];
const both = (first, second) => first.flatMap((a) => second.map((b) => [a, b]));
/** Each entry is a whole word, or words that must all be there. */
const KINDS = {
  tests: { name: 'tests', known: ['vitest', 'jest', 'mocha', 'pytest', 'junit', 'playwright', 'cypress', 'phpunit', 'rspec', 'xunit', 'nunit', 'e2e', ...both(['unit', 'integration', 'regression', 'acceptance', 'functional'], ['test', 'tests'])], alone: ['test', 'tests'] },
  weakCode: { name: 'a search for weak code', known: ['sast', 'codeql', 'semgrep', 'bandit', 'gosec', 'brakeman', 'spotbugs', ...both(['code'], ['scan', 'scanning'])], alone: [] },
  weakDependencies: { name: 'a search for weak dependencies', known: ['sca', 'osv', 'trivy', 'grype', 'snyk', 'dependabot', ...both(['npm', 'pnpm', 'yarn', 'pip', 'cargo', 'composer', 'bundler'], ['audit']), ...both(['dependency', 'dependencies'], [...LOOK, 'vulnerable', 'vulnerability', 'vulnerabilities'])], alone: [] },
  secrets: { name: 'a search for secrets', known: ['gitleaks', 'trufflehog', ...both(['secret', 'secrets'], LOOK)], alone: ['secret', 'secrets'] },
};
const PASSED = ['pass', 'review'];

const knows = ({ known, alone }, checkId) => {
  const words = new Set(String(checkId).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  return alone.includes(checkId) || known.some((k) => [k].flat().every((w) => words.has(w)));
};

/** The names that the project gives, by kind: { value } or { why }. */
function ownNames(project) {
  const { value, why } = setting(project, KEY);
  if (why || value === undefined) return { why, value: {} };
  const fine = value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(value).every(([k, all]) => Object.hasOwn(KINDS, k) && Array.isArray(all) && all.every((id) => typeof id === 'string' && id));
  return fine ? { value } : { why: `${KEY} in .emberdoor/config.json must give lists of check names under ${Object.keys(KINDS).join(', ')}` };
}

function kindState(project, [key, kind], { results, names, strangers }) {
  const mine = names[key] ? results.filter((a) => names[key].includes(a.value.checkId)) : results.filter((a) => knows(kind, a.value.checkId));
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
  const results = found.filter((a) => a.value && !invalid(project, a).length && a.value.finishedAt.slice(0, 10) >= project.from && a.value.finishedAt.slice(0, 10) <= project.on);
  const claimed = Object.values(names).flat();
  const strangers = [...new Set(results.map((a) => a.value.checkId))].filter((id) => !claimed.includes(id) && !Object.entries(KINDS).some(([k, kind]) => !names[k] && knows(kind, id))).sort().slice(0, 10);
  return joined([...wrong, ...Object.entries(KINDS).map((entry) => kindState(project, entry, { results, names, strangers }))]);
}
