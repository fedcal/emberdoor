#!/usr/bin/env node
/**
 * Print the CI matrix input from scripts/data/node-lts.json as GitHub Actions step outputs:
 *   node=["22","24","26"]
 *   newest=26
 *   legs=[{"os":"ubuntu-latest","node":"22","part":1,"parts":1}, …]
 * Append the output to $GITHUB_OUTPUT. Exits 1 with a message if the data file is invalid.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadNodeLts, legsOf, matrixOf, DATA_REL } from './lib/node-lts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  const data = loadNodeLts(path.join(root, ...DATA_REL.split('/')));
  const { node, newest } = matrixOf(data);
  process.stdout.write(`node=${JSON.stringify(node)}\nnewest=${newest}\nlegs=${JSON.stringify(legsOf(data))}\n`);
} catch (e) {
  process.stderr.write(`${e.message}\n`);
  process.exit(1);
}
