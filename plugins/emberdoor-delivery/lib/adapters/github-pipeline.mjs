/**
 * The pipeline of lib/pipeline.mjs as a workflow of GitHub Actions. Node standard library only. It gives a text and writes nothing.
 *
 *   render(jobs, { tenant, actions, emberdoorAt, emberdoorFrom, version, notes }) -> text
 *
 * No value of an event or of the delivery file is put into a shell line as it is: events come in as environment variables, and an
 * argument is quoted for the shell. An argument with `${{` is refused, because the platform would replace it before any shell reads it.
 *
 * HOW EMBERDOOR GETS THERE (docs/adr/0009, section 2). Its public repository is fetched at one full commit, and what is there is compared
 * with that commit before each use: another commit or a changed file ends the job with exit 2. The runner needs git and Node, and no Claude Code.
 */
export const PIPELINE_FILE = '.github/workflows/emberdoor-delivery.yml';
export const PUBLIC_REPOSITORY = 'https://github.com/fedcal/emberdoor';

const EVENTS = {
  change: "github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository",
  release: "github.event_name == 'release'",
  person: "github.event_name == 'workflow_dispatch'",
};
/** The values of the event that a step may use, as names of environment variables. */
const FROM = { branch: 'EMBERDOOR_BRANCH', commit: 'EMBERDOOR_COMMIT', release: 'EMBERDOOR_RELEASE' };
const EVENT_ENV = {
  change: { EMBERDOOR_BRANCH: '${{ github.head_ref }}', EMBERDOOR_COMMIT: '${{ github.event.pull_request.head.sha }}' },
  release: { EMBERDOOR_RELEASE: '${{ github.event.release.tag_name }}', EMBERDOOR_COMMIT: '${{ github.sha }}' },
  person: { EMBERDOOR_RELEASE: '${{ inputs.release }}', EMBERDOOR_COMMIT: '${{ github.sha }}' },
};
/** The ids are the ones of the delivery file: small letters, digits and hyphens. */
const onlyFor = (only) => (only ? ` && inputs.job == '${only.job}' && inputs.environment == '${only.environment}'` : '');
/** What a person fills in to start a job by hand. The reason stays in the run, beside the name of who started it. */
const formOf = (jobs) => {
  const asked = jobs.filter((j) => j.only);
  const choice = (description, key) => ({ description, required: true, type: 'choice', options: [...new Set(asked.map((j) => j.only[key]))] });
  return {
    job: choice('What to do', 'job'), environment: choice('Where', 'environment'),
    release: { description: 'For a rehearsal: the release to deploy and to take back', required: false, type: 'string' },
    reason: { description: 'Why', required: true, type: 'string' },
  };
};
const READS = { contents: 'read', actions: 'read', checks: 'read', deployments: 'read', issues: 'read', 'pull-requests': 'read', statuses: 'read' };
const TOKEN = '${{ github.token }}';
const HOME = '"$RUNNER_TEMP/emberdoor"';
const TOOL = `node ${HOME}/plugins/emberdoor-core/bin/emberdoor.mjs delivery`;

export class PipelineError extends Error { constructor(what) { super(what); this.name = 'PipelineError'; } }

/** One word for the shell. A value of the event is a variable; everything else is quoted and stays as it is written. */
function word(value) {
  if (typeof value === 'object') return `"$${FROM[value.from]}"`;
  return /^[A-Za-z0-9_./:=@%+-]+$/.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`;
}
const line = (args) => args.map(word).join(' ');

/** Nothing of the project may hold an expression: the platform would replace it everywhere, in a comment too. */
function withoutExpressions(value) {
  if (typeof value === 'string' && value.includes('${{')) throw new PipelineError('the delivery file holds an expression of the platform (`${{`)');
  if (value && typeof value === 'object') Object.values(value).forEach(withoutExpressions);
}

/** Asked before every use, because a step of the project may have run since. */
const SAME = [
  `test "$(git -C ${HOME} rev-parse HEAD)" = "$EMBERDOOR_AT" || { echo "Emberdoor is not at the commit of this pipeline" >&2; exit 2; }`,
  `test -z "$(git -C ${HOME} -c core.fsmonitor= status --porcelain --ignored --untracked-files=all || echo unknown)" || { echo "a file of Emberdoor was changed" >&2; exit 2; }`,
].join('\n');
const FETCH = [
  `git init --quiet ${HOME}`,
  `git -C ${HOME} fetch --quiet --depth 1 "$EMBERDOOR_FROM" "$EMBERDOOR_AT" || exit 2`,
  `git -C ${HOME} checkout --quiet --detach FETCH_HEAD || exit 2`,
  SAME,
].join('\n');

/** The condition of a step. A result is told by its exit code: 1 is a finding, 2 is that nobody knows. */
function conditionOf(when) {
  if (when === 'always') return '${{ !cancelled() }}';
  if (!when || when === 'good') return null;
  if (!when.found) return `\${{ !cancelled() && steps.${when.after}.outcome == 'success' }}`;
  // `always()`: a run that is cancelled while the new version is being verified takes it back as well. The outcome is asked, and
  // not the exit code, because a step that was stopped writes no output.
  const unproven = when.unproven ? ` || (steps.${when.found}.outcome == 'success' && steps.${when.unproven}.outcome != 'success')` : '';
  return `\${{ always() && steps.${when.after}.outcome == 'success' && (steps.${when.found}.outputs.exit == '1'${unproven}) }}`;
}
/** Run it, keep its exit code for the conditions of later steps, and end with it. */
const kept = (command) => `code=0\n${command} || code=$?\necho "exit=$code" >> "$GITHUB_OUTPUT"\nexit "$code"`;

function emberdoorStep(step) {
  const command = `${TOOL} ${line(step.emberdoor)}`;
  const run = step.summary ? `set -o pipefail\n${command} | tee -a "$GITHUB_STEP_SUMMARY"` : kept(step.into ? `${command} > ${word(step.into)}` : command);
  return { ...(step.mayFail ? { 'continue-on-error': true } : {}), shell: 'bash', run: `${SAME}\n${run}` };
}

/** A command of the project. The secrets of an environment go to the commands of that environment and to `observe`, and to nothing else. */
function projectStep(step, job) {
  const e = job.secretsOf ?? job.against;
  const env = { ...(e ? { EMBERDOOR_ENVIRONMENT: e.id, ...(e.url ? { EMBERDOOR_URL: e.url } : {}) } : {}), ...(step.component ? { EMBERDOOR_COMPONENT: step.component } : {}) };
  const artifact = step.artifactFrom ? `${SAME}\nEMBERDOOR_ARTIFACT="$(${TOOL} artifact ${word(step.component)} --of ${word(step.artifactFrom)})"\nexport EMBERDOOR_ARTIFACT\n` : '';
  return {
    ...(step.minutes ? { 'timeout-minutes': step.minutes } : {}), ...(step.mayFail ? { 'continue-on-error': true } : {}),
    ...(step.folder && step.folder !== '.' ? { 'working-directory': step.folder } : {}), ...(Object.keys(env).length ? { env } : {}),
    shell: 'bash', run: `${artifact}${kept(line(step.command))}`,
  };
}

/** Build the image, push it, and write down the digest that the registry gave. */
function artifactStep({ component, kind, name, folder }) {
  if (kind !== 'container') throw new PipelineError(`the component ${component} is a ${kind}, and this pipeline makes containers only`);
  return {
    'working-directory': folder, env: { IMAGE: name, COMPONENT: component }, shell: 'bash',
    run: [
      'docker build --tag "$IMAGE:$EMBERDOOR_COMMIT" .',
      'docker push "$IMAGE:$EMBERDOOR_COMMIT"',
      "digest=\"$(docker image inspect --format '{{index .RepoDigests 0}}' \"$IMAGE:$EMBERDOOR_COMMIT\")\"",
      'printf \'{"command":"build","components":[{"id":"%s","digest":"%s"}]}\\n\' "$COMPONENT" "${digest##*@}" > "$GITHUB_WORKSPACE/emberdoor-build-$COMPONENT.json"',
    ].join('\n'),
  };
}
const SIGN_IN = { id: 'sign-in', env: { TOKEN }, shell: 'bash', run: 'printf %s "$TOKEN" | docker login ghcr.io --username "$GITHUB_ACTOR" --password-stdin' };

/** Put what the other jobs found on the commit. Only lines that `lines` checked get there. */
const SAY = `${SAME}
shopt -s nullglob
for file in found/*/emberdoor-*.json; do
  case "$file" in */emberdoor-promotion.json|*/emberdoor-before.json) continue ;; esac
  folder="$(basename "$(dirname "$file")")"
  where=()
  case "$folder" in deploy-*|functional-*|look-*) where=(--environment "\${folder#*-}") ;; esac
  ${TOOL} lines "$file" "\${where[@]}" > said.txt || continue
  while IFS=$'\\t' read -r context state description; do
    gh api --silent --method POST "repos/$GITHUB_REPOSITORY/statuses/$EMBERDOOR_COMMIT" -f context="$context" -f state="$state" -f description="$description"
  done < said.txt
done`;

function useStep(step, { job, actions, emberdoorAt, emberdoorFrom }) {
  const action = (name, values) => ({ uses: actions[name].uses, version: actions[name].version, with: values });
  switch (step.use) {
    case 'change': return action('checkout', { ref: '${{ env.EMBERDOOR_COMMIT }}', 'persist-credentials': false });
    // Only the job that writes the record keeps a credential in the clone, and only that one can push.
    case 'default-branch': return action('checkout', { ref: '${{ github.event.repository.default_branch }}', 'fetch-depth': 0, 'persist-credentials': job.writesRecord });
    case 'setup': return action(step.action, step.with);
    case 'emberdoor': return { env: { EMBERDOOR_FROM: emberdoorFrom ?? PUBLIC_REPOSITORY, EMBERDOOR_AT: emberdoorAt }, shell: 'bash', run: FETCH };
    case 'artifact': return artifactStep(step);
    case 'keep': return action('upload', { name: step.name, path: 'emberdoor-*.json', 'if-no-files-found': 'error' });
    case 'fetch': return action('download', { name: step.name });
    case 'fetch-all': return action('download', { path: 'found' });
    case 'say-results': return { env: { GH_TOKEN: TOKEN }, shell: 'bash', run: SAY };
    default: throw new PipelineError(`no step for ${step.use}`);
  }
}

function permissionsOf(job) {
  if (job.writesRecord) return { ...READS, contents: 'write', checks: 'write', statuses: 'write' };
  if (job.runsChange) return { contents: 'read', ...(job.publishes ? { packages: 'write' } : job.pulls ? { packages: 'read' } : {}) };
  return READS;
}

function stepsOf(job, options) {
  const made = job.steps.map((step) => {
    const { uses, version, ...rest } = step.use ? useStep(step, { ...options, job }) : step.emberdoor ? emberdoorStep(step) : projectStep(step, job);
    const condition = conditionOf(step.use === 'keep' ? 'always' : step.when);
    return { id: step.id, ...(condition ? { if: condition } : {}), ...(uses ? { uses, version } : {}), ...rest };
  });
  const ours = (s) => s?.startsWith('ghcr.io/');
  const first = job.steps.findIndex((s) => (s.use === 'artifact' && ours(s.name)) || (job.pulls && s.id === 'tests' && options.tenant.components.some((c) => ours(c.artifact?.name))));
  return first < 0 ? made : [...made.slice(0, first), SIGN_IN, ...made.slice(first)];
}

function jobOf(job, options) {
  const { tenant, emberdoorAt } = options;
  const e = job.secretsOf;
  const secrets = Object.fromEntries((e?.credentials ?? []).map((n) => [n, `\${{ secrets.${n} }}`]));
  const reader = job.runsChange ? {} : { [tenant.forge.credentials?.token ?? 'GH_TOKEN']: TOKEN };
  const group = e ? e.id : job.writesRecord ? 'record' : null;
  return {
    if: `\${{ ${job.always && job.needs.length ? '!cancelled() && ' : ''}${EVENTS[job.on]}${onlyFor(job.only)} }}`,
    ...(job.needs.length ? { needs: job.needs } : {}), 'runs-on': 'ubuntu-latest', permissions: permissionsOf(job),
    ...(e ? { environment: e.forgeEnvironment ?? e.id } : {}),
    // One at a time, and none that waits is dropped.
    ...(group ? { concurrency: { group: `emberdoor-${tenant.tenant}-${group}`, 'cancel-in-progress': false, queue: 'max' } } : {}),
    env: { ...EVENT_ENV[job.on], EMBERDOOR_AT: emberdoorAt, ...reader, ...secrets },
    steps: stepsOf(job, options),
  };
}

/** A value as YAML. Every text is quoted or a block, so nothing in it is read as anything else. */
function yaml(value, depth = 0) {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) return value.map((v) => `${pad}- ${yaml(v, depth + 1).trimStart()}`).join('\n');
  if (value === null || typeof value !== 'object') return `${pad}${JSON.stringify(value)}`;
  return Object.entries(value).filter(([k]) => k !== 'version').map(([k, v]) => {
    if (k === 'uses') return `${pad}uses: ${v} # ${value.version}`;
    if (typeof v === 'string' && v.includes('\n')) return `${pad}${k}: |\n${v.split('\n').map((l) => (l ? `${pad}  ${l}` : '')).join('\n')}`;
    if (v && typeof v === 'object') return Object.keys(v).length ? `${pad}${k}:\n${yaml(v, depth + 1)}` : `${pad}${k}: ${Array.isArray(v) ? '[]' : '{}'}`;
    return `${pad}${k}: ${JSON.stringify(v)}`;
  }).join('\n');
}

export function render(jobs, { tenant, actions, emberdoorAt, emberdoorFrom = null, version = null, notes = [] }) {
  withoutExpressions(tenant);
  const body = {
    name: 'emberdoor-delivery',
    on: { pull_request: { branches: [tenant.forge.defaultBranch ?? 'main'] }, release: { types: ['published'] }, ...(jobs.some((j) => j.only) ? { workflow_dispatch: { inputs: formOf(jobs) } } : {}) },
    ...(jobs.some((j) => j.only) ? { 'run-name': "${{ github.event_name == 'workflow_dispatch' && format('{0} {1}: {2}', inputs.job, inputs.environment, inputs.reason) || '' }}" } : {}),
    permissions: {},
    jobs: Object.fromEntries(jobs.map((j) => [j.id, jobOf(j, { tenant, actions, emberdoorAt, emberdoorFrom })])),
  };
  const head = ['Made by `emberdoor delivery pipeline` from the delivery file. Make it again after a change of that file.', 'Experimental: never tried on real platforms.', 'It has no schedule and calls no paid service of its own. Your platform holds production, not this file.', ...(version ? [`Emberdoor ${version} is commit ${emberdoorAt}.`] : []), ...notes];
  return `${head.map((l) => `# ${l.replace(/[\r\n]+/g, ' ')}`).join('\n')}\n${yaml(body)}\n`;
}
