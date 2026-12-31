/**
 * The check results of the engagement command (ROADMAP M110, M111; REQ-CONS-ORG-004, -014): one check-result.v1 for
 * the check before the acceptance and one for each line of the review table, in the folder where every check writes.
 * Node standard library only. The last result takes the place of the one before: a pass that is no longer true would lie.
 *
 *   keepResult(root, { name, args, code, said, since })   the file it wrote; `target` when another script asks
 */

import crypto from 'node:crypto';

import { runnerVersion, writeCheckResult } from './checks.mjs';
import { clean } from './register-values.mjs';

const NAME = 'emberdoor-core/lib/engagement-cli.mjs';
/** A checkId has 80 characters of a small alphabet: a longer name keeps its start and a mark of the whole. */
function idOf(name) {
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return id.length <= 80 ? id : `${id.slice(0, 71)}-${crypto.createHash('sha256').update(name).digest('hex').slice(0, 8)}`;
}
const STATUS = { 0: 'pass', 1: 'fail', 2: 'could-not-measure' };

export function keepResult(root, { name, target = 'scripts/engagement.mjs', args, code, said, since }) {
  const now = new Date();
  const excerpt = clean(said).replace(/\s+/g, ' ').slice(0, 600);
  return writeCheckResult(root, {
    schema: 'check-result.v1', producedBy: NAME, checkId: idOf(name), plugin: 'emberdoor-core', kind: 'script', target, args,
    heuristic: false, status: STATUS[code], exitCode: code, signal: null, reason: code === 2 ? 'exit-2' : null, ...(code === 2 ? { reasonDetail: excerpt } : {}),
    evidence: [{ kind: 'command', ref: clean([target, ...args].join(' ')).slice(0, 600), excerpt }],
    startedAt: since.toISOString(), finishedAt: now.toISOString(), durationMs: Math.max(0, now - since),
    tool: { name: NAME, version: runnerVersion() }, runtime: { node: process.version, platform: process.platform },
  });
}
