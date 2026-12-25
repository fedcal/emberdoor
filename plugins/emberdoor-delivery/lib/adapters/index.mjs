/**
 * Which adapter reads which provider. An adapter turns one provider's answers into neutral facts and
 * is the only code that knows its name (REQ-DELIV-010, -012). Node standard library only.
 *
 *   openAdapter(kind, tenant, ctx) -> { adapter, client } or { adapter: null, status, reason }
 *     `unsupported`        no adapter reads this provider: said, never replaced by something near
 *     `could-not-measure`  the credential the tenant file names is not set
 *
 * Three kinds: `forge` answers `check --online`; `facts` gives the history of tasks and releases as the
 * neutral facts of lib/facts.mjs, and reads and writes the check on a commit:
 *   readTask(id), readRelease(id)  -> { status: 'ok', facts } | { status: 'not-found' } | { status, reason }
 *   readCheck(commit)              -> { status: 'ok', check: { conclusion, summary } | null } | ...
 *   writeCheck(commit, check)      -> { status }
 *   runRef(env)                    -> `run/<id>` of the CI run this is, or null
 * No `facts` adapter is shipped yet, so `reconcile` can write nothing on a real project.
 * `reader` gives what the platform shows now, for `read`: openReader(). It can only read.
 */
import { createClient } from '../http.mjs';
import { loadOperations, loadPlatforms } from '../data.mjs';
import * as github from './github.mjs';
import * as githubReader from './github-reader.mjs';
import { createGhSend } from './github-cli.mjs';

export const ADAPTERS = { forge: { github }, facts: {}, reader: { github: { ...github, ...githubReader, createSend: createGhSend, sendName: 'gh' } } };

export function openAdapter(kind, tenant, ctx) {
  if (!tenant.forge) return { adapter: null, status: 'could-not-measure', reason: 'the tenant file names no forge' };
  const { provider } = tenant.forge;
  const name = loadPlatforms().forge[provider].name;
  const module = (ctx.http?.adapters ?? ADAPTERS)[kind]?.[provider];
  if (!module) return { adapter: null, status: 'unsupported', reason: kind === 'facts' ? `this version cannot read tasks and releases from ${name}` : `this version cannot read ${name}` };
  const variable = tenant.forge.credentials?.token;
  if (!variable) return { adapter: null, status: 'could-not-measure', reason: 'forge.credentials.token names no variable' };
  const token = ctx.env[variable];
  if (!token) return { adapter: null, status: 'could-not-measure', reason: `the variable ${variable} is not set, so ${name} was not asked` };
  const client = createClient({ provider: name, baseUrl: module.BASE_URL, headers: module.headers(token), operations: loadOperations(), ...ctx.http?.client });
  return { adapter: module.create({ tenant, client }), client };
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
  const module = ADAPTERS.reader[provider];
  if (!module) return { reader: null, status: 'unsupported', reason: `this version cannot read tasks and releases from ${name}` };
  const variable = tenant?.forge?.credentials?.token;
  const token = variable ? ctx.env[variable] : null;
  const way = token ? { headers: module.headers(token) } : { headers: module.headers(null), send: module.createSend({ env: ctx.env, spawn: ctx.http?.spawn }) };
  const client = createClient({ provider: name, baseUrl: module.BASE_URL, operations: loadOperations(), ...way, ...ctx.http?.client, readOnly: true });
  // A tracker's states are the project's own words only when the tracker is this platform.
  const stateMap = tenant?.tracker?.provider === provider ? tenant.tracker.stateMap ?? {} : {};
  return { reader: module.createReader({ repository, stateMap, client }), client, provider, through: token ? 'token' : module.sendName };
}
