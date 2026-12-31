/**
 * Which adapter reads which provider. An adapter turns one provider's answers into neutral facts and
 * is the only code that knows its name (REQ-DELIV-010, -012). Node standard library only.
 *
 *   openAdapter(kind, tenant, ctx) -> { adapter, client, asked } or { adapter: null, status, reason }
 *     `unsupported`        no adapter reads this provider: said, never replaced by something near
 *     `could-not-measure`  nothing could be asked: no credential, or one of another service
 *
 * Every client made here for a real platform can only read. The one for `facts` may also write the check on a
 * commit, and no version ships an adapter that gets it.
 *
 * The delivery file says which variable holds the credential, and never where it is sent: the address
 * is a constant of the adapter, and a value without the form of that platform's credential stays here.
 *
 * Four kinds: `forge` answers `check --online`; `facts` gives the history of tasks and releases as the
 * neutral facts of lib/facts.mjs, and reads and writes the check on a commit. It has three parts, each with an adapter
 * chosen by its own provider: `tracker`, `forge` and `ci` (lib/platform-parts.mjs says what each one answers). Together:
 *   readTask(id), readRelease(id)  -> { status: 'ok', facts } | { status: 'not-found' } | { status, reason, facts?, notRead? }
 *   readItem(id)                   -> { status: 'ok', item: { title, text, requirement, criteria[], components[] } } | ...   optional: the brief
 *                                     of `pick`. All of it is text from outside, and none of it goes into the record
 *   readEnvironment(id)            -> { status: 'ok', facts: { id, runs } } | ...   optional: without it nothing goes to production
 *   readCheck(commit)              -> { status: 'ok', check: { conclusion, summary } | null } | ...
 *   writeCheck(commit, check)      -> { status }
 *   readReview({ file })           -> { status: 'ok', review: { required, reviewers: [{ provider, accountId }], bypass } } | ...
 *                                     whether no change of that file reaches the default branch without the yes of one of
 *                                     `reviewers`, and whether anybody can go around it (null: not said). lib/review.mjs
 *   runRef(env)                    -> `run/<id>` of the CI run this is, or null
 * Of `facts` only a tracker is shipped, so `reconcile` can write nothing on a real project. test/conformance.test.mjs asks every tracker the same.
 * `automation` gives the rules with which a tracker moves its items: readRules(). It can only read.
 * `reader` gives what the platform shows now, for `read`: openReader(). It can only read.
 */
import { createClient } from '../http.mjs';
import { loadOperations, loadPlatforms } from '../data.mjs';
import { say } from '../messages.mjs';
import * as github from './github.mjs';
import * as githubReader from './github-reader.mjs';
import * as githubPipeline from './github-pipeline.mjs';
import { createVersions } from './github-versions.mjs';
import * as jiraTracker from './jira-tracker.mjs';
import * as jiraAutomation from './jira-automation.mjs';
import * as githubWorkflows from './github-workflows.mjs';
import { createGhSend } from './github-cli.mjs';
import { joinParts } from '../platform-parts.mjs';

export const ADAPTERS = Object.freeze({
  forge: Object.freeze({ github }),
  facts: Object.freeze({ tracker: Object.freeze({ jira: jiraTracker }), forge: Object.freeze({}), ci: Object.freeze({}) }),
  automation: Object.freeze({ jira: jiraAutomation }),
  reader: Object.freeze({ github: Object.freeze({ ...github, ...githubReader, createSend: createGhSend, sendName: 'gh' }) }),
});

/** What reads and writes the pipeline files of the platform that runs them, or null. By the platform of the pipelines, not of the code. */
const PIPELINES = Object.freeze({ 'github-actions': Object.freeze({ ...githubWorkflows, ...githubPipeline }) });
export function pipelineAdapter(tenant) {
  const id = tenant.ci?.provider ?? (tenant.forge ? loadPlatforms().forge[tenant.forge.provider].ci : null);
  return Object.hasOwn(PIPELINES, id ?? '') ? PIPELINES[id] : null;
}

const no = (status, code, values) => ({ adapter: null, status, reason: say(code, values) });

/** The adapter of one platform with its credential in hand. `writes` only for the part that puts the check on a commit. */
function openOne({ module, connected, platform, missing, part = 'forge', credentials = connected.credentials, writes = false }, tenant, ctx) {
  if (!module) return no('unsupported', missing, { platform });
  // A platform where each customer has an address of their own says itself which ones are its own.
  if (module.baseFor && !connected.site) return no('could-not-measure', 'no-site-named', { part });
  const baseUrl = module.baseFor ? module.baseFor(connected.site) : connected.site && new URL(connected.site).hostname !== module.PUBLIC_HOST ? null : module.BASE_URL;
  if (!baseUrl) return no('unsupported', 'own-server-not-supported', { platform });
  const variable = credentials?.token;
  if (!variable) return no('could-not-measure', 'no-variable-named', { part });
  const unset = [variable, credentials.user].find((name) => name && !ctx.env[name]);
  if (unset) return no('could-not-measure', 'variable-not-set', { variable: unset, platform });
  const token = ctx.env[variable];
  if (!module.isCredential(token)) return no('could-not-measure', 'variable-holds-something-else', { variable, platform });
  const headers = module.headers(token, credentials.user ? ctx.env[credentials.user] : null);
  const options = { provider: platform, baseUrl, headers, operations: loadOperations(), ...ctx.http?.client, readOnly: !writes };
  const client = createClient(options);
  const asked = { host: new URL(options.baseUrl).host, repository: tenant.forge?.repository, variable };
  return { adapter: module.create({ tenant, client }), client, asked };
}

const moduleOf = (table, provider) => (Object.hasOwn(table, provider ?? '') ? table[provider] : null);

/** The three parts, each by its own provider. Without a code platform or a pipeline there is nothing to judge; without a tracker there is. */
function openFacts(tenant, ctx) {
  const platforms = loadPlatforms();
  // The tests give the adapters of the parts, which no version ships yet. The one that reads real rules is always ours.
  const table = ctx.http?.adapters?.facts ?? ADAPTERS.facts;
  const own = platforms.forge[tenant.forge.provider].ci;
  const ciProvider = tenant.ci?.provider ?? own;
  const part = (role, provider, connected, more) => openOne({ module: moduleOf(table[role], provider), connected, platform: platforms[role][provider]?.name ?? 'the pipeline', missing: 'facts-not-supported', part: role, ...more }, tenant, ctx);
  const forge = part('forge', tenant.forge.provider, tenant.forge, { writes: true });
  if (!forge.adapter) return forge;
  const ci = part('ci', ciProvider, tenant.ci ?? {}, { credentials: tenant.ci?.credentials ?? (ciProvider === own ? tenant.forge.credentials : undefined) });
  if (!ci.adapter) return ci;
  const tracker = tenant.tracker ? part('tracker', tenant.tracker.provider, tenant.tracker) : no('could-not-measure', 'no-tracker');
  const clients = [tracker, forge, ci].map((x) => x.client).filter(Boolean);
  return {
    adapter: joinParts({ tracker: tracker.adapter ?? { status: tracker.status, reason: tracker.reason }, forge: forge.adapter, ci: ci.adapter }),
    client: { log: () => clients.flatMap((c) => c.log()) }, asked: forge.asked,
  };
}

export function openAdapter(kind, tenant, ctx) {
  if (kind === 'automation') return openOne({ module: moduleOf(ADAPTERS.automation, tenant.tracker.provider), connected: tenant.tracker, platform: loadPlatforms().tracker[tenant.tracker.provider].name, missing: 'platform-not-supported', part: 'tracker' }, tenant, ctx);
  if (!tenant.forge) return no('could-not-measure', 'no-code-platform');
  if (kind === 'facts') return openFacts(tenant, ctx);
  const { provider } = tenant.forge;
  return openOne({ module: moduleOf(ADAPTERS[kind], provider), connected: tenant.forge, platform: loadPlatforms().forge[provider].name, missing: 'platform-not-supported' }, tenant, ctx);
}

/** The published versions of Emberdoor itself, asked for with no credential: nothing of the project is sent. */
export function openVersions(ctx) {
  const repository = new URL(githubPipeline.PUBLIC_REPOSITORY).pathname.slice(1);
  const client = createClient({ provider: 'GitHub', baseUrl: github.BASE_URL, headers: github.headers(null), operations: loadOperations(), ...ctx.http?.client, readOnly: true });
  return createVersions({ repository, client });
}

/**
 * The reader of a repository. With a token in the variable the delivery file names, it asks the platform
 * itself; without one it goes through the platform's own command-line client, which holds the person's
 * credential. Either way the client it gets can only read.
 *   -> { reader, client, provider, through: 'token' | the name of the program } or { reader: null, status, reason }
 */
export function openReader({ tenant, repository }, ctx) {
  const provider = tenant?.forge?.provider ?? Object.keys(ADAPTERS.reader)[0];
  const name = loadPlatforms().forge[provider].name;
  const none = (status, code, values) => ({ reader: null, status, reason: say(code, { platform: name, ...values }) });
  const module = moduleOf(ADAPTERS.reader, provider);
  if (!module) return none('unsupported', 'facts-not-supported');
  const { site } = tenant?.forge ?? {};
  if (site && new URL(site).hostname !== module.PUBLIC_HOST) return none('unsupported', 'own-server-not-supported');
  const variable = tenant?.forge?.credentials?.token;
  const token = variable ? ctx.env[variable] : null;
  if (token && !module.isCredential(token)) return none('could-not-measure', 'variable-holds-something-else', { variable });
  const way = token ? { headers: module.headers(token) } : { headers: module.headers(null), send: module.createSend({ env: ctx.env, spawn: ctx.http?.spawn }) };
  const client = createClient({ provider: name, baseUrl: module.BASE_URL, operations: loadOperations(), ...way, ...ctx.http?.client, readOnly: true });
  // A tracker's states are the project's own words only when the tracker is this platform.
  const stateMap = tenant?.tracker?.provider === provider ? tenant.tracker.stateMap ?? {} : {};
  return { reader: module.createReader({ repository, stateMap, client }), client, provider, through: token ? 'token' : module.sendName };
}
