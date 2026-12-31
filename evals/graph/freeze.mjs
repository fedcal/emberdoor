#!/usr/bin/env node
/**
 * How `questions.v1.jsonl` was written, so that its expected files can be audited. The oracle is a
 * line pattern that shares no code with the graph. It prints the set; with --check it exits 1 when
 * that differs from the frozen file.
 *
 *   node evals/graph/freeze.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { snapshot, ROOT, QUESTIONS } from './lib.mjs';

const COMMIT = 'd4b66933';
const COUNT = 30;
const IMPORT = /^(?:\s*(?:import|export)\b[^'"]*?\bfrom\s*|\s*import\s*|\}\s*from\s*|.*?(?:await import|require)\(\s*)['"](\.{1,2}\/[^'"]+)['"]/;

export function questions() {
  const all = execFileSync('git', ['-C', ROOT, 'ls-tree', '-r', '--name-only', COMMIT], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const known = new Set(all);
  const importers = new Map();
  const dir = snapshot(COMMIT);
  try {
    for (const file of all.filter((f) => /\.(mjs|js|ts|tsx|cjs)$/.test(f))) {
      for (const line of fs.readFileSync(path.join(dir, file), 'utf8').split('\n')) {
        const m = IMPORT.exec(line);
        if (!m || /^\s*(\/\/|\*)/.test(line)) continue;
        const base = path.posix.normalize(`${path.posix.dirname(file)}/${m[1]}`);
        const hit = [base, `${base}.ts`, `${base}.js`, `${base}.mjs`, `${base}/index.ts`, `${base}/index.js`].find((c) => known.has(c));
        if (!hit || hit === file) continue;
        if (!importers.has(hit)) importers.set(hit, new Set());
        importers.get(hit).add(file);
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // Every file with an importer, sorted; COUNT of them at an equal step.
  const files = [...importers.keys()].sort();
  const n = Math.min(COUNT, files.length);
  return Array.from({ length: n }, (_, i) => files[Math.floor((i * files.length) / n)]).map((file, i) => JSON.stringify({
    id: `q${String(i + 1).padStart(2, '0')}`, commit: COMMIT, question: `Which files import ${file}?`, file, expected: [...importers.get(file)].sort(),
  })).join('\n') + '\n';
}

const text = questions();
if (process.argv.includes('--check')) {
  const same = text === fs.readFileSync(QUESTIONS, 'utf8');
  process.stdout.write(same ? 'the frozen set is what the oracle gives\n' : 'the frozen set differs from the oracle\n');
  process.exitCode = same ? 0 : 1;
} else {
  process.stdout.write(text);
}
