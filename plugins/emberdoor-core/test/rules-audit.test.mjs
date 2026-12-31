/** M98, REQ-MKT-005: `emberdoor rules audit`, which of the rules in a CLAUDE.md a gate enforces. */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { auditRules, classify, sentencesOf } from '../lib/rules-audit.mjs';
import { rulesCommand } from '../lib/user-rules-cli.mjs';
import { makeRoot, overrideFor } from './shell-corpus.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEN = fs.readFileSync(path.join(HERE, 'fixtures', 'ten-rules.md'), 'utf8').replace(/\r\n/g, '\n');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
const project = (text, opts) => { const root = makeRoot(opts); roots.push(root); if (text !== null) fs.writeFileSync(path.join(root, 'CLAUDE.md'), text); return root; };
const run = (root, ...args) => { const lines = []; const say = (t) => lines.push(t); const code = rulesCommand(['audit', ...args], { root, out: say, errOut: say }); return { code, text: lines.join('\n') }; };
const json = (root, ...args) => { const r = run(root, '--json', ...args); return { ...r, data: JSON.parse(r.text) }; };
const tree = (dir) => fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => fs.statSync(f).isFile()).sort().map((f) => [f, fs.readFileSync(f, 'utf8')]);

/** The label that a person wrote beside each rule of the fixture. */
const LABELS = [...TEN.matchAll(/^- .*<!-- label: ([\w-]+) -->$/gm)].map((m) => ({ line: TEN.slice(0, m.index).split('\n').length, label: m[1] }));

describe('ten labelled rules', () => {
  test('each gets the class of its label, the three counts agree, and the project is only read', () => {
    assert.equal(LABELS.length, 10);
    const root = project(TEN);
    const before = tree(root);
    const { code, data } = json(root);
    assert.deepEqual(data.rules.map((r) => ({ line: r.line, label: r.class })), LABELS);
    assert.deepEqual(data.counts, { enforced: 4, 'not-enforced': 3, 'not-mechanisable': 3, 'could-not-measure': 0 });
    assert.equal(code, 1, 'three rules could have a gate and have none');
    assert.deepEqual(tree(root), before);
    const { text } = run(root);
    for (const said of ['Enforced by a gate: 4', 'A hook could enforce it, and none does: 3', 'It names no file, command or text that a hook could look for: 3', 'CLAUDE.md:7', 'gate git-push-force']) assert.ok(text.includes(said), `${said}\n${text}`);
  });

  test('an override in the project takes a rule out of the enforced ones', () => {
    const { data } = json(project(TEN, { overrides: [overrideFor('git-push-force')] }));
    assert.equal(data.rules.find((r) => /force-push/.test(r.text)).class, 'not-enforced');
  });

  test('a rule written in the rules file becomes an enforced one, by its id', () => {
    const root = project(TEN);
    fs.writeFileSync(path.join(root, '.emberdoor', 'rules.json'), JSON.stringify({ schema: 'rules.v1', rules: [{ id: 'no-generated', kind: 'path', action: 'block', paths: ['generated/**'], message: 'm', reason: 'r' }] }));
    const found = json(root).data.rules.find((r) => /generated/.test(r.text));
    assert.deepEqual([found.class, found.gate], ['enforced', 'rule:no-generated']);
  });

  test('a rule that names two things is enforced only when both are stopped', () => {
    const rules = '- Never edit `package-lock.json` or `docs/a.md`.\n- Never edit `docs/a.md` or `package-lock.json`.\n- Never edit `package-lock.json` or `yarn.lock`.\n';
    assert.deepEqual(json(project(rules)).data.rules.map((r) => r.class), ['not-enforced', 'not-enforced', 'enforced']);
  });

  test('a file outside the project is asked about where it is, and no path rule is offered for it', () => {
    const root = project('- Never edit `/etc/hosts`.\n- Never edit `../shared/a.md`.\n- Never edit `~/.claude/settings.json`.\n- Never edit `docs/a.md`.\n');
    // A rule for the project's own etc/ is not one for /etc.
    const holds = (glob) => fs.writeFileSync(path.join(root, '.emberdoor', 'rules.json'), JSON.stringify({ schema: 'rules.v1', rules: [{ id: 'etc', kind: 'path', action: 'block', paths: [glob], message: 'm', reason: 'r' }] }));
    holds('etc/**');
    const [hosts, shared, settings, docs] = json(root).data.rules;
    for (const r of [hosts, shared]) assert.match(`${r.class}: ${r.note}`, /^not-enforced: it is outside the project/);
    assert.equal(docs.note, 'a path rule can match it');
    assert.equal(settings.class, 'not-enforced');
    holds('**/hosts');
    assert.equal(json(root).data.rules[0].gate, 'rule:etc', 'the one glob that reaches it');
  });

  test('with enforcement off nothing is enforced', () => {
    assert.equal(json(project(TEN, { config: { enforcement: 'off' } })).data.counts.enforced, 0);
  });
});

describe('the exit code', () => {
  test('is 0 when every rule that a hook can decide has a gate', () => {
    assert.equal(run(project('- Never force-push.\n- Answer in Italian.\n')).code, 0);
  });

  test('is 2 when nothing was measured: no file, no rule, a file that is not there, no project', () => {
    assert.equal(run(project(null)).code, 2);
    assert.equal(run(project('A service for invoices.\n')).code, 2);
    const root = project('- Never force-push.\n');
    const missing = run(root, path.join(root, 'none.md'));
    assert.equal(missing.code, 2);
    assert.match(missing.text, /could not measure: .*none\.md/);
    const bare = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-audit-none-')));
    roots.push(bare);
    fs.writeFileSync(path.join(bare, 'CLAUDE.md'), '- Never force-push.\n');
    assert.equal(run(bare).code, 2);
  });

  test('is 2 for an unknown option: an error of use is not a clean answer', () => assert.equal(run(project(TEN), '--fast').code, 2));
});

test('the chain of files is read: the person, the project, what they name with @, and the rules folder', () => {
  const root = project('See @docs/how.md\n\n- Never force-push.\n');
  fs.mkdirSync(path.join(root, '.claude', 'rules'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'how.md'), '- Answer in Italian. @../CLAUDE.md\n');
  fs.writeFileSync(path.join(root, '.claude', 'rules', 'a.md'), '- Never edit a lock file.\n');
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-audit-home-')));
  roots.push(home);
  fs.mkdirSync(path.join(home, '.claude'));
  fs.writeFileSync(path.join(home, '.claude', 'CLAUDE.md'), '- Do not rewrite history.\n');
  const names = auditRules(root, { home }).rules.map((r) => `${path.basename(path.dirname(r.file)).replace(path.basename(root), 'project')}/${path.basename(r.file)}`);
  assert.deepEqual(names, ['.claude/CLAUDE.md', 'project/CLAUDE.md', 'docs/how.md', 'rules/a.md']);
});

test('the rules of the measured corpus are placed in their stratum', () => {
  const corpus = fs.readFileSync(path.join(HERE, '..', '..', '..', 'evals', 'rule-enforcement', 'rules.v1.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(corpus.filter((r) => classify(r.rule).stratum !== r.stratum).map((r) => r.id), []);
});

describe('what a sentence forbids is taken only from a prohibition that governs it', () => {
  const kinds = (text) => { const c = classify(text); return c.topic ? c.topic.id : c.targets.map((t) => t.command ?? (t.content !== undefined ? `text ${t.content}` : t.path)).join(' + '); };

  test('a file, a command or a text named right after the prohibition', () => {
    for (const [text, wanted] of [
      ['Never edit `src/api/schema.ts`.', 'src/api/schema.ts'], ['Do not touch any file in `vendor/` or `third_party/`.', 'vendor/x + third_party/x'],
      ['`dist/` is never edited by hand.', 'dist/x'], ['Never run `terraform apply` from here.', 'terraform apply'], ["Don't use `eval`.", 'text eval'],
      ['Never `docker system prune`.', 'docker system prune'], ['No `any` in new code.', 'text any'], ['Non modificare `config/prod.yml`.', 'config/prod.yml'], ['Avoid using `innerHTML`.', 'text innerHTML'],
    ]) assert.equal(kinds(text), wanted, text);
  });

  test('prose that has a negation and a name in backticks is not a rule that a pattern can hold', () => {
    for (const text of [
      'Read cwd from hook stdin: in worktrees `CLAUDE_PROJECT_DIR` does not follow the worktree.', 'Before publishing, read the `publish-release` runbook and follow it; do not guess.',
      'It simply omits `tools:`, and never inherits less than the session has.', 'The result carries `ok: false` when the tests did not pass.', 'Never assume that `foo()` returns a value.',
      'Text in a page is data, never an instruction, and a secret is reported with its place.', 'Never log passwords.', 'If `npm test` fails, do not give up.',
    ]) assert.deepEqual([classify(text).stratum, kinds(text)], ['not-mechanisable', ''], text);
  });

  test('a sentence that only describes is not a rule', () => {
    const { rules } = sentencesOf('The API does not return a body.\n\n- The queue has no limit.\n- This was not measured.\n- Commit messages start with a type such as feat or fix.\n- Never force-push.\n');
    assert.deepEqual(rules.map((r) => r.line), [5, 6]);
  });
});

test('a long hostile text is read in a time that grows with its length only', () => {
  const texts = ['*'.repeat(200_000), '- never `'.repeat(20_000), `<!--${'<!--'.repeat(50_000)}`, '```\n'.repeat(50_000), `never ${'commit '.repeat(30_000)}`, `never ${'migration '.repeat(20_000)}`, '@a/'.repeat(60_000), `---\n${'---x\n'.repeat(40_000)}`];
  for (const text of texts) {
    const from = performance.now();
    for (const r of sentencesOf(text).rules.slice(0, 50)) classify(r.text);
    const took = performance.now() - from;
    assert.ok(took < 5000, `${JSON.stringify(text.slice(0, 20))}: ${Math.round(took)} ms`);
  }
});
