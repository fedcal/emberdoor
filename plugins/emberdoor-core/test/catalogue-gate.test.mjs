// The catalogue gate of the validator (ROADMAP M103): shared trigger phrases, dates of verified facts,
// and what a description or a shipped file may contain. Each rule on a small tree, then all of them
// through the real validator on a copy of the repository.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { checkCatalogue, SETTINGS } from '../../../scripts/lib/catalogue-gate.mjs';
import { onlyGenericWhen, tellingPhrases } from '../../../scripts/lib/trigger-phrases.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const TODAY = '2026-12-31';
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
const temp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogue-gate-')); made.push(d); return d; };
const put = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };

const SKILL = (name) => `plugins/emberdoor-x/skills/${name}/SKILL.md`;
const AGENT = (name) => `plugins/emberdoor-x/agents/${name}.md`;
const doc = (name, description, more = '') => `---\nname: ${name}\ndescription: ${description}\n${more}---\n\nBody.\n`;
const settings = (over = {}) => JSON.stringify({ sharedTriggers: 2, lastVerified: { maxAgeDays: 180, onExpired: 'warn' }, suppressions: [], ...over });

/** Built at run time, so that no file of this repository holds one. */
const bidi = (n) => String.fromCodePoint(n);

/** A clean tree with `files` over it; a value of null leaves a file out. */
function check(files = {}, today = TODAY) {
  const root = temp();
  const base = { [SETTINGS]: settings(), [SKILL('close-books')]: doc('close-books', 'Closes the month. Use when the bank does not reconcile, or before the accountant asks for the ledger.') };
  for (const [rel, text] of Object.entries({ ...base, ...files })) if (text !== null) put(root, rel, text);
  return checkCatalogue({ root, today });
}

describe('trigger phrases', () => {
  const REFUND = 'Use when a customer asks for a refund, when "where is my order" comes in, or before closing a ticket.';

  test('two skills that share the configured number are named with the phrases; one phrase less is not', () => {
    const other = 'Answers complaints. Use when a customer asks for a refund, or when someone writes "Where is my order?".';
    const r = check({ [SKILL('a-refund')]: doc('a-refund', REFUND), [SKILL('b-refund')]: doc('b-refund', other) });
    assert.equal(r.status, 'drift');
    assert.equal(r.errors.length, 1);
    for (const part of [SKILL('a-refund'), SKILL('b-refund'), '"where is my order"', 'refund"']) assert.ok(r.errors[0].includes(part), r.errors[0]);
    assert.deepEqual(check({ [SETTINGS]: settings({ sharedTriggers: 3 }), [SKILL('a-refund')]: doc('a-refund', REFUND), [SKILL('b-refund')]: doc('b-refund', other) }).errors, []);
  });

  test('a skill and its agent may share theirs, and a sentence about when NOT to use names others freely', () => {
    assert.deepEqual(check({ [SKILL('a-refund')]: doc('a-refund', REFUND), [AGENT('refund-agent')]: doc('refund-agent', REFUND) }).errors, []);
    const not = `Writes the policy. Use when the refund policy changes. Not for a customer who asks for a refund, "where is my order", or closing a ticket.`;
    assert.deepEqual(check({ [SKILL('a-refund')]: doc('a-refund', REFUND), [SKILL('b-policy')]: doc('b-policy', not) }).errors, []);
  });

  test('a description whose only "when" fits every request is refused; one real situation is enough', () => {
    for (const text of ['Helps with invoices. Use when needed.', 'Helps. Use when the user asks for help with a task.', 'Checks things. Use whenever appropriate, or when you need it.', 'Use this when relevant to the request.']) {
      assert.ok(onlyGenericWhen(text), text);
      assert.match(check({ [SKILL('vague')]: doc('vague', text) }).errors.join(), /vague\/SKILL\.md: its description says when to use it only in words that fit every request/);
    }
    for (const text of ['Use when needed, or when an invoice is overdue.', 'Use when CI is red.', 'Use for tax returns.', 'Draws a chart.']) assert.ok(!onlyGenericWhen(text), text);
    assert.ok(!tellingPhrases('Use when needed, or before a release.').includes('needed'));
  });
});

describe('the date of a verified fact', () => {
  const OLD = { [SKILL('tax')]: doc('tax', 'Use when a tax rate is asked for.', 'lastVerified: 2026-01-10\n') };
  const setting = (onExpired, suppressions = []) => ({ [SETTINGS]: settings({ lastVerified: { maxAgeDays: 180, onExpired }, suppressions }) });

  test('past the configured age it warns or fails, per the setting', () => {
    const warns = check({ ...OLD, ...setting('warn') });
    assert.deepEqual([warns.status, warns.errors.length, warns.warnings.length], ['clean', 0, 1]);
    assert.match(warns.warnings[0], /tax\/SKILL\.md: last verified 355 days ago, over the 180 allowed/);
    assert.equal(check({ ...OLD, ...setting('fail') }).status, 'drift');
    assert.deepEqual(check({ ...OLD, ...setting('fail') }, '2026-07-09').errors, [], 'the last day of the 180 is still good');
    assert.equal(check({ ...OLD, ...setting('fail') }, '2026-07-10').errors.length, 1);
  });

  test('runbooks and data files are read too; null says never verified; a wrong or future day is refused', () => {
    const at = (value) => check({ ...setting('fail'), '.emberdoor/runbooks/deploy.md': `---\nlastVerified: ${value}\n---\n`, 'plugins/emberdoor-x/data/rates.json': JSON.stringify({ lastVerified: value === 'null' ? null : value }) });
    assert.equal(at('2026-01-10').errors.length, 2);
    assert.deepEqual([at('null').errors, at('null').datesChecked], [[], 2]);
    assert.match(at('10/01/2026').errors[0], /not a day/);
    assert.match(at('2026-02-30').errors[0], /not a day/);
    assert.match(at('2027-01-01').errors[0], /in the future/);
  });

  test('a suppression holds until its day, and past it is ignored and reported', () => {
    const until = (expires) => check({ ...OLD, ...setting('fail', [{ check: 'lastVerified', files: [SKILL('tax')], reason: 'The rate is read again in January.', expires }]) });
    assert.deepEqual([until(TODAY).errors, until(TODAY).warnings], [[], []]);
    const past = until('2026-12-30');
    assert.match(past.errors[0], /last verified 355 days ago/);
    assert.match(past.warnings[0], /ended on 2026-12-30 and is ignored/);
  });

  test('a suppressed pair is that pair only', () => {
    const text = 'Use when a customer asks for a refund, or when an order is lost.';
    const files = { [SKILL('a')]: doc('a', text), [SKILL('b')]: doc('b', text) };
    const sup = (names) => ({ [SETTINGS]: settings({ suppressions: [{ check: 'triggers', files: names, reason: 'One replaces the other.', expires: '2027-01-31' }] }) });
    assert.deepEqual(check({ ...files, ...sup([SKILL('b'), SKILL('a')]) }).errors, []);
    assert.equal(check({ ...files, ...sup([SKILL('a')]) }).errors.length, 1);
    assert.equal(check({ ...files, [SKILL('c')]: doc('c', text), ...sup([SKILL('b'), SKILL('a')]) }).errors.length, 2);
  });
});

describe('what a shipped file and a description may contain', () => {
  const home = (...parts) => parts.join('/');

  test('a bidirectional control character is refused by its number and never printed', () => {
    for (const n of [0x202e, 0x2066, 0x200f, 0x061c]) {
      const r = check({ 'plugins/emberdoor-x/lib/a.mjs': `const a = 1;\n// ok${bidi(n)} here\n` });
      assert.equal(r.errors.length, 1);
      assert.match(r.errors[0], /a\.mjs:2: .*U\+(202E|2066|200F|061C)/);
      assert.ok(!r.errors[0].includes(bidi(n)));
    }
    assert.deepEqual(check({ 'plugins/emberdoor-x/lib/a.md': 'Perché no — “sì” שלום\n' }).errors, []);
  });

  test('a path in a person\'s home folder is refused, and the message does not repeat the name', () => {
    for (const p of [home('', 'Users', 'mrossi', 'work/a'), home('', 'home', 'mrossi', 'a'), ['C:', 'Users', 'mrossi', 'a'].join('\\'), `file://${home('', 'Users', 'mrossi', 'a')}`]) {
      const r = check({ 'plugins/emberdoor-x/skills/close-books/references/a.md': `Run \`${p}\`.\n` });
      assert.equal(r.errors.length, 1, p);
      assert.match(r.errors[0], /references\/a\.md:1: contains a path in a person's home folder/);
      assert.ok(!r.errors[0].includes('mrossi'));
    }
    for (const p of [home('', 'home', 'user', 'a'), home('', 'home', 'gradle', '.gradle'), home('https://www.example.org', 'home', 'docweb', 'x'), '/Users/<name>/a', '~/a']) assert.deepEqual(check({ 'plugins/emberdoor-x/a.md': `${p}\n` }).errors, [], p);
  });

  test('a description as a block scalar is refused', () => {
    for (const mark of ['>', '|', '>-', '|+', '>2']) assert.match(check({ [SKILL('b')]: `---\nname: b\ndescription: ${mark}\n  Use when CI is red.\n---\n` }).errors.join(), /block scalar/, mark);
  });

  test('an agent said to be read-only may not write; one that cannot is accepted', () => {
    const agent = (more, text = 'Read-only review of a contract. Use when a contract is signed.') => check({ [AGENT('reader')]: doc('reader', text, more) }).errors;
    assert.match(agent('tools: Read, Grep, Write\n')[0], /reader\.md: the description says read-only, but the agent may use Write;/);
    assert.match(agent('')[0], /may use Write, Edit, NotebookEdit/, 'no list inherits every tool');
    assert.equal(agent('', 'Reviews a contract and never edits files. Use when it is signed.').length, 1);
    assert.deepEqual(agent('tools: Read, Grep\n'), []);
    assert.deepEqual(agent('disallowedTools: Write, Edit, NotebookEdit\n'), []);
    assert.deepEqual(agent('tools:\n  - Read\n  - Grep\n'), [], 'a YAML list of tools is read');
    assert.match(agent('tools:\n  - Read\n  - MultiEdit\n')[0], /may use MultiEdit/);
    assert.match(agent('', 'Reviews a change and does not modify files. Use when a diff is ready.')[0], /may use Write/);
    assert.deepEqual(agent('', 'Moves reports to a read-only replica. Use when the database is slow.'), []);
  });
});

test('settings that cannot be read are "could not measure", never clean', () => {
  for (const bad of [null, '{', '[]', settings({ sharedTriggers: 0 }), settings({ lastVerified: { maxAgeDays: 'x', onExpired: 'warn' } }), settings({ lastVerified: { maxAgeDays: 1, onExpired: 'ignore' } }),
    settings({ suppressions: [{ check: 'triggers', files: ['a'], expires: '2027-01-01' }] })]) assert.equal(check({ [SETTINGS]: bad }).status, 'unmeasured', String(bad));
  assert.equal(check({ [SKILL('close-books')]: null }).status, 'unmeasured', 'nothing to look at');
});

test('the real validator exits 1 and adds exactly these errors when the assets are broken', () => {
  const root = temp();
  const skip = new Set(['.git', 'node_modules', 'dist', '.astro', 'worktrees']);
  fs.cpSync(REPO, root, { recursive: true, filter: (src) => src === REPO || !skip.has(path.basename(src)) });
  const run = () => {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'validate-assets.mjs')], { cwd: root, encoding: 'utf8' });
    return { code: r.status, errors: r.stdout.split('\n').filter((l) => l.includes('✗')), out: r.stdout + r.stderr };
  };
  const before = run();
  assert.match(before.out, /catalogue quality: clean \(\d{3,} skills and agents, \d+ dates\)/);
  const edit = (rel, change) => { const f = path.join(root, rel); fs.writeFileSync(f, change(fs.readFileSync(f, 'utf8'))); };
  const describeAs = (text) => (s) => s.replace(/^description:.*$/m, `description: ${text}`);
  const [one, two, three] = ['close-period', 'keep-journal', null].map((n) => (n ? `plugins/emberdoor-accounting/skills/${n}/SKILL.md` : 'plugins/emberdoor-ai/skills/harden-prompt/SKILL.md'));
  edit(one, describeAs('Use when a customer asks for a refund, or when an order is lost.'));
  edit(two, describeAs('Use when a customer asks for a refund, or when an order is lost.'));
  edit(three, describeAs('Improves a prompt. Use when the user needs help.'));
  put(root, 'plugins/emberdoor-ai/data/note.json', JSON.stringify({ note: `x${bidi(0x202e)}y` }));
  const now = run();
  assert.equal(now.code, 1);
  const added = now.errors.filter((e) => !before.errors.includes(e));
  assert.equal(added.length, 3, added.join('\n'));
  assert.ok(added.some((e) => e.includes(one) && e.includes(two) && e.includes('"an order is lost"')));
  assert.ok(added.some((e) => e.includes(three) && /every request/.test(e)));
  assert.ok(added.some((e) => /note\.json:1: .*U\+202E/.test(e)));
});
