#!/usr/bin/env node
/**
 * Prints the part of the release notes that quotes the first start of each hook on Windows (ROADMAP M85,
 * REQ-BENCH-P-008), read from the files that `emberdoor bench hooks --cold` wrote on the Validate run.
 *
 *   node scripts/cold-notes.mjs <folder with the bench-hooks-*.json files>
 *
 * Exit 0 with a table. Exit 2 when no file holds a first start, or one cannot be read: the text printed
 * then says that it was not measured, so that the notes never leave the figure out in silence.
 */
import fs from 'node:fs';
import path from 'node:path';

const TITLE = '\n### First start of each hook on Windows\n';
const number = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;

/** The runs with a first start, by Node line. Throws on a file that is not what the command writes. */
function coldRuns(folder) {
  const names = fs.readdirSync(folder).filter((n) => /^bench-hooks-cold-.*\.json$/.test(n)).sort();
  return names.map((name) => {
    const run = JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'));
    if (run.format !== 'emberdoor-bench-hooks' || run.platform !== 'win32' || !/^v\d+\.\d+\.\d+$/.test(run.node)) throw new Error(name);
    const hooks = Object.entries(run.hooks).filter(([hook, h]) => /^[a-z-]+$/.test(hook) && number(h.cold) && number(h.p50));
    return { node: run.node, hooks: Object.fromEntries(hooks) };
  }).filter((run) => Object.keys(run.hooks).length);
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

let runs = [];
try { runs = coldRuns(process.argv[2]); } catch (e) { console.error(`cold-notes: could not read the figures: ${e.message}`); }
console.log(TITLE);
console.log(runs.length ? table(runs) : 'The first start of the hooks on Windows was not measured for this release.');
process.exitCode = runs.length ? 0 : 2;
