#!/usr/bin/env node
/**
 * How often is the discipline hint right? Precision and recall of data/discipline-routes.json on the committed requests.
 *
 *   node evals/discipline-routing/run.mjs [--misses] [--json]
 *
 * Precision: of the requests that got a hint, how many got the expected one. Recall: of the requests that expect one, how
 * many got it. A wrong hint counts against both. It starts no model. Exit 0 measured, 2 not measured (the set does not
 * match its hash, or a file is missing). There is no threshold, so there is no exit 1.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoutes, routeOf } from '../../plugins/emberdoor-core/lib/discipline-routes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SETS = ['prompts.v1.jsonl', 'prompts.v2.jsonl'];

export function score(rows, routes) {
  const got = rows.map((r) => ({ ...r, got: routeOf(r.prompt, routes)?.skill ?? 'none' }));
  const hinted = got.filter((r) => r.got !== 'none');
  const wanted = got.filter((r) => r.expected !== 'none');
  const right = hinted.filter((r) => r.got === r.expected);
  return { requests: rows.length, right: right.length, hinted: hinted.length, wanted: wanted.length, misses: got.filter((r) => r.got !== r.expected) };
}

const share = (a, b) => (b ? `${a}/${b} (${((100 * a) / b).toFixed(1)}%)` : `0/0 (not measured)`);

function main(args) {
  const unknown = args.find((a) => !['--misses', '--json'].includes(a));
  if (unknown) { console.error(`unknown option ${unknown}`); return 2; }
  let rows;
  let routes;
  try {
    const pinned = JSON.parse(fs.readFileSync(path.join(HERE, 'manifest.json'), 'utf8'));
    rows = [];
    for (const set of SETS) {
      const text = fs.readFileSync(path.join(HERE, set), 'utf8');
      if (crypto.createHash('sha256').update(text).digest('hex') !== pinned[set]) { console.error(`${set} does not match its hash in manifest.json: not measured`); return 2; }
      rows.push(...text.trim().split('\n').map((l) => JSON.parse(l)));
    }
    routes = loadRoutes();
  } catch (e) { console.error(`not measured: ${e.message}`); return 2; }
  const parts = Object.fromEntries(['held', 'tune', 'review'].map((p) => [p, score(rows.filter((r) => r.part === p), routes)]));
  if (args.includes('--json')) { console.log(JSON.stringify(parts, null, 2)); return 0; }
  for (const [name, s] of Object.entries(parts)) {
    console.log(`${name}: ${s.requests} requests, precision ${share(s.right, s.hinted)}, recall ${share(s.right, s.wanted)}`);
    if (args.includes('--misses')) for (const m of s.misses) console.log(`  ${m.id} expected ${m.expected}, got ${m.got}`);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
