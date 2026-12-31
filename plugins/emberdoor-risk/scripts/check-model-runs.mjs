#!/usr/bin/env node
/**
 * Does a model give the same result again, with the same seed and the same input files?
 *
 *   node check-model-runs.mjs <runs.json>
 *
 * { "model": "refund reserve", "seed": 7, "inputs": [{ "path": "in.csv", "sha256": "..." }],
 *   "runs": [{ "on": "2026-12-01", "outputs": ["run-1/out.csv"] }, { "on": "2026-12-02", "outputs": ["run-2/out.csv"] }] }
 *
 * Paths start at the folder of runs.json. You run the model: this only compares files, output by output and byte by byte, so
 * leave a time of day out of them. A model with no chance in it writes "seed": "none". Exit 0: every run gave the
 * same files. 1: one differs, and it is named. 2: could not measure: no seed, an input that changed, fewer than two runs.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const unread = (list) => { for (const s of list) console.error(`could not measure: ${oneLine(s)}`); return 2; };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function shape(doc) {
  if (!isObject(doc)) return ['the file is not an object'];
  const out = [];
  if (!(Number.isFinite(doc.seed) || (typeof doc.seed === 'string' && doc.seed.trim()))) out.push('no seed is recorded');
  if (!Array.isArray(doc.inputs) || !doc.inputs.length || !doc.inputs.every((x) => isObject(x) && typeof x.path === 'string' && /^[0-9a-f]{64}$/.test(x.sha256))) out.push('no input file with its fingerprint is recorded');
  if (!Array.isArray(doc.runs) || doc.runs.length < 2) out.push('two runs are needed to compare');
  else if (!doc.runs.every((r) => isObject(r) && Array.isArray(r.outputs) && r.outputs.length && r.outputs.every((o) => typeof o === 'string'))) out.push('each run lists its output files');
  else if (new Set(doc.runs.map((r) => r.outputs.length)).size > 1) out.push('the runs list a different number of output files');
  else if (new Set(doc.runs.flatMap((r) => r.outputs.map((o) => path.normalize(o)))).size < doc.runs.length * doc.runs[0].outputs.length) out.push('two runs name the same output file, so there is nothing to compare');
  return out;
}

function main([file, ...rest]) {
  if (!file || rest.length) { console.error('usage: check-model-runs.mjs <runs.json>'); return 2; }
  const doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const wrong = shape(doc);
  if (wrong.length) return unread(wrong);
  const print = (rel) => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.resolve(path.dirname(file), rel))).digest('hex'); } catch { return null; } };
  const missing = [...doc.inputs.map((x) => x.path), ...doc.runs.flatMap((r) => r.outputs)].filter((p) => print(p) === null);
  if (missing.length) return unread(missing.map((p) => `${p} cannot be read`));
  const changed = doc.inputs.filter((x) => print(x.path) !== x.sha256);
  if (changed.length) return unread(changed.map((x) => `the input ${x.path} is not the one that was recorded`));
  const [first, ...more] = doc.runs;
  const differs = more.flatMap((r) => r.outputs.filter((o, i) => print(o) !== print(first.outputs[i])).map((o) => `${o} differs from ${first.outputs[r.outputs.indexOf(o)]}`));
  for (const s of differs) console.log(oneLine(s));
  if (differs.length) return 1;
  console.log(`${doc.runs.length} runs gave the same ${first.outputs.length} file${first.outputs.length === 1 ? '' : 's'}. The same result twice is not a right result.`);
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread([e.code ? `the file cannot be read (${e.code})` : 'the file is not JSON']); }
