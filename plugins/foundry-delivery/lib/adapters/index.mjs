/**
 * Which adapter reads which provider. An adapter turns one provider's answers into neutral facts and
 * is the only code that knows its name (REQ-DELIV-010, -012). Node standard library only.
 *
 *   openAdapter(kind, tenant, ctx) -> { adapter, client } or { adapter: null, status, reason }
 *     `unsupported`        no adapter reads this provider: said, never replaced by something near
 *     `could-not-measure`  the credential the tenant file names is not set
 */
import { createClient } from '../http.mjs';
import { loadOperations, loadPlatforms } from '../data.mjs';
import * as github from './github.mjs';

const ADAPTERS = { forge: { github } };

export function openAdapter(kind, tenant, ctx) {
  const provider = tenant[kind].provider;
  const name = loadPlatforms()[kind][provider].name;
  const module = (ctx.http?.adapters ?? ADAPTERS)[kind]?.[provider];
  if (!module) return { adapter: null, status: 'unsupported', reason: `this version cannot read ${name}` };
  const variable = tenant[kind].credentials?.token;
  if (!variable) return { adapter: null, status: 'could-not-measure', reason: `${kind}.credentials.token names no variable` };
  const token = ctx.env[variable];
  if (!token) return { adapter: null, status: 'could-not-measure', reason: `the variable ${variable} is not set, so ${name} was not asked` };
  const client = createClient({ provider: name, baseUrl: module.BASE_URL, headers: module.headers(token), operations: loadOperations(), ...ctx.http?.client });
  return { adapter: module.create({ tenant, client }), client };
}
