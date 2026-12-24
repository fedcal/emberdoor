/**
 * Which adapter reads which provider. An adapter turns one provider's answers into neutral facts and
 * is the only code that knows its name (REQ-DELIV-010, -012). Node standard library only.
 *
 *   openAdapter(kind, tenant, ctx) -> { adapter, client, asked } or { adapter: null, status, reason }
 *     `unsupported`        no adapter reads this provider: said, never replaced by something near
 *     `could-not-measure`  nothing could be asked: no credential, or one of another service
 *
 * One table for each kind of platform, because a project can keep its items on one and its code on
 * another. `forge` answers `check --online`. Every client made here can only read.
 *
 * The delivery file says which variable holds the credential, and never where it is sent: the address
 * is a constant of the adapter, and a value without the form of that platform's credential stays here.
 */
import { createClient } from '../http.mjs';
import { loadOperations, loadPlatforms } from '../data.mjs';
import { say } from '../messages.mjs';
import * as github from './github.mjs';

export const ADAPTERS = Object.freeze({ forge: Object.freeze({ github }) });

export function openAdapter(kind, tenant, ctx) {
  const no = (status, code, values) => ({ adapter: null, status, reason: say(code, values) });
  const connected = tenant[kind];
  if (!connected) return no('could-not-measure', 'no-code-platform');
  const platform = loadPlatforms()[kind][connected.provider].name;
  const module = Object.hasOwn(ADAPTERS[kind], connected.provider) ? ADAPTERS[kind][connected.provider] : null;
  if (!module) return no('unsupported', 'platform-not-supported', { platform });
  if (connected.site && new URL(connected.site).hostname !== module.PUBLIC_HOST) return no('unsupported', 'own-server-not-supported', { platform });
  const variable = connected.credentials?.token;
  if (!variable) return no('could-not-measure', 'no-variable-named');
  const token = ctx.env[variable];
  if (!token) return no('could-not-measure', 'variable-not-set', { variable, platform });
  if (!module.isCredential(token)) return no('could-not-measure', 'variable-holds-something-else', { variable, platform });
  const options = { provider: platform, baseUrl: module.BASE_URL, headers: module.headers(token), operations: loadOperations(), ...ctx.http?.client, readOnly: true };
  const client = createClient(options);
  const asked = { host: new URL(options.baseUrl).host, repository: connected.repository, variable };
  return { adapter: module.create({ tenant, client }), client, asked };
}
