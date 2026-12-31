/** ROADMAP M139: the release runbook asks for the platform's state, a runbook gives the five steps by hand, and the kept records hold. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup } from './scan-helpers.mjs';
import { project } from './inventory-helpers.mjs';
import { platformCommand } from '../lib/platform/cli.mjs';
import { CLASSES } from '../lib/platform/checks.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

after(cleanup);
const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const source = { skip: fs.existsSync(path.join(REPO, 'ROADMAP.md')) ? false : 'not a source checkout' };
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
const REVIEW = ['docs', 'reviews', 'm139'];

test('the release runbook runs the status command before the release is started', source, () => {
  const dir = STATE_DIRS.find((d) => fs.existsSync(path.join(REPO, d, 'runbooks', 'publish-release.md')));
  const text = read(dir, 'runbooks', 'publish-release.md');
  const at = text.indexOf('emberdoor.mjs" platform status');
  assert.ok(at > text.indexOf('## Preconditions') && at < text.indexOf('### 1. Decide the version number'));
  const { platforms } = JSON.parse(read(dir, 'platforms.json'));
  assert.deepEqual(platforms.map((p) => p.id), ['claude-code']);
});

test('the runbook for a project without the command has the five steps, each with what proves it', () => {
  const text = fs.readFileSync(path.join(CORE, 'skills', 'runbook', 'references', 'platform-update-runbook.md'), 'utf8');
  const steps = [...text.matchAll(/^### (\d)\. (.+)$/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(steps, [['1', 'Detect the difference'], ['2', 'Read the original entries'], ['3', 'Classify'], ['4', 'Update'], ['5', 'Prove it']]);
  assert.equal(text.match(/^\*\*Done when:\*\*/gm).length, 5);
  for (const c of CLASSES) assert.ok(text.includes(`\`${c}\``), c);
  assert.doesNotMatch(text, /emberdoor platform|emberdoor\.mjs/, 'it does not need the command');
  assert.match(fs.readFileSync(path.join(CORE, 'skills', 'runbook', 'SKILL.md'), 'utf8'), /references\/platform-update-runbook\.md/);
});

test('the kept record of the fixture project passes the check, and its text is the changelog\'s', source, () => {
  const at = (f) => read(...REVIEW, 'fixture', f);
  const root = project({ 'CHANGELOG-widgetkit.md': at('CHANGELOG-widgetkit.md'), 'src/list.mjs': at('src/list.mjs'), 'record.json': at('record.json'), 'classes.json': at('classes.json') });
  const out = [];
  const code = platformCommand(['check', 'record.json', 'classes.json'], { root, out: (l) => out.push(l), errOut: (l) => out.push(l) });
  assert.equal(code, 0, out.join('\n'));
});

test('the kept record of Claude Code has one class for each entry and none of its text', source, () => {
  const { entries, from, to } = JSON.parse(read(...REVIEW, 'claude-code-2.1.352-2.1.358.json'));
  assert.deepEqual([from, to, entries.length, new Set(entries.map((e) => e.id)).size], ['2.1.352', '2.1.358', 301, 301]);
  for (const e of entries) {
    assert.ok(CLASSES.includes(e.class) && /^[0-9a-f]{64}$/.test(e.sha256) && e.why, e.id);
    assert.ok(e.class === 'not-relevant' || e.files.every((f) => fs.existsSync(path.join(REPO, f))), e.id);
    assert.equal(e.quote ?? e.text, undefined, `${e.id} holds the text of the changelog`);
  }
});
