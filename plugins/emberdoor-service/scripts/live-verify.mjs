#!/usr/bin/env node
/**
 * live-verify: after a change, does the user's own service answer as it must?
 *
 *   node live-verify.mjs [--service <id>] [--root <dir>] [--json]
 *
 * It sends one GET to each address of the register live-probes, and only when service.liveVerify.enabled is true and the host is
 * written in service.targets.production. No cookie, no credential, no redirection followed, no body read. Each request is written in
 * .emberdoor/audit/live-verify.jsonl before it is sent, without the part of the address after "?".
 * EXIT CODES: 0 every address answered as expected · 1 another status, or too slow · 2 could not measure: not enabled, a host not
 * declared (nothing is sent to it), or no answer to compare.
 */
import path from 'node:path';

import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { startedDirectly } from '../lib/entry.mjs';

/** The address without what may be secret, or why it may not be asked. */
function targetOf(text, hosts) {
  let url;
  try { url = new URL(text); } catch { return { error: 'the address cannot be read' }; }
  const shown = `${url.protocol}//${url.host}${url.pathname}`;
  if (!['http:', 'https:'].includes(url.protocol)) return { shown, error: 'only http and https are asked' };
  if (url.username || url.password) return { shown, error: 'the address holds a name or a password: remove it' };
  return hosts.has(url.host.toLowerCase()) ? { shown, url } : { shown, error: `target-not-declared: ${url.host} is not in service.targets.production` };
}

/** { status, ms } or { error }. The time ends when the answer begins. */
async function get(url, limit) {
  const started = performance.now();
  try {
    const answer = await fetch(url, { method: 'GET', redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(limit), headers: { 'user-agent': 'live-verify' } });
    const ms = Math.round(performance.now() - started);
    await answer.body?.cancel();
    return { status: answer.status, ms };
  } catch (e) { return { error: e.name === 'TimeoutError' ? `no answer within ${limit} ms` : `no answer (${e.cause?.code ?? e.name})`, late: e.name === 'TimeoutError' }; }
}

export const run = checkScript({
  usage: 'usage: live-verify.mjs [--service <id>] [--root <dir>] [--json]', values: ['service'],
  boundary: 'One request to each address, once, from this computer. It is no monitoring, and other people may see something else.',
}, async ({ args, root, kernel, read, request = get }) => {
  const mine = kernel.config(root).service ?? {};
  if (mine.liveVerify?.enabled !== true) return { unmeasured: ['live verification is off, and nothing was sent. The user turns it on with service.liveVerify.enabled in .emberdoor/config.json'] };
  const hosts = new Set((Array.isArray(mine.targets?.production) ? mine.targets.production : []).map((h) => String(h).trim().toLowerCase()));
  const probes = read('live-probes');
  const { findings, unmeasured } = wrongIn({ 'live-probes': probes });
  const bad = new Set(probes.findings.map((f) => f.id));
  const rows = probes.rows.filter((p) => (args.service === undefined || p.service === args.service) && !bad.has(p.id));
  if (!rows.length && !unmeasured.length && !findings.length) unmeasured.push('no address is written for this service');
  const [lines, asked] = [[], []];
  const file = path.join(kernel.stateBase(root), 'audit', 'live-verify.jsonl');
  for (const p of rows) {
    const target = targetOf(p.url, hosts);
    if (target.error) { unmeasured.push(`${p.id}: ${target.error}. Nothing was sent`); continue; }
    kernel.safeMkdir(root, path.dirname(file));
    kernel.safeAppend(root, file, `${JSON.stringify({ ts: new Date().toISOString(), probe: p.id, method: 'GET', url: target.shown })}\n`);
    const got = await request(target.url, Math.min(Math.max(p.maxMs * 3, 5000), 60000));
    asked.push({ probe: p.id, url: target.shown, ...got });
    if (got.error && !got.late) { unmeasured.push(`${p.id}: ${got.error} from ${target.shown}`); continue; }
    if (got.late) { findings.push({ id: p.id, rule: 'too-slow', message: `${got.error}, and you allow ${p.maxMs}` }); continue; }
    lines.push(`${p.id}: ${got.status} in ${got.ms} ms  ${target.shown}`);
    if (got.status !== p.status) findings.push({ id: p.id, rule: 'other-status', message: `it must answer ${p.status} and answered ${got.status}` });
    if (got.ms > p.maxMs) findings.push({ id: p.id, rule: 'too-slow', message: `${got.ms} ms, and you allow ${p.maxMs}` });
  }
  return { findings, unmeasured, lines, extra: { asked } };
});

if (startedDirectly(import.meta.url)) process.exitCode = await startCheck(run);
