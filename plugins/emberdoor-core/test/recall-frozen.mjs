// A project that holds the frozen copy of this repository's facts and runbook headings
// (evals/recall/facts.v1.json). Floors, ceilings and the published figure of the prompt hook are read
// on it, so they change only when the hook does.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The root of a new project with the frozen memory; `after` removes it. */
export function frozenProject(after) {
  const { facts, runbooks } = JSON.parse(fs.readFileSync(path.join(REPO, 'evals', 'recall', 'facts.v1.json'), 'utf8'));
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'recall-frozen-')));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  const state = path.join(root, '.emberdoor');
  fs.mkdirSync(path.join(state, 'memory', 'facts'), { recursive: true });
  fs.mkdirSync(path.join(state, 'runbooks'));
  fs.writeFileSync(path.join(state, 'config.json'), '{}');
  for (const [name, text] of Object.entries(facts)) fs.writeFileSync(path.join(state, 'memory', 'facts', name), text);
  for (const b of runbooks) {
    fs.writeFileSync(path.join(state, 'runbooks', `${b.slug}.md`), `---\ntitle: ${JSON.stringify(b.title)}\ntrigger: ${JSON.stringify(b.trigger)}\n---\n`);
  }
  return root;
}
