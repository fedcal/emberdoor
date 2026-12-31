#!/usr/bin/env node
/**
 * Does this repository still use the shared pipeline, container and environment files as they were given?
 *
 *   node check-paved-path.mjs --provider <folder> --consumer <folder>
 *
 * The provider has paved-path.json: { "version": 3, "files": [".github/workflows/ci.yml", "Dockerfile"] }
 * The consumer has paved-path.used.json: { "version": 3, "deviations": [{ "file": "Dockerfile", "reason": "..." }] }
 * Exit 0: each copy is the same byte for byte, or its deviation has a reason. 1: a copy was edited, is missing, or the
 * path moved on (path-behind). 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 220);
const unread = (s) => { console.error(`could not measure: ${oneLine(s)}`); return 2; };
const text = (v) => typeof v === 'string' && v.trim() !== '';
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

/** Lines that only one side has, counted with repeats. A line that only moved is not counted. */
function changedLines(a, b) {
  const count = (s) => s.split(/\r?\n/).reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map());
  const [x, y] = [count(a), count(b)];
  return [...new Set([...x.keys(), ...y.keys()])].reduce((sum, l) => sum + Math.abs((x.get(l) ?? 0) - (y.get(l) ?? 0)), 0);
}

function inside(root, file) {
  const at = path.resolve(root, file);
  if (!at.startsWith(root + path.sep)) throw new Error(`${file} is outside its folder`);
  return at;
}

/** Why the two records cannot be compared, or null. */
function shape(provider, { version, files }, { version: mine }) {
  if (!Number.isInteger(version) || !Number.isInteger(mine)) return 'a version must be a whole number on both sides';
  if (!Array.isArray(files) || !files.length || !files.every(text)) return 'the path lists no file';
  if (mine > version) return `the consumer says version ${mine}, and the provider is at ${version}`;
  const missing = files.filter((f) => !fs.existsSync(inside(provider, f)));
  return missing.length ? `the provider does not have ${missing.join(', ')}` : null;
}

/** null when the copy is the same, else what is different and the reason recorded for it. */
function compare(given, copy, reason) {
  if (!fs.existsSync(copy)) return { what: 'is not there', reason };
  const [a, b] = [fs.readFileSync(given), fs.readFileSync(copy)];
  if (a.equals(b)) return null;
  const n = changedLines(a.toString('utf8'), b.toString('utf8'));
  return { what: n ? `${n} lines differ` : 'the same lines in another order, or other line endings', reason };
}

function main(argv) {
  const opt = Object.fromEntries(argv.map((a, i) => [a, argv[i + 1]]).filter((_, i) => i % 2 === 0));
  if (argv.length !== 4 || !opt['--provider'] || !opt['--consumer']) { console.error('usage: check-paved-path.mjs --provider <folder> --consumer <folder>'); return 2; }
  const [provider, consumer] = [opt['--provider'], opt['--consumer']].map((p) => path.resolve(p));
  const [manifest, record] = [path.join(provider, 'paved-path.json'), path.join(consumer, 'paved-path.used.json')];
  if (!fs.existsSync(manifest)) return unread('the provider has no paved-path.json');
  if (!fs.existsSync(record)) return unread('the consumer has no paved-path.used.json, so its version is not known');
  const [path_, used] = [json(manifest), json(record)];
  const wrong = shape(provider, path_, used);
  if (wrong) return unread(wrong);
  const why = (file) => (used.deviations ?? []).find((d) => d?.file === file && text(d.reason))?.reason;
  const different = path_.files.map((file) => ({ file, ...compare(inside(provider, file), inside(consumer, file), why(file)) })).filter((d) => d.what);
  const behind = used.version < path_.version;
  if (behind) console.log(`path-behind: version ${used.version} is used, and ${path_.version} is the current one`);
  for (const d of different) console.log(oneLine(`${d.file}: ${d.what}${d.reason ? `, on purpose: ${d.reason}` : ''}`));
  if (behind || different.some((d) => !d.reason)) return 1;
  console.log(`${path_.files.length} files of version ${path_.version}: ${path_.files.length - different.length} the same, ${different.length} different on purpose. Whether the pipeline passes here was not tried.`);
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e.code ? `a file cannot be read (${e.code})` : e instanceof SyntaxError ? 'a file is not JSON' : e.message); }
