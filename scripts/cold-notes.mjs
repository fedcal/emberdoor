#!/usr/bin/env node
/**
 * Prints the part of the release notes that quotes the first start of each hook on Windows (ROADMAP M85,
 * REQ-BENCH-P-008), read from the files that `emberdoor bench hooks --cold` wrote on the Validate run.
 *
 *   node scripts/cold-notes.mjs <folder with the bench-hooks-*.json files>
 *
 * The Windows legs are those of the matrix, one for each line of scripts/data/node-lts.json.
 *
 * Exit 0 when every leg has its figures. Exit 2 when one has none, or its file cannot be read: the text printed
 * then names the leg, or says that nothing was measured, so that the notes never leave a figure out in silence.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_REL, loadNodeLts, matrixOf } from './lib/node-lts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TITLE = '\n### First start of each hook on Windows\n';
const number = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;

/** The figures of the leg of one Node line, or null, with the reason in the log. */
function runOf(folder, line) {
  const name = `bench-hooks-cold-windows-latest-node${line}.json`;
  try {
    const run = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    if (run.format !== 'emberdoor-bench-hooks' || run.platform !== 'win32' || !new RegExp(`^v${line}\\.\\d+\\.\\d+$`).test(run.node)) throw new Error('it is not the file of that leg');
    const hooks = Object.entries(run.hooks).filter(([hook, h]) => /^[a-z-]+$/.test(hook) && number(h.cold) && number(h.p50));
    if (!hooks.length) throw new Error('it holds no first start');
    return { node: run.node, hooks: Object.fromEntries(hooks) };
  } catch (e) {
    console.error(`cold-notes: no figure from ${name}: ${e.message}`);
    return null;
  }
}

function table(runs) {
  const hooks = [...new Set(runs.flatMap((r) => Object.keys(r.hooks)))].sort();
  const row = (cells) => `| ${cells.join(' | ')} |`;
  return [
    'Milliseconds from start to exit on a new GitHub machine: the first start, then the median of the later ones. Measured once for each Node version; there is no limit on these figures.\n',
    row(['Hook', ...runs.map((r) => `Node ${r.node.slice(1)}`)]),
    row(['---', ...runs.map(() => '---')]),
    ...hooks.map((h) => row([`\`${h}\``, ...runs.map(({ hooks: k }) => (k[h] ? `${k[h].cold} / ${k[h].p50}` : 'not measured'))])),
  ].join('\n');
}

const legs = matrixOf(loadNodeLts(path.join(ROOT, DATA_REL))).node.map((line) => ({ line, run: runOf(process.argv[2] ?? '', line) }));
const runs = legs.filter((l) => l.run).map((l) => l.run);
const missing = legs.filter((l) => !l.run).map((l) => l.line);
console.log(TITLE);
console.log(runs.length ? table(runs) : 'The first start of the hooks on Windows was not measured for this release.');
if (runs.length && missing.length) console.log(`\nNo figure from the Windows ${missing.length > 1 ? 'legs' : 'leg'} of Node ${missing.join(', ')}.`);
process.exitCode = missing.length ? 2 : 0;
