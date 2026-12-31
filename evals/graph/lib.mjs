import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stateBase } from '../../plugins/emberdoor-graph/lib/state-folders.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
export const GRAPH_CLI = path.join(ROOT, 'plugins', 'emberdoor-graph', 'scripts', 'graph.mjs');
export const KERNEL = path.join(ROOT, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs');
export const QUESTIONS = path.join(HERE, 'questions.v1.jsonl');
/** The question set was frozen with this hash before any measurement. A changed set is a new version. */
export const QUESTIONS_SHA256 = '07b02dbe6a09e44912fba59f5ebe3c4c5f8b220d100f5a999eb50b38cd827952';

export function loadQuestions(file = QUESTIONS, expected = QUESTIONS_SHA256) {
  const bytes = fs.readFileSync(file);
  const got = crypto.createHash('sha256').update(bytes).digest('hex');
  if (got !== expected) throw new Error(`${path.basename(file)} is not the frozen set (sha256 ${got.slice(0, 12)}…)`);
  return bytes.toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

/** The tree of the commit the questions are asked about, as its own repository outside this one. */
export function snapshot(commit) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'graph-eval-'));
  const tar = execFileSync('git', ['-C', ROOT, 'archive', commit], { maxBuffer: 256 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

/** How many questions the graph has answered in `dir`, from the events the plugin records. */
export function lookups(dir) {
  let text;
  try { text = fs.readFileSync(path.join(stateBase(dir), 'metrics', 'events.jsonl'), 'utf8'); } catch (err) { if (err.code === 'ENOENT') return 0; throw err; }
  return text.split('\n').filter((l) => l.includes('"kind":"graph_lookup"')).length;
}
