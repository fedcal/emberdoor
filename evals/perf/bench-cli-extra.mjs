#!/usr/bin/env node
/**
 * The CLI commands that answer "could-not-measure" (exit 2) in a bare `emberdoor init` project,
 * timed again with the inputs that make them do their real work (evals/perf, item 3):
 *   - `emberdoor models audit` with --agents for every plugin's agents/ directory in this tree;
 *   - `emberdoor packs list|check` against the pack.v2 fixtures in emberdoor-core/test/fixtures, because
 *     no shipped pack declares checks[] today (grep -rl '"checks"' plugins finds only fixtures).
 * Timing a command that only discovers it has nothing to do measures the wrong path.
 *
 * Usage: node evals/perf/bench-cli-extra.mjs [--n 30] [--scratch <dir>]
 * Writes evals/perf/results/cli-extra.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { REPO, CLI, stats, timeNode, machineInfo, freshProject, writeResult, flags, scratchRoot } from './lib.mjs';

const f = flags(process.argv.slice(2));
const N = Number(f.n || 30);
const proj = freshProject(scratchRoot(f), 'cli-extra');
const agentDirs = pluginFolders(path.join(REPO, 'plugins')).map((p) => path.join(REPO, 'plugins', p, 'agents')).filter((d) => fs.existsSync(d));
const FX = path.join(REPO, 'plugins', 'emberdoor-core', 'test', 'fixtures', 'packs', 'plugins');
const COMMANDS = {
  [`emberdoor models audit --agents x${agentDirs.length}`]: [CLI, 'models', 'audit', ...agentDirs.flatMap((d) => ['--agents', d])],
  'emberdoor packs list (fixtures)': [CLI, 'packs', 'list', '--plugins-dir', FX],
  'emberdoor packs check standard/fx-std (fixtures)': [CLI, 'packs', 'check', 'standard/fx-std', '--plugins-dir', FX],
  'emberdoor packs check tax/it (fixtures)': [CLI, 'packs', 'check', 'tax/it', '--plugins-dir', FX],
};
const out = {};
for (const [name, args] of Object.entries(COMMANDS)) {
  const ms = []; const codes = new Set(); let last;
  for (let i = 0; i < N; i += 1) { last = timeNode(args, { cwd: proj, env: { CLAUDE_PROJECT_DIR: proj } }); ms.push(last.ms); codes.add(last.status); }
  out[name] = { ...stats(ms), samples: ms.map((x) => Math.round(x * 100) / 100), exitCodes: [...codes], stdoutHead: last.stdout.split('\n').slice(0, 2).join(' | ').slice(0, 200), stderrHead: last.stderr.slice(0, 200) };
  process.stderr.write(`${name}: p50 ${out[name].p50} exit ${[...codes]}\n`);
}
console.log(writeResult('cli-extra', { machine: machineInfo(), n: N, commands: out }));
