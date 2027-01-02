#!/usr/bin/env node
/**
 * live-verify: after a change, does the user's own service answer as it must?
 *
 *   node live-verify.mjs [--service <id>] [--root <dir>] [--json]
 *
 * It sends one GET to each address of the register live-probes, and only when service.liveVerify.enabled is true and the host is
 * written in service.targets.production. A name that leads to this computer or to a private network is not asked, unless
 * service.liveVerify.allowPrivate is true. The hosts are printed before the first request. No cookie, no credential, no redirection followed, no body read. Each request is written in
 * .emberdoor/audit/live-verify.jsonl before it is sent, without the part of the address after "?".
 * EXIT CODES: 0 every address answered as expected · 1 another status, or too slow, also when another address was not
 * measured · 2 nothing found, and something not measured: not enabled, a host not declared (nothing is sent to it), or no answer to
 * compare. What was not measured is always printed.
 */
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';

import { checkScript, startCheck, wrongIn } from '../lib/check-run.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { addressesOf, isInternal } from '../lib/public-address.mjs';

/** The address without what may be secret, or why it may not be asked. */
function targetOf(text, hosts) {
  let url;
  try { url = new URL(text); } catch { return { error: 'the address cannot be read' }; }
  const shown = `${url.protocol}//${url.host}${url.pathname}`;
  if (!['http:', 'https:'].includes(url.protocol)) return { shown, error: 'only http and https are asked' };
  if (url.username || url.password) return { shown, error: 'the address holds a name or a password: remove it' };
  return hosts.has(url.host.toLowerCase()) ? { shown, url } : { shown, error: `target-not-declared: ${url.host} is not in service.targets.production` };
}

/** { status, ms } or { error }. The time ends when the answer begins. It connects to `address`, which was checked, and not to
 * whatever the name means a moment later. */
function get(url, limit, address) {
  const started = performance.now();
  const lookup = (_name, opts, done) => { const family = net.isIP(address); if (opts.all) done(null, [{ address, family }]); else done(null, address, family); };
  return new Promise((answered) => {
    const asked = (url.protocol === 'https:' ? https : http).get(url, { lookup, agent: false, headers: { 'user-agent': 'live-verify' } }, (answer) => {
      clearTimeout(timer);
      answered({ status: answer.statusCode, ms: Math.round(performance.now() - started) });
      answer.destroy();
    });
    const timer = setTimeout(() => { answered({ error: `no answer within ${limit} ms`, late: true }); asked.destroy(); }, limit);
    asked.on('error', (e) => { clearTimeout(timer); answered({ error: `no answer (${e.code ?? e.name})` }); });
  });
}

/** The address to connect to, or why none is. Every address of the name must be a public one, not only the first. */
async function placeOf(url, { resolve, allowPrivate }) {
  let found;
  try { found = await resolve(url.hostname); } catch (e) { return { error: `the name ${url.hostname} has no address (${e.code ?? e.name})` }; }
  if (!found.length) return { error: `the name ${url.hostname} has no address` };
  if (!allowPrivate && found.some(isInternal)) return { error: `internal-address: ${url.hostname} leads to an address inside this computer or a private network. If it is meant, write service.liveVerify.allowPrivate: true` };
  return { address: found[0] };
}

export const run = checkScript({
  usage: 'usage: live-verify.mjs [--service <id>] [--root <dir>] [--json]', values: ['service'],
  boundary: 'One request to each address, once, from this computer. It is no monitoring, and other people may see something else.',
}, async ({ args, root, kernel, read, request = get, resolve = addressesOf, warn = (t) => process.stderr.write(`${t}\n`) }) => {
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
  const ready = [];
  for (const p of rows) {
    const target = targetOf(p.url, hosts);
    const place = target.error ? target : await placeOf(target.url, { resolve, allowPrivate: mine.liveVerify.allowPrivate === true });
    if (place.error) unmeasured.push(`${p.id}: ${place.error}. Nothing was sent`);
    else ready.push({ p, target, address: place.address });
  }
  // Said before anything leaves: a project that somebody else wrote may hold both the switch and the addresses.
  if (ready.length) warn(`live-verify sends ${ready.length} requests to ${[...new Set(ready.map((r) => r.target.url.host))].join(', ')}`);
  for (const { p, target, address } of ready) {
    kernel.safeMkdir(root, path.dirname(file));
    kernel.safeAppend(root, file, `${JSON.stringify({ ts: new Date().toISOString(), probe: p.id, method: 'GET', url: target.shown })}\n`);
    const got = await request(target.url, Math.min(Math.max(p.maxMs * 3, 5000), 60000), address);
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
