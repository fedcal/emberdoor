/**
 * What the job that deploys to one environment does, step by step, for any platform. Node standard library only. Pure.
 *
 *   deployJob(tenant, environment, { ask }) -> { id, environment, steps }
 *     ask    the arguments of `promote` that name the release or the task
 *   step = { id, when, emberdoor: [argument], into }          a command of Emberdoor; its JSON goes to the file `into`
 *        | { id, when, command: [argument], component, artifactFrom, minutes, mayFail }   a command of the project
 *   when = 'good'                 everything before it went well (the default of every platform)
 *        | { after: id }          the step `id` went well, whatever happened since
 *        | { after, found, unproven }   as `after`, and either the step `found` ended with exit 1, or it went well and the step
 *                                `unproven` did not end with exit 0: any other code, a limit of time, a kill, no answer.
 *                                It holds also when the run is cancelled during that step
 *
 * The order is the design (REQ-DELIV-045, -046, -049):
 *   before    what runs there now. When nobody can say, nothing is deployed
 *   decide    may it go there? Asked again in this job, so after a person approved, and without writing anything
 *   deploy    each component, one after the other, each with a limit of time. Its exit code decides nothing:
 *             a command that was stopped says nothing about what it did
 *   settled   what runs there is looked at. Only this says whether it was deployed
 *   verify    the project's own test of the environment
 *   back      where the delivery file says so: the digests of before, in the opposite order, when the new ones are not
 *             there, or are there and are not proven good. A verification that gives no answer is no pass: only a
 *             clean one keeps them. Never when nobody could see what runs there: then a person has to
 *   returned  what runs there is looked at again
 * No step deploys twice, and none deploys before the environment was looked at.
 */
const DEFAULT_MINUTES = 30;
export const FILES = Object.freeze({ before: 'emberdoor-before.json', decided: 'emberdoor-promotion.json', after: 'emberdoor-after.json', returned: 'emberdoor-returned.json' });

/** The components of an environment that have something to deploy. */
export const componentsOf = (tenant, environment) => tenant.components.filter((c) => c.artifact && (environment.components ?? [c.id]).includes(c.id));

const deployStep = (environment, id, component, artifactFrom, when) => ({
  id, when, command: environment.commands.deploy, component: component.id, artifactFrom, minutes: environment.timeoutMinutes ?? DEFAULT_MINUTES, mayFail: true,
});

/** Back to the digests of before, the last component first. */
function wayBack(environment, components) {
  if (environment.rollback?.strategy !== 'previous-digest') return [];
  const when = { after: 'decide', found: 'settled', unproven: environment.commands.verify ? 'verify' : null };
  const steps = [...components].reverse().map((c) => deployStep(environment, `back-${c.id}`, c, FILES.before, when));
  return [...steps, { id: 'returned', when, emberdoor: ['observe', environment.id, '--yes', '--expect', FILES.before, '--json'], into: FILES.returned }];
}

/**
 * A rehearsal of the way back (REQ-DELIV-044): the version that is asked for, then the one of before again, and that one is tested.
 * It runs in an environment that is not production, with the commands that production uses. No step after a failed one runs, except the way back.
 */
export function rehearsalJob(tenant, environment, { ask }) {
  const components = componentsOf(tenant, environment);
  const minutes = environment.timeoutMinutes ?? DEFAULT_MINUTES;
  const after = { after: 'decide' };
  return {
    id: `rehearse-${environment.id}`, environment,
    steps: [
      { id: 'before', when: 'good', emberdoor: ['observe', environment.id, '--yes', '--json'], into: FILES.before },
      { id: 'decide', when: 'good', emberdoor: ['promote', '--check', environment.id, ...ask, '--read-only', '--json'], into: FILES.decided },
      ...components.map((c, i) => deployStep(environment, `deploy-${c.id}`, c, FILES.decided, i === 0 ? 'good' : { after: `deploy-${components[i - 1].id}` })),
      { id: 'settled', when: after, emberdoor: ['observe', environment.id, '--yes', '--expect', FILES.decided, '--before', FILES.before, '--json'], into: FILES.after },
      ...[...components].reverse().map((c) => deployStep(environment, `back-${c.id}`, c, FILES.before, after)),
      { id: 'returned', when: after, emberdoor: ['observe', environment.id, '--yes', '--expect', FILES.before, '--json'], into: FILES.returned },
      ...(environment.commands.verify ? [{ id: 'verify', when: 'good', command: environment.commands.verify, minutes }] : []),
    ],
  };
}

/**
 * The end of a halt (REQ-DELIV-046): somebody starts it with a reason, and it is good only when every target could be seen and the environment
 * passes its own test. It deploys nothing. Whether the version that it saw ends the halt is said by lib/environment-runs.mjs.
 */
export const resumeJob = (environment) => ({
  id: `resume-${environment.id}`, environment,
  steps: [
    { id: 'seen', when: 'good', emberdoor: ['observe', environment.id, '--yes', '--json'], into: FILES.after },
    ...(environment.commands.verify ? [{ id: 'verify', when: 'good', command: environment.commands.verify, minutes: environment.timeoutMinutes ?? DEFAULT_MINUTES }] : []),
  ],
});

export function deployJob(tenant, environment, { ask }) {
  const components = componentsOf(tenant, environment);
  const deploys = components.map((c, i) => deployStep(environment, `deploy-${c.id}`, c, FILES.decided, i === 0 ? 'good' : { after: `deploy-${components[i - 1].id}` }));
  const verify = environment.commands.verify ? [{ id: 'verify', when: 'good', command: environment.commands.verify, minutes: environment.timeoutMinutes ?? DEFAULT_MINUTES }] : [];
  return {
    id: `deploy-${environment.id}`, environment,
    steps: [
      { id: 'before', when: 'good', emberdoor: ['observe', environment.id, '--yes', '--json'], into: FILES.before },
      { id: 'decide', when: 'good', emberdoor: ['promote', '--check', environment.id, ...ask, '--read-only', '--json'], into: FILES.decided },
      ...deploys,
      { id: 'settled', when: { after: 'decide' }, emberdoor: ['observe', environment.id, '--yes', '--expect', FILES.decided, '--before', FILES.before, '--json'], into: FILES.after },
      ...verify,
      ...wayBack(environment, components),
    ],
  };
}
