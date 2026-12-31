#!/usr/bin/env node
/**
 * test-phase: what to settle, cover, record and stop for in one phase of a security test, only for a test that is covered now.
 *
 *   node test-phase.mjs --phase web-api|network|identity|cloud-tenant|post-exploitation --test <row id> [--root <dir>] [--json]
 *
 * EXIT CODES: 0 the test is covered, the phase is printed · 1 refused, with every reason · 2 could not tell, which is a refusal too.
 * Nothing about the phase is printed on 1 or 2. It names no tool and no command, starts nothing and contacts nothing.
 */
import fs from 'node:fs';

import { UNCLEAR } from '../lib/authorisation.mjs';
import { options, plain, rootOf } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { judgePlanned } from '../lib/planned-test.mjs';

const data = (name) => JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
export const phases = () => data('test-phases');
const BOUNDARY = 'This compares what was written down. It does not say that the test is lawful, and the provider can have changed its rules since they were read.';

/** Why this test may not go on into this phase; empty when it may. */
function refusals({ phase, planned, permission, verdict, provider, now, kernel }) {
  const out = verdict.reasons.map((r) => ({ rule: r.rule, message: r.message, unsure: UNCLEAR.has(r.rule) }));
  if (planned.state !== 'planned') out.push({ rule: 'test-not-planned', message: `the test is ${planned.state}` });
  if (!phase.activities.includes(planned.activity)) out.push({ rule: 'other-phase', message: `the test is for ${planned.activity}, and this phase uses ${phase.activities.join(', ')}` });
  if (permission && kernel.instant(permission.validFrom) > now.getTime()) out.push({ rule: 'not-active-yet', message: `the permission begins at ${permission.validFrom}` });
  if (phase.needsProviderRules && permission) {
    if (permission.hosting !== 'third-party' || !permission.providerNotice) out.push({ rule: 'no-provider-rules', message: 'the permission holds no rules or answer of the cloud provider' });
    else if (!provider) out.push({ rule: 'provider-not-read', message: `the rules of ${permission.provider} are not among those read here: a person reads them first`, unsure: true });
  }
  return out;
}

const listed = (title, lines) => [`${title}:`, ...lines.map((l) => `  - ${l}`)];
const printed = ({ phase, planned, permission, provider, windows }) => [
  `${phase.title}: test ${planned.id}, covered by ${permission.id} until ${planned.endsAt}`,
  `Systems: ${planned.targets.join(', ')}`, `Stop at once when: ${permission.haltingCriteria}`, ...phase.stop.map((s) => `Stop at once when: ${s}`),
  `Call first: ${permission.emergencyContact}, ${permission.emergencyReach}`, ...(permission.prohibited ? [`Forbidden: ${permission.prohibited}`] : []),
  ...listed('Settle first', phase.settle), ...listed('Cover', phase.cover), ...listed('Record', phase.record), ...listed('Hand on', phase.handOn),
  ...(phase.needsProviderRules ? listed(`Rules of the provider, read on ${provider.readOn}; open them again today: ${provider.pages.join(' ')}`, provider.rules) : []),
  windows,
];

export async function run(argv, { now = new Date(), out = console.log, env = process.env } = {}) {
  const { phases: all, windows } = phases();
  const usage = `usage: test-phase.mjs --phase ${all.map((p) => p.id).join('|')} --test <row id> [--root <dir>] [--json]`;
  const args = options(argv, { values: ['root', 'phase', 'test'], usage });
  const stop = (message) => { out(args.json ? JSON.stringify({ code: 2, refused: [{ rule: 'could-not-tell', message }], boundary: BOUNDARY }) : `could not measure: ${plain(message)}\nREFUSED: do not go on.`); return 2; };
  if (args.error) return stop(args.error);
  const phase = all.find((p) => p.id === args.phase);
  if (!phase || !args.test) return stop(`say which phase and which planned test. ${usage}`);
  const root = rootOf(args);
  const kernel = root.error ? root : await loadKernel({ env });
  if (kernel.error) return stop(kernel.error);
  const [tests, authorisations] = ['security-tests', 'test-authorisations'].map((id) => readRegister(kernel, id, { root: root.dir, now }));
  const unread = [...tests.unmeasured.map((u) => `security-tests: ${u}`), ...authorisations.unmeasured.map((u) => `test-authorisations: ${u}`)];
  if (unread.length) return stop(`no active engagement can be read: ${unread.join('; ')}`);
  const planned = tests.rows.find((t) => kernel.normal(String(t.id)) === kernel.normal(args.test));
  if (!planned) return stop(`no test is named "${args.test}"`);
  const verdict = judgePlanned(planned, { tests, authorisations, now, kernel });
  const permission = authorisations.rows.find((a) => a.id === planned.authorisation) ?? null;
  const provider = data('provider-testing-rules').providers.find((p) => permission?.provider && p.names.includes(kernel.normal(permission.provider).toLowerCase())) ?? null;
  const refused = refusals({ phase, planned, permission, verdict, provider, now, kernel });
  if (refused.length || !permission) {
    const code = refused.some((r) => r.unsure) || !permission ? 2 : 1;
    out(args.json ? JSON.stringify({ code, refused, boundary: BOUNDARY }, null, 2) : [...refused.map((r) => `${planned.id}  ${r.rule}: ${r.message}`), 'REFUSED: do not go on.', BOUNDARY].map(plain).join('\n'));
    return code;
  }
  out(args.json ? JSON.stringify({ code: 0, phase, test: planned.id, authorisation: permission.id, provider, boundary: BOUNDARY }, null, 2) : [...printed({ phase, planned, permission, provider, windows }), BOUNDARY].map(plain).join('\n'));
  return 0;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(`could not measure: ${plain(e.message)}\nREFUSED: do not go on.`); return 2; });
}
