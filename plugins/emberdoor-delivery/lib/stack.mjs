/**
 * `emberdoor delivery stack [--file <file>] [--yes]`: the end-to-end tests on what was built, on a stack that lives as long as they do
 * (REQ-DELIV-031). Node standard library only.
 *
 * 1. The digest of each component comes from `emberdoor-build-<component>.json`, which the build wrote after the push.
 * 2. The stack file names our images by EMBERDOOR_IMAGE_<COMPONENT>, `name@sha256:...`. Before anything starts, the file is read by the tool that
 *    will start it: an image of ours under a tag, or with another digest, is refused. Images of others are named and not judged.
 * 3. The stack starts, under a name made for this run; then `endToEnd.command` of the delivery file runs.
 * 4. The stack is removed whatever happened before, also when it did not start and when somebody stops the run, and then the tool is asked
 *    what still carries the name. Something left, or no answer, is never "gone".
 *
 * REFUSED, before the stack file is read: a shell that holds a credential of an environment, as in `area`, and a container tool whose server is
 * another machine.
 *
 * ASKED FIRST, like `observe`: the command and the stack file are of the repository. Both get the plain variables of a shell, the images and
 * the name of the stack, and nothing else of this shell.
 *
 * Exit: 0 the tests passed and the stack is gone, 1 the tests failed, or an image of ours is not the one that was built, 2 not measured.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { digestsIn } from './observe.mjs';
import { deploymentCredentialsIn } from './pick.mjs';
import { plainFrom } from './plain-variables.mjs';
import { STACK_FILE } from './stack-file.mjs';
import { saysYes } from './spend.mjs';
import { STACK_VARIABLES, openStack } from './adapters/index.mjs';
import { readTenant } from './tenant.mjs';
import { SHOWN_MAX, clean, whole } from './text.mjs';

const START_MS = 10 * 60_000;
const TESTS_MS = 45 * 60_000;
const STOPS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const EXIT = { passed: 0, failed: 1, refused: 1, 'could-not-measure': 2 };
const REPORT = { command: 'stack', format: 1, tenant: null, name: null, images: [], others: [], notInStack: [], tests: null, gone: null, left: [] };
const end = (more, verdict, reason = null) => ({ ...REPORT, ...more, verdict, exitCode: EXIT[verdict], reason });

export const variableFor = (component) => `EMBERDOOR_IMAGE_${component.toUpperCase().replaceAll('-', '_')}`;

/** [{ component, image }] of what was built, or the reason why nobody knows. */
function builtImages(ctx, tenant) {
  const kept = tenant.components.filter((c) => c.artifact?.name);
  const read = kept.map((c) => {
    const text = ctx.kernel.readInside(ctx.root, path.join(ctx.root, `emberdoor-build-${c.id}.json`));
    return { component: c.id, name: c.artifact.name, digest: text === null ? null : digestsIn(text)?.get(c.id) ?? null };
  });
  const none = read.find((r) => !r.digest);
  if (!read.length) return { reason: 'no component of the delivery file has an artefact' };
  return none ? { reason: `nothing says which digest of ${none.component} was built: emberdoor-build-${none.component}.json is not there, or cannot be used` }
    : { built: read.map((r) => ({ component: r.component, name: r.name, image: `${r.name}@${r.digest}` })) };
}

/** What the stack would start, beside what was built. `full` writes a short name out, so that a short one does not pass for another image. */
function compare(built, images, full) {
  const isOf = (name) => (image) => [':', '@', ''].some((mark) => (mark ? full(image).startsWith(`${full(name)}${mark}`) : full(image) === full(name)));
  const wrong = built.flatMap((b) => images.filter(isOf(b.name)).filter((i) => full(i) !== full(b.image)).map((i) => ({ component: b.component, image: i })));
  const ours = built.filter((b) => images.some((i) => full(i) === full(b.image)));
  return { wrong, ours: ours.map(({ component, image }) => ({ component, image })), others: images.filter((i) => !built.some((b) => isOf(b.name)(i))), notInStack: built.filter((b) => !ours.includes(b)).map((b) => b.component) };
}

async function refusedBy(ctx, command, file, yes) {
  const shown = whole(JSON.stringify(command));
  if (!shown) return `nothing was started: endToEnd.command has more than ${SHOWN_MAX} characters, so nobody can be shown all of it before a yes. Put it in a file of the project`;
  ctx.tell(`This starts the containers of ${clean(file)} on this machine, runs a command of your project, ${shown}, and removes the containers, with their volumes.`);
  ctx.tell('The stack file is of the repository. It can mount folders of this computer, and its containers can then read and change what is in them.');
  ctx.tell('Both get the plain variables of this shell, the images that were built and the name of the stack. No credential.');
  if (yes) return null;
  if (!ctx.person.interactive) return 'nothing was started: nobody is there to say yes. In a pipeline, write --yes';
  return saysYes(await ctx.person.ask('Start it? Write yes: ')) ? null : 'nothing was started: the answer was not yes';
}

function runTests(ctx, command, env) {
  const [program, ...args] = command;
  const r = spawnSync(program, args, { cwd: ctx.root, env, timeout: ctx.testsLimitMs ?? TESTS_MS, killSignal: 'SIGKILL', windowsHide: true, stdio: ['ignore', 2, 2] });
  if (r.error?.code === 'ETIMEDOUT') return { exit: null, reason: 'the end-to-end tests did not end in time and were stopped' };
  return r.error ? { exit: null, reason: `the end-to-end command could not be run (${r.error.code ?? 'unknown error'})` } : { exit: r.status, reason: r.status === 0 ? null : `the end-to-end command ended with exit ${r.status ?? r.signal}` };
}

/** A signal that came while a program ran is known only after the event loop had a turn. */
const turn = async () => { for (let i = 0; i < 2; i += 1) await new Promise((resolve) => { setImmediate(resolve); }); };

/** Start, test, and remove in every case. A signal does not end this program before the stack is gone. */
async function throughTheStack(ctx, stack, command, env) {
  let stopped = null;
  const keep = (signal) => { stopped ??= signal; };
  STOPS.forEach((s) => process.on(s, keep));
  try {
    let tests = null;
    let started = { ok: false, reason: null };
    try {
      started = stack.start();
      await turn();
      if (started.ok && !stopped) tests = runTests(ctx, command, env);
    } finally { stack.remove(); }
    const after = stack.left();
    await turn();
    return { started, tests, stopped, after };
  } finally { STOPS.forEach((s) => process.off(s, keep)); }
}

function verdictOf({ started, tests, stopped, after }) {
  if (after.status !== 'ok') return ['could-not-measure', `nobody can say whether the stack is gone: ${after.reason}`];
  if (after.left.length) return ['could-not-measure', 'the stack was not removed: remove what is left by hand'];
  if (!started.ok) return ['could-not-measure', `the stack did not start: ${started.reason}`];
  if (stopped) return ['could-not-measure', `somebody stopped the run (${stopped})`];
  if (tests.exit === null) return ['could-not-measure', tests.reason];
  return tests.exit === 0 ? ['passed', null] : ['failed', tests.reason];
}

export async function stack(ctx, { file = STACK_FILE, yes = false }) {
  const { tenant, problems } = readTenant(ctx.root, ctx.kernel);
  if (!tenant) return end({}, 'could-not-measure', `the delivery file cannot be used: ${problems[0].text}`);
  const base = { tenant: tenant.tenant };
  const held = deploymentCredentialsIn(tenant, ctx.env);
  if (held.length) return end(base, 'refused', `this shell holds a credential of an environment (${held.join(', ')}): the tests of a change must not be able to reach it`);
  const command = tenant.endToEnd?.command;
  if (!command) return end(base, 'could-not-measure', 'the delivery file has no endToEnd.command');
  const at = path.resolve(ctx.root, file);
  if (ctx.kernel.readInside(ctx.root, at) === null) return end(base, 'could-not-measure', `there is no stack file ${clean(file)} in this project`);
  const { built, reason } = builtImages(ctx, tenant);
  if (!built) return end(base, 'could-not-measure', reason);

  const name = `emberdoor-e2e-${crypto.randomBytes(6).toString('hex')}`;
  const ours = { EMBERDOOR_STACK: name, ...Object.fromEntries(built.map((b) => [variableFor(b.component), b.image])) };
  const tool = openStack({ root: ctx.root, env: { ...plainFrom(ctx.env, STACK_VARIABLES), ...ours }, file: at, name, startMs: ctx.startLimitMs ?? START_MS });
  const server = tool.server();
  if (server.status !== 'ok') return end(base, server.status, server.reason);
  const found = tool.images();
  if (found.status !== 'ok') return end(base, 'could-not-measure', found.reason);
  const { wrong, ours: images, others, notInStack } = compare(built, found.images, tool.fullName);
  const seen = { ...base, images, others, notInStack };
  if (wrong.length) return end(seen, 'refused', `the stack would start ${wrong[0].image} for ${wrong[0].component}, and that is not what was built: write \${${variableFor(wrong[0].component)}} in the stack file`);
  if (!images.length) return end(seen, 'refused', 'the stack starts nothing of what was built');
  const refused = await refusedBy(ctx, command, file, yes);
  if (refused) return end(seen, 'could-not-measure', refused);

  ctx.tell(`The stack is ${name}.`);
  const run = await throughTheStack(ctx, tool, command, { ...plainFrom(ctx.env), ...ours });
  const gone = run.after.status === 'ok' ? run.after.left.length === 0 : null;
  return end({ ...seen, name, tests: run.tests && { exit: run.tests.exit }, gone, left: run.after.left ?? [] }, ...verdictOf(run));
}

const WORDS = { passed: 'Passed, and the stack is gone', failed: 'Failed, and the stack is gone', refused: 'Refused', 'could-not-measure': 'Could not measure: this is not a pass' };
export const renderStack = (r) => [
  ...r.images.map((i) => `  ${clean(i.component)}: ${clean(i.image, 400)}`),
  ...(r.others.length ? [`  not built here: ${r.others.map((i) => clean(i)).join(', ')}`] : []),
  ...(r.notInStack.length ? [`  built, and not in this stack: ${r.notInStack.map((i) => clean(i)).join(', ')}`] : []),
  ...r.left.map((l) => `  still there: ${clean(l)}`),
  `${WORDS[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`,
].join('\n');
