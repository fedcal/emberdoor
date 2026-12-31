#!/usr/bin/env node
/**
 * Reads what each plugin of this repository costs, as the installed Claude Code estimates it.
 *
 *   node scripts/measure-plugin-cost.mjs [--write]
 *
 * It runs `claude --plugin-dir <plugin> plugin details <plugin>` from an empty folder, because in a folder where
 * the plugin is enabled the command can read the installed copy. That command calls no model. With --write the
 * figures go to scripts/data/plugin-cost.json; the page and the READMEs repeat them, and a test compares the two.
 * Exit 0: every plugin was read. 2: one was not, and nothing is written.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eagerSurface } from '../plugins/emberdoor-core/lib/eager-surface.mjs';
import { pluginRoots } from '../plugins/emberdoor-core/lib/plugins.mjs';
import { DATA_REL, invokedRange, measureAll, totals } from './lib/plugin-cost.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function main(args) {
  const unknown = args.find((a) => a !== '--write');
  if (unknown) { console.error(`unknown option ${unknown}. usage: node scripts/measure-plugin-cost.mjs [--write]`); return 2; }
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-cost-'));
  try {
    const claude = (list) => execFileSync('claude', list, { cwd, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
    let version;
    try { version = /^\d+\.\d+\.\d+/.exec(claude(['--version']))?.[0]; } catch (err) { console.error(`could-not-measure: Claude Code did not start (${err.code ?? err.message})`); return 2; }
    if (!version) { console.error('could-not-measure: Claude Code did not say its version'); return 2; }
    const pluginsDir = path.join(ROOT, 'plugins');
    const estimates = Object.fromEntries(eagerSurface({ pluginsDir }).byPlugin.map((p) => [p.plugin, p.tokens]));
    const found = pluginRoots(pluginsDir).filter((p) => Object.hasOwn(estimates, p.name)).sort((a, b) => (a.name < b.name ? -1 : 1));
    const read = measureAll(found, { estimates, details: ({ name, root }) => claude(['--plugin-dir', root, 'plugin', 'details', name]) });
    if (read.reason) { console.error(`could-not-measure: ${read.reason}. Nothing was written.`); return 2; }
    for (const [name, p] of Object.entries(read.plugins)) console.log(`${name.padEnd(28)} every turn ${p.everyTurn}, when invoked ${invokedRange(p).join(' to ')}, ours ${p.ours}`);
    const all = totals(read);
    console.log(`${`all ${found.length}`.padEnd(28)} every turn ${all.everyTurn}, when invoked ${all.invoked.join(' to ')}, ours ${all.ours}`);
    if (args.includes('--write')) {
      const about = 'Estimates of Claude Code, read by scripts/measure-plugin-cost.mjs. everyTurn: its Always-on figure. whenInvoked: its rounded on-invoke figure of each skill and agent. ours: names and descriptions at four characters per token. Not the tokens billed for a session.';
      const day = new Date();
      const measuredOn = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
      fs.writeFileSync(path.join(ROOT, DATA_REL), `${JSON.stringify({ about, measuredOn, claudeCode: version, platform: process.platform, plugins: read.plugins }, null, 1)}\n`);
      console.log(`written to ${DATA_REL}`);
    }
    return 0;
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

process.exitCode = main(process.argv.slice(2));
