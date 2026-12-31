/**
 * The pipeline that Emberdoor proposes, for any platform. Node standard library only. Pure.
 *
 *   pipelineFor(tenant, { stacks, exists }) -> { jobs, notes, problems }
 *     exists(path)   whether a file is in the project: for wrappers and files that name a version
 *   job = { id, on: 'change' | 'release' | 'person', only: { job, environment } | null, needs, always, secretsOf: environment | null, approvedBy: 'platform' | null, writesRecord, runsChange, steps }
 *   step = what lib/deploy-job.mjs gives, or { id, use: name, ... } for what each platform does in its own way
 *
 * Who may do what (docs/adr/0009, section 2):
 *   build, functional   run the code of the change. No secret of an environment, no right to write to the repository
 *   record              writes the record. Runs no code of the change, and has no secret of an environment
 *   deploy              has the secrets of one environment. Cannot write to the repository, and runs the default branch's scripts
 * No job calls a model, and nothing runs on a schedule: an event of the project starts each one (REQ-DELIV-021, -058).
 * Where no platform holds production there is no job for it: a person deploys, and the last job says what the evidence is worth.
 */
import { STACK_FILE } from './stack-file.mjs';
import { deployJob, rehearsalJob, resumeJob } from './deploy-job.mjs';

const CHANGE = ['--branch', { from: 'branch' }, '--commit', { from: 'commit' }];
const RELEASE = ['--release', { from: 'release' }, '--commit', { from: 'commit' }];
const ASKED = ['--release', { from: 'release' }];
const COMMIT = ['--commit', { from: 'commit' }];
const job = (more) => ({ needs: [], only: null, always: false, secretsOf: null, approvedBy: null, writesRecord: false, runsChange: false, ...more });

/** The commands that build and test one component, or null when nothing says how. */
function buildOf(component, { stacks, exists }) {
  const s = Object.hasOwn(stacks, component.stack) ? stacks[component.stack] : null;
  if (!s) return component.verify ? { component: component.id, commands: [component.verify], folder: '.', setup: null, output: null } : null;
  const at = (f) => (component.path === '.' ? f : `${component.path}/${f}`);
  const wrapped = s.wrapper && exists(at(s.wrapper)) ? `./${s.wrapper}` : null;
  const version = s.versionFiles.map(at).find(exists) ?? null;
  return {
    component: component.id, folder: component.path, output: at(s.output),
    commands: s.commands.map(([first, ...rest]) => [wrapped ?? first, ...rest]),
    setup: version ? { action: s.setup, with: { ...s.with, [s.versionKey]: version } } : null, noVersion: version === null,
  };
}

const kindsOf = (tenant) => [...new Set(tenant.components.flatMap((c) => (c.results ?? []).map((r) => r.kind)))].sort();
/** A report is made also after red tests: what failed is a fact too. */
const report = (id, args, into, when = 'always') => ({ id, when, emberdoor: [...args, '--json'], into });
const TRUSTED = [{ id: 'code', use: 'default-branch' }, { id: 'emberdoor', use: 'emberdoor' }];
const keep = (name) => ({ id: 'keep', use: 'keep', name });

function buildJob(tenant, builds) {
  return job({
    id: 'build', on: 'change', runsChange: true, publishes: true,
    steps: [
      { id: 'code', use: 'change' },
      ...builds.filter((b) => b.setup).map((b) => ({ id: `setup-${b.component}`, use: 'setup', ...b.setup })),
      ...builds.flatMap((b) => b.commands.map((command, i) => ({ id: `build-${b.component}-${i + 1}`, when: 'good', command, folder: b.folder }))),
      { id: 'emberdoor', use: 'emberdoor', when: 'always' },
      ...kindsOf(tenant).map((kind) => report(`results-${kind}`, ['results', kind, ...COMMIT], `emberdoor-results-${kind}.json`)),
      ...builds.filter((b) => b.output).map((b) => report(`one-build-${b.component}`, ['one-build', b.output], `emberdoor-one-build-${b.component}.json`, 'good')),
      ...tenant.components.filter((c) => c.artifact).map((c) => ({ id: `artifact-${c.id}`, use: 'artifact', component: c.id, kind: c.artifact.kind, name: c.artifact.name, folder: c.path })),
      keep('build'),
    ],
  });
}

/** With a stack file the tests run on the digests of the build, on a stack that is gone after them. Without one the project starts what it wants. */
const endToEndJob = (tenant, hasStack) => (tenant.endToEnd?.command ? [job({
  id: 'end-to-end', on: 'change', needs: ['build'], runsChange: true, pulls: hasStack,
  steps: [
    { id: 'code', use: 'change' }, { id: 'built', use: 'fetch', name: 'build' },
    ...(hasStack ? [{ id: 'emberdoor', use: 'emberdoor' }, { id: 'tests', when: 'good', emberdoor: ['stack', '--yes', '--json'], into: 'emberdoor-stack.json' }]
      : [{ id: 'tests', when: 'good', command: tenant.endToEnd.command, folder: '.' }, { id: 'emberdoor', use: 'emberdoor', when: 'always' }]),
    report('results-end-to-end', ['results', 'end-to-end', ...COMMIT], 'emberdoor-results-end-to-end.json'),
    keep('end-to-end'),
  ],
})] : []);

/** What a job of the record is about: the item of the branch, or the release. A `resume` is about an environment, and nothing waits for it. */
const SUBJECT = { change: ['--branch', { from: 'branch' }], release: ASKED, person: [] };

/**
 * It runs also after a red job: a failure is a fact, and the record has to hold it. Other jobs wait for it, so it is about one task or one
 * release: a red test of somebody else stops nobody here. The rest of the record is brought up to date after that, and its end counts for nothing.
 */
const recordJob = (id, on, needs, subject = SUBJECT[on]) => job({
  id, on, needs, always: true, writesRecord: true,
  steps: [
    ...TRUSTED, ...(needs.length ? [{ id: 'found', use: 'fetch-all' }, { id: 'say', use: 'say-results' }] : []),
    { id: 'reconcile', when: 'good', emberdoor: ['reconcile', ...subject, '--json'], into: 'emberdoor-record.json' },
    ...(subject.length ? [{ id: 'others', when: { after: 'emberdoor' }, emberdoor: ['reconcile', '--json'], into: 'emberdoor-record-others.json', mayFail: true }] : []),
  ],
});

/** The jobs of one environment: deploy, test from outside, and look again. */
function environmentJobs(tenant, environment, { on, needs, ask }) {
  const name = environment.id;
  const { id, steps } = deployJob(tenant, environment, { ask });
  const approvedBy = environment.approval === 'platform' ? 'platform' : null;
  const deploy = job({ id, on, needs, secretsOf: environment, approvedBy, steps: [...TRUSTED, ...steps, keep(`deploy-${name}`)] });
  if (!environment.functional) return [deploy];
  const functional = job({
    id: `functional-${name}`, on, needs: [id], runsChange: true, against: environment,
    steps: [
      { id: 'code', use: 'change' }, { id: 'tests', when: 'good', command: environment.functional.command, folder: '.' },
      { id: 'emberdoor', use: 'emberdoor', when: 'always' },
      report('results-functional', ['results', 'functional', '--environment', name, ...COMMIT], 'emberdoor-results-functional.json'),
      keep(`functional-${name}`),
    ],
  });
  // The tests count only for the digests that were there before and after them (REQ-DELIV-034).
  const look = job({
    id: `look-${name}`, on, needs: [id, functional.id], secretsOf: environment, approvedBy,
    steps: [...TRUSTED, { id: 'deployed', use: 'fetch', name: `deploy-${name}` },
      { id: 'still', when: 'good', emberdoor: ['observe', name, '--yes', '--expect', 'emberdoor-promotion.json', '--json'], into: 'emberdoor-still.json' }, keep(`look-${name}`)],
  });
  return [deploy, functional, look];
}

/** The last job before production: what the person who approves sees, or what there is when nothing holds production. */
const evidenceJob = (production, needs) => job({
  id: 'evidence', on: 'release', needs,
  steps: [...TRUSTED, { id: 'evidence', when: 'good', emberdoor: ['promote', '--check', production.id, ...RELEASE, '--read-only', '--before-approval', '--page'], summary: true }],
});

/** What a person starts by hand: a rehearsal of the way back, never in production, and the end of a halt. */
function byPerson(tenant) {
  const held = (e) => (e.approval === 'platform' ? 'platform' : null);
  const one = (e, what, { id, steps }) => {
    const only = { job: what, environment: e.id };
    const own = job({ id, on: 'person', only, secretsOf: e, approvedBy: held(e), steps: [...TRUSTED, ...steps, keep(id)] });
    return [own, { ...recordJob(`record-${id}`, 'person', [id], what === 'rehearse' ? ASKED : []), only }];
  };
  const hasCommands = (e) => e.commands?.deploy && e.commands?.observe;
  // Where nothing holds production, no job of ours is for it, not even one that only looks.
  const ours = tenant.environments.filter((e) => hasCommands(e) && (e.role !== 'production' || held(e)));
  return [
    ...ours.filter((e) => e.role === 'acceptance').flatMap((e) => one(e, 'rehearse', rehearsalJob(tenant, e, { ask: ASKED }))),
    ...ours.flatMap((e) => one(e, 'resume', resumeJob(e))),
  ];
}

function jobsFor(tenant, builds, hasStack) {
  const inOrder = [...tenant.environments].sort((a, b) => a.order - b.order);
  const withRole = (role) => inOrder.filter((e) => e.role === role);
  const built = [buildJob(tenant, builds), ...endToEndJob(tenant, hasStack)];
  const start = [...built, recordJob('record-build', 'change', built.map((j) => j.id)), recordJob('record-release', 'release', [])];
  /** Every environment waits for the record of what came before it, and is recorded after it. */
  const withEnvironment = (jobs, environment, on, ask, needs = null) => {
    const own = environmentJobs(tenant, environment, { on, ask, needs: needs ?? [jobs.findLast((j) => j.on === on && j.writesRecord).id] });
    return [...jobs, ...own, recordJob(`record-${environment.id}`, on, own.map((j) => j.id))];
  };
  const tested = withRole('development').reduce((jobs, e) => withEnvironment(jobs, e, 'change', CHANGE), start);
  const accepted = withRole('acceptance').reduce((jobs, e) => withEnvironment(jobs, e, 'release', RELEASE), tested);
  const [production] = withRole('production');
  if (!production) return accepted;
  const shown = [...accepted, evidenceJob(production, [accepted.findLast((j) => j.on === 'release' && j.writesRecord).id])];
  return production.approval === 'platform' ? withEnvironment(shown, production, 'release', RELEASE, ['evidence']) : shown;
}

export function pipelineFor(tenant, { stacks, exists }) {
  const builds = tenant.components.map((c) => ({ component: c, build: buildOf(c, { stacks, exists }) }));
  const problems = builds.filter((b) => !b.build).map(({ component: c }) => `the component ${c.id} has the stack ${c.stack}, and nothing says how to build it: give it a \`verify\``);
  if (problems.length) return { jobs: [], notes: [], problems };
  const production = tenant.environments.find((e) => e.role === 'production');
  const hasStack = exists(STACK_FILE);
  const notes = [
    ...(tenant.endToEnd?.command && !hasStack ? [`end-to-end: there is no ${STACK_FILE}, so nothing says that these tests run on what was built, or that their stack is gone after them`] : []),
    ...builds.filter((b) => b.build.noVersion).map(({ component: c }) => `${c.id}: no file says which version of its tool it wants, so the version of the runner is used`),
    ...(production && production.approval !== 'platform' ? ['production: nothing holds it, so no job deploys to it. A person does, after `promote --check`'] : []),
  ];
  return { jobs: [...jobsFor(tenant, builds.map((b) => b.build), hasStack), ...byPerson(tenant)], notes, problems };
}
