#!/usr/bin/env node
/**
 * The size of what a question returns, without any model: the graph's answer against what searching
 * returns for the same question. Every figure is an ESTIMATE (characters / 4). It says nothing about
 * what a session spends, and it is written to standard output only: a file under evals/runs/ is
 * reserved for measured model runs.
 *
 *   node evals/graph/size.mjs [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { loadQuestions, snapshot, ROOT, GRAPH_CLI } from './lib.mjs';

const tokens = (s) => Math.ceil(s.length / 4);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const grep = (dir, args) => {
  const r = spawnSync('git', ['-C', dir, 'grep', '-n', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 && r.status !== 1) throw new Error(`git grep failed: ${r.stderr}`);
  return r.stdout;
};
const hitFiles = (out) => [...new Set(out.split('\n').filter(Boolean).map((l) => l.slice(0, l.indexOf(':'))))].sort();

function measure(dir, q) {
  const base = path.posix.basename(q.file);
  const stem = base.replace(/\.[^.]+$/, '');
  const answer = execFileSync(process.execPath, [GRAPH_CLI, 'importers', q.file, '--root', dir], { encoding: 'utf8' });
  // The skilled search: import statements whose specifier ends in this file name.
  const skilled = grep(dir, ['-E', `(from|import|require\\()[[:space:](]*['"]([^'"]*/)?${escape(stem)}(\\.[cm]?[jt]sx?)?['"]`]);
  // The plain search: the file name anywhere.
  const plain = grep(dir, ['-F', base]);
  const read = hitFiles(plain).filter((f) => f !== q.file).reduce((n, f) => n + tokens(fs.readFileSync(path.join(dir, f), 'utf8')), 0);
  const found = (files) => ({
    hit: q.expected.filter((f) => files.includes(f)).length,
    extra: files.filter((f) => !q.expected.includes(f)).length,
  });
  const graphFiles = [...new Set([...answer.matchAll(/^([^\s:]+):\d+ {2}imports/gm)].map((m) => m[1]))];
  return {
    id: q.id, file: q.file, expected: q.expected.length,
    graph: { tokens: tokens(answer), ...found(graphFiles) },
    skilled: { tokens: tokens(skilled), ...found(hitFiles(skilled)) },
    plain: { tokens: tokens(plain), ...found(hitFiles(plain)) },
    plainAndRead: { tokens: tokens(plain) + read },
  };
}

const sorted = (xs) => [...xs].sort((a, b) => a - b);
const median = (xs) => { const s = sorted(xs); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** 95% percentile bootstrap of the median, seeded so that a rerun prints the same interval. */
function interval(xs, rounds = 10_000) {
  let seed = 20261224;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const medians = Array.from({ length: rounds }, () => median(xs.map(() => xs[Math.floor(next() * xs.length)])));
  const s = sorted(medians);
  return [s[Math.floor(rounds * 0.025)], s[Math.floor(rounds * 0.975)]];
}

export function summarise(rows) {
  const arm = (name) => {
    const t = rows.map((r) => r[name].tokens);
    const diff = rows.map((r) => r[name].tokens - r.graph.tokens);
    const expected = rows.reduce((n, r) => n + r.expected, 0);
    return {
      arm: name,
      tokens: { median: median(t), min: Math.min(...t), max: Math.max(...t), total: t.reduce((a, b) => a + b, 0) },
      ...(name === 'graph' ? {} : { minusGraph: { median: median(diff), ci95: interval(diff), graphSmallerIn: diff.filter((d) => d > 0).length } }),
      ...(rows[0][name].hit === undefined ? {} : {
        found: rows.reduce((n, r) => n + r[name].hit, 0), expected, extra: rows.reduce((n, r) => n + r[name].extra, 0),
      }),
    };
  };
  return { n: rows.length, unit: 'estimated tokens (characters / 4)', arms: ['graph', 'skilled', 'plain', 'plainAndRead'].map(arm) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const questions = loadQuestions();
  const dir = snapshot(questions[0].commit);
  try {
    execFileSync(process.execPath, [GRAPH_CLI, 'build', '--root', dir]);
    const rows = questions.map((q) => measure(dir, q));
    const summary = { ...summarise(rows), commit: questions[0].commit, repository: path.basename(ROOT) };
    process.stdout.write(`${JSON.stringify(process.argv.includes('--json') ? { summary, rows } : summary, null, 2)}\n`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
