/**
 * `emberdoor delivery observe <environment> [--expect <file>] [--before <file>] [--yes]`: what runs there now (REQ-DELIV-049, -063).
 * Node standard library only.
 *
 * It runs the project's own `observe` command, once for each component, and nothing else: it deploys nothing. The command gets
 * EMBERDOOR_ENVIRONMENT and EMBERDOOR_COMPONENT, and prints one digest for each target, one on a line. No line: nothing runs
 * there. Exit 2 or anything it cannot say is could-not-measure.
 *
 * ASKED FIRST. The command stands in a file of the repository, so whoever can change that file could have it run here with what this shell
 * holds. It is shown with the names of the variables that it gets, and it runs only after a yes: of the person at the terminal, or
 * `--yes`, which the printed pipeline writes. It gets the plain variables of a shell and the ones that `credentials` of that environment
 * names, and nothing else.
 *
 * `--expect` is the JSON of `promote` or of an earlier `observe`: the digests that were deployed. `--before` is what ran
 * before. A deploy command that was stopped, or that failed, says nothing about what happened, so the pipeline asks this next:
 *   deployed      every target of every component has the new digest            exit 0
 *   not-deployed  every target still has the old one: the deployment failed     exit 1
 *   mixed         some digests are known and they are neither: go back to the ones of before     exit 1
 *   unknown       somewhere nobody can say what runs. Nothing may be deployed before a person looked   exit 2
 * Without `--expect` the answer is `observed`, exit 0, or `mixed`, exit 1, when the targets of one component differ.
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { saysYes } from './spend.mjs';
import { readTenant } from './tenant.mjs';
import { clean } from './text.mjs';

const DIGEST = /^sha256:[a-f0-9]{64}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const MAX_OUTPUT = 1_000_000;
const MAX_TARGETS = 1000;
const TIME_LIMIT_MS = 120_000;
/** What a program needs to start and to find its own files: no secret has one of these names. */
const PLAIN = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'TMPDIR', 'TEMP', 'TMP', 'CI', 'SystemRoot', 'ComSpec', 'PATHEXT', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ProgramFiles'];
const EXIT = { observed: 0, deployed: 0, 'not-deployed': 1, mixed: 1, unknown: 2, 'could-not-measure': 2 };
const REPORT = { command: 'observe', format: 1, tenant: null, environment: null, components: [], at: null };

const end = (more, verdict, reason = null) => ({ ...REPORT, ...more, verdict, exitCode: EXIT[verdict], reason });

/** The variables for the command. Windows writes some of the plain ones in another case; the name of a credential is exact. */
export function environmentFor(environment, component, env) {
  const [plain, own] = [new Set(PLAIN.map((n) => n.toLowerCase())), environment.credentials ?? []];
  const kept = Object.entries(env).filter(([name]) => plain.has(name.toLowerCase()) || own.includes(name));
  return { ...Object.fromEntries(kept), EMBERDOOR_ENVIRONMENT: environment.id, EMBERDOOR_COMPONENT: component.id };
}

/** Null when it may run, or why not. The command and the names are shown in every case. */
async function asked(ctx, environment, yes) {
  const names = environment.credentials ?? [];
  ctx.tell(`This runs a command of your project: ${clean(JSON.stringify(environment.commands.observe), 2000)}`);
  ctx.tell(`It gets the plain variables of this shell and ${names.length ? `these, by name: ${names.map((n) => clean(n)).join(', ')}` : 'no credential: this environment names none'}.`);
  if (yes) return null;
  if (!ctx.person.interactive) return 'the observe command was not run: nobody is there to say yes. In a pipeline, write --yes';
  return saysYes(await ctx.person.ask('Run it? Write yes: ')) ? null : 'the observe command was not run: the answer was not yes';
}

/** What one component runs: { id, targets: [digest], status: 'pass' | 'could-not-measure', reason }. */
function observeOne(ctx, environment, component, limit) {
  const [program, ...args] = environment.commands.observe;
  const r = spawnSync(program, args, {
    cwd: ctx.root, env: environmentFor(environment, component, ctx.env),
    encoding: 'utf8', timeout: limit, killSignal: 'SIGKILL', maxBuffer: MAX_OUTPUT, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const no = (reason) => ({ id: component.id, targets: [], status: 'could-not-measure', reason });
  if (r.error) return no(r.error.code === 'ETIMEDOUT' ? 'the observe command did not end in time and was stopped' : `the observe command could not be run (${r.error.code ?? 'unknown error'})`);
  if (r.status !== 0) return no(`the observe command ended with exit ${r.status ?? r.signal}`);
  const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > MAX_TARGETS || !lines.every((l) => DIGEST.test(l))) return no('the observe command printed something that is not a digest');
  return { id: component.id, targets: lines, status: 'pass', reason: null };
}

/** The digests of a report of `promote` or `observe`, as a Map; null when it says none, or more than one for a component. */
export function digestsIn(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (data?.command === 'observe') {
    if (!Array.isArray(data.components) || data.verdict === 'could-not-measure') return null;
    const one = data.components.map((c) => [c?.id, [...new Set(c?.targets ?? [])]]);
    return one.every(([id, t]) => ID.test(id ?? '') && t.length <= 1 && t.every((d) => DIGEST.test(d))) ? new Map(one.map(([id, [d = null]]) => [id, d])) : null;
  }
  const list = data?.promotion?.components ?? data?.components;
  if (!Array.isArray(list) || !list.length || !list.every((c) => ID.test(c?.id ?? '') && DIGEST.test(c?.digest ?? ''))) return null;
  const found = new Map(list.map((c) => [c.id, c.digest]));
  return found.size === list.length ? found : null;
}

/** Whether every target of every component has the digest that `wanted` gives it. Nothing runs only where nothing is wanted. */
const allAre = (seen, wanted) => seen.every((c) => {
  const digest = wanted.get(c.id);
  return digest === null ? !c.targets.length : c.targets.length > 0 && c.targets.every((t) => t === digest);
});

/** After a deployment: `seen` of the environment, the digests that were deployed and the ones of before. Pure. */
export function outcomeOfDeploy(seen, expected, before) {
  if (seen.some((c) => c.status !== 'pass')) return 'unknown';
  const mine = seen.filter((c) => expected.has(c.id));
  if (mine.length !== expected.size) return 'unknown';
  if (allAre(mine, expected)) return 'deployed';
  return before && mine.every((c) => before.has(c.id)) && allAre(mine, before) ? 'not-deployed' : 'mixed';
}

const WHY = {
  'not-deployed': 'the digests of before are still there: the deployment failed',
  mixed: 'neither the new digests nor the ones of before are on every target',
  unknown: 'nobody can say what runs there: a person has to look before anything is deployed again',
};

export async function observe(ctx, { key, expect = null, before = null, yes = false }) {
  const read = readTenant(ctx.root, ctx.kernel);
  if (!read.tenant) return end({}, 'could-not-measure', `the delivery file cannot be used: ${read.problems[0].text}`);
  const environment = read.tenant.environments.find((e) => e.id === key);
  const base = { tenant: read.tenant.tenant, environment: clean(key) };
  if (!environment?.commands?.observe) return end(base, 'could-not-measure', 'the delivery file has no such environment, or it has no observe command');
  const file = (name) => { const text = ctx.kernel.readInside(ctx.root, path.resolve(ctx.root, name)); return text === null ? null : digestsIn(text); };
  const [expected, old] = [expect && file(expect), before && file(before)];
  if ((expect && !expected) || (before && !old)) return end(base, 'could-not-measure', 'the file with the digests is not there, or it holds none that can be used');
  const refused = await asked(ctx, environment, yes);
  if (refused) return end(base, 'could-not-measure', refused);
  const here = environment.components ?? read.tenant.components.map((c) => c.id);
  const seen = read.tenant.components.filter((c) => here.includes(c.id)).map((c) => observeOne(ctx, environment, c, ctx.observeLimitMs ?? TIME_LIMIT_MS));
  const more = { ...base, components: seen, at: new Date(ctx.now?.() ?? Date.now()).toISOString().replace(/\.\d+Z$/, 'Z') };
  if (expected) { const outcome = outcomeOfDeploy(seen, expected, old); return end(more, outcome, WHY[outcome] ?? null); }
  const bad = seen.find((c) => c.status !== 'pass');
  if (bad) return end(more, 'could-not-measure', `${bad.id}: ${bad.reason}`);
  const differs = seen.find((c) => new Set(c.targets).size > 1);
  return differs ? end(more, 'mixed', `the targets of ${differs.id} do not run the same digest`) : end(more, 'observed');
}

const WORDS = { observed: 'Observed', deployed: 'Deployed: the new digests are on every target', 'not-deployed': 'Not deployed', mixed: 'Mixed', unknown: 'Unknown, so the environment is halted', 'could-not-measure': 'Could not measure' };
export const renderObserve = (r) => [
  ...r.components.map((c) => `  ${clean(c.id)}: ${c.status === 'pass' ? c.targets.join(', ') || 'nothing runs' : c.reason}`),
  `${WORDS[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`,
].join('\n');
