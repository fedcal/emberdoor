#!/usr/bin/env node
/**
 * Guard "Scan wide, strike narrow" (ROADMAP §4.1, M13/M14, decision D3).
 *
 *   node scripts/sync-lateral-card.mjs            # remove a static block from any pilot agent
 *   node scripts/sync-lateral-card.mjs --check    # write nothing; exit 1 on a static block or an oversized Card
 *   node scripts/sync-lateral-card.mjs --rollback # remove a block from EVERY agent (the M14 rollback)
 *   node scripts/sync-lateral-card.mjs --root DIR # operate on another checkout (tests use a copy)
 *
 * The Card (the `## Card` section of plugins/emberdoor-core/references/lateral-strike.md) is sent
 * to the agents in plugins/emberdoor-core/data/lateral-pilot.json by hooks/lateral-inject.mjs, and
 * only when .emberdoor/config.json sets lateral.enabled true. An agent file must carry no copy of it.
 * To switch the protocol off in a project, set lateral.enabled false: no agent receives text.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncPilot, rollback } from './lib/lateral-card.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check');
const rootAt = args.indexOf('--root');
const root = rootAt >= 0 ? path.resolve(args[rootAt + 1] ?? '.') : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  if (args.includes('--rollback')) {
    const { changed, problems } = rollback(root);
    for (const f of changed) console.log(`  rolled back ${f}`);
    for (const p of problems) console.log(`  ✗ ${p}`);
    console.log(changed.length ? `  ${changed.length} agent(s) cleaned` : '  no agent carried a block');
    process.exitCode = problems.length ? 1 : 0;
  } else {
    const { results, problems } = syncPilot(root, { check });
    for (const r of results) console.log(`  ${r.state === 'current' ? 'ok  ' : check ? '✗   ' : 'sync'} ${r.file}: ${r.state}`);
    for (const p of problems) console.log(`  ✗ ${p}`);
    process.exitCode = problems.length ? 1 : 0;
  }
} catch (e) {
  console.log(`  ✗ ${e.message}`);
  process.exitCode = 2;
}
