#!/usr/bin/env node
/**
 * Replay recorded sessions through the test-order check at `tdd: gate` and count the false
 * blocks (ROADMAP M94, REQ-SP-014).
 *
 *   node evals/verify-gate/replay.mjs [--min <sessions>] [--corpus <file>] [--json]
 *
 * Each session of the corpus is expanded into transcript lines, read by the code the hook uses
 * (lib/transcript.mjs, lib/test-order.mjs) and decided at level `gate`. The live configuration
 * does not accept `gate`: test-order evidence warns and never blocks. This run is how the cost
 * of a blocking level is measured without shipping one.
 *
 * Exit 0: every session got the decision its label expects. Exit 1: a false block or a missed
 * block. Exit 2: could-not-measure — the corpus cannot be read, or it is smaller than the
 * minimum the maintainer sets (ROADMAP Q37; `minSessions` in config.json, or --min).
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE, CORE, expand, args } from './lib.mjs';

const lib = (name) => import(pathToFileURL(path.join(CORE, 'lib', name)).href);
const cnm = (why) => { console.log(`could-not-measure: ${why}`); process.exit(2); };

let opt;
try { opt = args(process.argv.slice(2), { min: '', corpus: path.join(HERE, 'tdd-replay.v1.jsonl'), json: false }); } catch (err) { console.error(String(err.message)); process.exit(1); }

let min = opt.min === '' ? null : Number(opt.min);
if (min === null) {
  try { min = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8')).minSessions ?? null; } catch { min = null; }
}
if (!Number.isInteger(min) || min < 1) cnm('the minimum corpus size is not set. It is the maintainer\'s number (ROADMAP Q37): write it as "minSessions" in evals/verify-gate/config.json, or pass --min <n> for a trial run.');

let sessions;
try {
  sessions = fs.readFileSync(opt.corpus, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
} catch (err) {
  cnm(`cannot read the corpus ${opt.corpus} (${err.code ?? err.message}).`);
}
if (sessions.length < min) cnm(`the corpus holds ${sessions.length} session(s), fewer than the minimum of ${min} (ROADMAP Q37). No rate is reported from a corpus this small.`);

const { turnEvents } = await lib('transcript.mjs');
const { testOrder, tddDecision } = await lib('test-order.mjs');
const { loadStacks } = await lib('stacks.mjs');
const data = loadStacks();
const LEVEL = 'gate';

const results = sessions.map((s) => {
  const turn = turnEvents(expand(s.steps), { data });
  const order = testOrder(turn.events, { complete: turn.reachedTurnStart });
  const decision = tddDecision(order, LEVEL) === 'deny' ? 'deny' : 'allow';
  return { id: s.id, expect: s.expect, decision, verdict: order.verdict, detail: order.detail };
});
const allow = results.filter((r) => r.expect === 'allow');
const deny = results.filter((r) => r.expect === 'deny');
const falseBlocks = allow.filter((r) => r.decision === 'deny');
const missedBlocks = deny.filter((r) => r.decision === 'allow');
const summary = { level: LEVEL, corpus: path.basename(opt.corpus), sessions: results, total: results.length, minimum: min,
  denied: results.filter((r) => r.decision === 'deny').length, falseBlocks: falseBlocks.length, missedBlocks: missedBlocks.length };

if (opt.json) console.log(JSON.stringify(summary, null, 2));
else {
  console.log(`tdd replay at level ${LEVEL}: ${summary.total} sessions (minimum ${min}), ${summary.denied} denied`);
  console.log(`false blocks: ${falseBlocks.length} of ${allow.length} sessions that follow test-first or write no source${falseBlocks.length ? ` (${falseBlocks.map((r) => r.id).join(', ')})` : ''}`);
  console.log(`missed blocks: ${missedBlocks.length} of ${deny.length} sessions that write source before a failing test run${missedBlocks.length ? ` (${missedBlocks.map((r) => r.id).join(', ')})` : ''}`);
}
process.exit(falseBlocks.length || missedBlocks.length ? 1 : 0);
