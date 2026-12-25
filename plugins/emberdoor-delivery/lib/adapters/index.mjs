/**
 * Which adapter reads which provider. An adapter turns one provider's answers into neutral facts and
 * is the only code that knows its name (REQ-DELIV-010, -012). Node standard library only.
 *
 *   openAdapter(kind, tenant, ctx) -> { adapter, client, asked } or { adapter: null, status, reason }
 *     `unsupported`        no adapter reads this provider: said, never replaced by something near
 *     `could-not-measure`  nothing could be asked: no credential, or one of another service
 *
 * Every client made here for a real platform can only read. An adapter for `facts` that does not say `READ_ONLY` may
 * also write the check on a commit, and no version ships one.
 *
 * The delivery file says which variable holds the credential, and never where it is sent: the address
 * is a constant of the adapter, and a value without the form of that platform's credential stays here.
 *
 * Three kinds: `forge` answers `check --online`; `facts` gives the history of tasks and releases as the
 * neutral facts of lib/facts.mjs. One that also reads and writes the check on a commit has the two calls for it:
 *   readTask(id), readRelease(id)  -> { status: 'ok', facts } | { status: 'not-found' } | { status, reason }
 *   readCheck(commit)              -> { status: 'ok', check: { conclusion, summary } | null } | ...
 *   writeCheck(commit, check)      -> { status }
 *   readReview({ file })           -> { status: 'ok', review: { required, reviewers: [{ provider, accountId }], bypass } } | ...
 *                                     whether no change of that file reaches the default branch without the yes of one of
 *                                     `reviewers`, and whether anybody can go around it (null: not said). lib/review.mjs
 *   runRef(env)                    -> `run/<id>` of the CI run this is, or null
 * Without a token in the variable that the delivery file names, `facts` goes through the platform's own client, like `reader`.
 * `reader` gives what the platform shows now, for `read`: openReader(). It can only read.
 */
import { createClient } from '../http.mjs';
import { loadOperations, loadPlatforms } from '../data.mjs';
import { say } from '../messages.mjs';
import { utcSeconds } from '../text.mjs';
import * as github from './github.mjs';
import * as githubReader from './github-reader.mjs';
import * as githubRecord from './github-record.mjs';
import { createGhSend } from './github-cli.mjs';

export const ADAPTERS = Object.freeze({
  forge: Object.freeze({ github }),
  facts: Object.freeze({ github: githubRecord }),
  reader: Object.freeze({ github: Object.freeze({ ...github, ...githubReader, createSend: createGhSend, sendName: 'gh' }) }),
});

export function openAdapter(kind, tenant, ctx) {
  const no = (status, code, values) => ({ adapter: null, status, reason: say(code, values) });
  const connected = tenant.forge;
  if (!connected) return no('could-not-measure', 'no-code-platform');
  const platform = loadPlatforms().forge[connected.provider].name;
  // The tests can give an adapter for the facts. The one that reads real rules is always ours.
  const table = kind === 'facts' ? ctx.http?.adapters?.facts ?? ADAPTERS.facts : ADAPTERS[kind];
  const module = Object.hasOwn(table, connected.provider) ? table[connected.provider] : null;
  if (!module) return no('unsupported', kind === 'facts' ? 'facts-not-supported' : 'platform-not-supported', { platform });
  if (connected.site && new URL(connected.site).hostname !== module.PUBLIC_HOST) return no('unsupported', 'own-server-not-supported', { platform });
  const variable = connected.credentials?.token;
  const token = variable ? ctx.env[variable] : null;
  if (!token && !module.createSend) return variable ? no('could-not-measure', 'variable-not-set', { variable, platform }) : no('could-not-measure', 'no-variable-named');
  if (token && !module.isCredential(token)) return no('could-not-measure', 'variable-holds-something-else', { variable, platform });
  const way = token ? {} : { send: module.createSend({ env: ctx.env, spawn: ctx.http?.spawn }) };
  const options = { provider: platform, baseUrl: module.BASE_URL, headers: module.headers(token), operations: loadOperations(), ...way, ...ctx.http?.client, readOnly: kind !== 'facts' || module.READ_ONLY === true };
  const client = createClient(options);
  const asked = { host: new URL(options.baseUrl).host, repository: connected.repository, variable };
  return { adapter: module.create({ tenant, client, kernel: ctx.kernel, now: utcSeconds(ctx.now?.()) }), client, asked };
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
  const no = (status, code, values) => ({ reader: null, status, reason: say(code, { platform: name, ...values }) });
  const module = Object.hasOwn(ADAPTERS.reader, provider) ? ADAPTERS.reader[provider] : null;
  if (!module) return no('unsupported', 'facts-not-supported');
  const { site } = tenant?.forge ?? {};
  if (site && new URL(site).hostname !== module.PUBLIC_HOST) return no('unsupported', 'own-server-not-supported');
  const variable = tenant?.forge?.credentials?.token;
  const token = variable ? ctx.env[variable] : null;
  if (token && !module.isCredential(token)) return no('could-not-measure', 'variable-holds-something-else', { variable });
  const way = token ? { headers: module.headers(token) } : { headers: module.headers(null), send: module.createSend({ env: ctx.env, spawn: ctx.http?.spawn }) };
  const client = createClient({ provider: name, baseUrl: module.BASE_URL, operations: loadOperations(), ...way, ...ctx.http?.client, readOnly: true });
  // A tracker's states are the project's own words only when the tracker is this platform.
  const stateMap = tenant?.tracker?.provider === provider ? tenant.tracker.stateMap ?? {} : {};
  return { reader: module.createReader({ repository, stateMap, client }), client, provider, through: token ? 'token' : module.sendName };
}
