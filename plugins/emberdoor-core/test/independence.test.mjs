// ROADMAP M92 (D28, D33): Emberdoor is self-contained. The name of the other plugin appears only in
// comparison pages, the comparison arm of the outcome eval and one attribution line in NOTICE.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkDisciplines, ALLOWED_SITES } from '../../../scripts/lib/discipline-gate.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
// Built from parts so this file does not itself name the plugin under plugins/.
const NAME = new RegExp('super' + 'powers', 'i');
const TOKEN = 'super' + 'powers';

const list = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && !String(e.parentPath).includes('node_modules')).map((e) => path.join(e.parentPath, e.name)) : [];
const rel = (f) => path.relative(REPO, f).split(path.sep).join('/');

describe('normative texts', () => {
  test('no soft-dependency or never-reimplement wording remains', () => {
    const re = new RegExp(`soft dependency|never duplicate .${TOKEN}|never reimplement`, 'i');
    for (const f of ['AUTHORING.md', 'NOTICE', 'CONTRIBUTING.md', 'README.md', 'README.it.md']) {
      assert.ok(!re.test(fs.readFileSync(path.join(REPO, f), 'utf8')), f);
    }
  });
  test('the name appears in NOTICE once, as attribution, and in no other root text', () => {
    assert.equal((fs.readFileSync(path.join(REPO, 'NOTICE'), 'utf8').match(new RegExp(TOKEN, 'gi')) || []).length, 2, 'attribution line plus its URL');
    for (const f of ['AUTHORING.md', 'CONTRIBUTING.md', 'README.md', 'README.it.md']) {
      assert.ok(!NAME.test(fs.readFileSync(path.join(REPO, f), 'utf8')), f);
    }
  });
});

describe('name rule (D33): the list of files that may name the plugin', () => {
  const ALLOWED = new Set([
    // comparison pages
    `site/src/content/docs/en/project/emberdoor-and-${TOKEN}.md`, `site/src/content/docs/it/project/emberdoor-and-${TOKEN}.md`,
    'site/src/content/docs/en/start/why-emberdoor.md', 'site/src/content/docs/it/start/why-emberdoor.md',
    // history mirrors of CHANGELOG.md, ROADMAP.md and the decision log
    'site/src/content/docs/en/project/changelog.md', 'site/src/content/docs/it/project/changelog.md',
    'site/src/content/docs/en/project/roadmap.md', 'site/src/content/docs/it/project/roadmap.md',
    'site/src/content/docs/en/project/decisions.md', 'site/src/content/docs/it/project/decisions.md',
    'site/src/content/docs/en/project/story.md', 'site/src/content/docs/it/project/story.md',
    'NOTICE',
  ]);
  test('only allowed files, evals/ (the comparison arm) and history name it', () => {
    const files = [...list(path.join(REPO, 'site/src/content/docs')), ...['NOTICE', 'README.md', 'README.it.md', 'CONTRIBUTING.md', 'AUTHORING.md'].map((f) => path.join(REPO, f))];
    const offenders = files.filter((f) => NAME.test(fs.readFileSync(f, 'utf8'))).map(rel).filter((f) => !ALLOWED.has(f));
    assert.deepEqual(offenders, []);
  });
  test('no file under plugins/ names it', () => {
    const offenders = list(path.join(REPO, 'plugins')).filter((f) => /\.(md|mjs|js|json|ya?ml|sh)$/.test(f))
      .filter((f) => NAME.test(fs.readFileSync(f, 'utf8'))).map(rel);
    assert.deepEqual(offenders, []);
  });
});

describe('discipline gate', () => {
  const fixture = (files) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'disc-'));
    for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), body); }
    return root;
  };
  test('fails on a fixture asset naming a skill id of the other plugin, naming file and line', () => {
    const root = fixture({ 'plugins/emberdoor-x/skills/s/SKILL.md': `a\nInvoke \`${TOKEN}:test-driven-development\`.\n` });
    const r = checkDisciplines({ root });
    assert.equal(r.status, 'drift');
    assert.match(r.errors[0], /^plugins\/emberdoor-x\/skills\/s\/SKILL\.md:2:/);
  });
  test('an allowed site is exempt, others are not', () => {
    const root = fixture({ 'plugins/emberdoor-x/a.md': TOKEN, 'plugins/emberdoor-x/b.md': TOKEN });
    const r = checkDisciplines({ root, allowed: ['plugins/emberdoor-x/a.md'] });
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0], /b\.md:1/);
  });
  test('a dangling emberdoor-<plugin>:<id> fails, a real one passes', () => {
    const root = fixture({ 'plugins/emberdoor-x/skills/real/SKILL.md': 'see `emberdoor-x:ghost` and `emberdoor-x:real`' });
    const r = checkDisciplines({ root });
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0], /emberdoor-x:ghost/);
  });
  test('the allowed-sites list cannot grow: pinned at 0', () => {
    assert.ok(ALLOWED_SITES.length <= 0, `ALLOWED_SITES has ${ALLOWED_SITES.length} entries; it may only shrink`);
  });
  test('validate-assets prints the allowed-sites length', () => {
    const r = spawnSync('node', ['scripts/validate-assets.mjs'], { cwd: REPO, encoding: 'utf8' });
    assert.match(r.stdout, /disciplines: \w+ \(allowed sites: \d+, \d+ files\)/);
  });
  test('the real repository is clean', () => {
    const r = checkDisciplines({ root: REPO });
    assert.deepEqual(r.errors, []);
  });
  test('the fallback files are gone and no asset sends a reader to one', () => {
    const files = list(path.join(REPO, 'plugins')).filter((f) => !f.endsWith('independence.test.mjs'));
    assert.deepEqual(files.filter((f) => /-fallback\.md$/.test(f)).map(rel), []);
    const citing = files.filter((f) => /\.(md|mjs|js|json|ya?ml)$/.test(f))
      .filter((f) => /(?:tdd|brainstorm)-fallback|\bReduced rules?\b|reduced (?:rules?|checklist) (?:is|are) in/.test(fs.readFileSync(f, 'utf8'))).map(rel);
    assert.deepEqual(citing, []);
  });
});

describe('memory', () => {
  test('the dependency fact is deleted and the independence decision is found first', () => {
    assert.ok(!fs.existsSync(path.join(REPO, '.foundry/memory/facts/fact-0004.md')));
    const r = spawnSync('node', ['plugins/emberdoor-core/bin/emberdoor.mjs', 'memory', 'search', TOKEN], { cwd: REPO, encoding: 'utf8' });
    assert.match(r.stdout.split('\n')[0], /^fact-0034\s+\[decision/);
    assert.ok(!/fact-0004/.test(r.stdout));
  });
});
