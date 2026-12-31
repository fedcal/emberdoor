// Drift gates (ROADMAP M02): documented counts and versions against the tree, and page review dates.
// Every test builds a throwaway tree; none reads the real repository.
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { checkCounts, checkReviewDates, parseFigures } from '../../../scripts/lib/counts-gate.mjs';

const TALLY = { plugins: 13, agents: 81, skills: 84, hooks: 13, workflows: 3, schemas: 12, outputStyles: 3 };
const PER_PLUGIN = {
  'emberdoor-core': { plugins: 1, agents: 6, skills: 10, hooks: 9, workflows: 3, schemas: 12, outputStyles: 3 },
  'emberdoor-ops': { plugins: 1, agents: 6, skills: 8, hooks: 1, workflows: 0, schemas: 0, outputStyles: 0 },
};

/** A tree that is clean by construction; each test then breaks exactly one thing. */
function tree(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'counts-gate-'));
  const base = {
    'README.md': '# Emberdoor\n\nThirteen plugins. One kernel.\n',
    '.claude-plugin/marketplace.json': JSON.stringify({
      metadata: { version: '0.2.2' },
      plugins: Array.from({ length: 13 }, (_, i) => ({ name: `emberdoor-p${i}`, source: `./plugins/emberdoor-p${i}` })),
    }),
    'plugins/emberdoor-core/.claude-plugin/plugin.json': JSON.stringify({ name: 'emberdoor-core', version: '0.2.2' }),
    'plugins/emberdoor-ops/.claude-plugin/plugin.json': JSON.stringify({
      name: 'emberdoor-ops', version: '0.2.2', dependencies: [{ name: 'emberdoor-core', version: '^0.2.0' }],
    }),
    'site/src/content/docs/en/index.mdx': '---\ntitle: Emberdoor\n---\n\nOK.\n',
  };
  for (const [rel, body] of Object.entries({ ...base, ...files })) {
    if (body === null) continue;
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  return root;
}

const run = (root) => checkCounts({ root, tally: TALLY, perPlugin: PER_PLUGIN });
const messages = (r) => r.errors.join('\n');

test('REQUIRED FIXTURE: README says "twelve plugins" while the tree holds 13 -> the gate fails', () => {
  const root = tree({ 'README.md': '# Emberdoor\n\nTwelve plugins. One kernel.\n' });
  const r = run(root);
  assert.equal(r.status, 'drift');
  assert.match(messages(r), /README\.md:3: /);
  assert.match(messages(r), /12/);
  assert.match(messages(r), /13 plugins/);
});

test('a README that matches the tree is clean, and says how much it measured', () => {
  const r = run(tree());
  assert.equal(r.status, 'clean');
  assert.deepEqual(r.errors, []);
  assert.ok(r.figuresChecked >= 1);
});

test('Italian number words are read: "dodici plugin" fails, "tredici plugin" passes', () => {
  const bad = run(tree({ 'site/src/content/docs/it/index.mdx': '---\ntitle: x\n---\n\nDodici plugin.\n' }));
  assert.equal(bad.status, 'drift');
  assert.match(messages(bad), /it\/index\.mdx:5/);
  const ok = run(tree({ 'site/src/content/docs/it/index.mdx': '---\ntitle: x\n---\n\nTredici plugin.\n' }));
  assert.equal(ok.status, 'clean');
});

test('digits and compound words are read (81 / eighty-one / ottantuno)', () => {
  assert.equal(run(tree({ 'README.md': '81 agents and eighty-one agents.\n' })).status, 'clean');
  assert.equal(run(tree({ 'README.it.md': 'ottantuno agenti, 84 skill.\n' })).status, 'clean');
  const bad = run(tree({ 'README.md': 'We ship 80 agents.\n' }));
  assert.equal(bad.status, 'drift');
  assert.match(messages(bad), /README\.md:1/);
});

test('every noun is compared: skills, hooks, schemas, workflows, output styles', () => {
  const bad = run(tree({ 'README.md': 'Eighty skills, fourteen hooks, eleven schemas, four workflows, five output styles.\n' }));
  assert.equal(bad.errors.length, 5);
});

test('singular figures are idiom, not a count: "one plugin", "un hook"', () => {
  assert.equal(run(tree({ 'README.md': 'Pick one plugin. Un hook per evento. One agent at a time.\n' })).status, 'clean');
});

test('a per-plugin figure on the repo page is accepted when some plugin really has it', () => {
  // emberdoor-core registers nine hooks; the tree total is 13.
  assert.equal(run(tree({ 'README.md': 'The kernel registers nine hooks.\n' })).status, 'clean');
  assert.equal(run(tree({ 'README.md': 'The kernel registers seven hooks.\n' })).status, 'drift');
});

test('a plugin page is checked against that plugin: ops has six agents, not five', () => {
  const page = (n) => `---\ntitle: emberdoor-ops\n---\n\nThree of its ${n} agents isolate.\n`;
  assert.equal(run(tree({ 'site/src/content/docs/en/plugins/ops.md': page('six') })).status, 'clean');
  const bad = run(tree({ 'site/src/content/docs/en/plugins/ops.md': page('five') }));
  assert.equal(bad.status, 'drift');
  assert.match(messages(bad), /plugins\/ops\.md:5/);
});

test('a plugin README is checked against its own plugin', () => {
  const bad = run(tree({ 'plugins/emberdoor-ops/README.md': 'Seven agents.\n' }));
  assert.equal(bad.status, 'drift');
  assert.match(messages(bad), /plugins\/emberdoor-ops\/README\.md:1/);
});

test('exemption: a count-exempt marker on the same line skips that line only', () => {
  const r = run(tree({ 'README.md': 'Eight plugins in the profile. <!-- count-exempt -->\nTwelve plugins.\n' }));
  assert.equal(r.status, 'drift');
  assert.equal(r.errors.length, 1);
  assert.match(messages(r), /README\.md:2/);
});

test('exemption: a marker alone on its line skips the paragraph below it, up to the blank line', () => {
  const body = '<!-- count-exempt -->\nIt was twelve plugins\nand ten agents.\n\nTwelve plugins now.\n';
  const r = run(tree({ 'README.md': body }));
  assert.equal(r.errors.length, 1);
  assert.match(messages(r), /README\.md:5/);
});

test('exemption: the MDX comment form is honoured', () => {
  const r = run(tree({ 'site/src/content/docs/en/a.mdx': '---\ntitle: a\n---\n\n{/* count-exempt */}\nOnce there were twelve plugins.\n' }));
  assert.equal(r.status, 'clean');
});

test('history is exempt by location: changelog pages are not scanned, CHANGELOG.md and ROADMAP.md are never read', () => {
  const r = run(tree({
    'site/src/content/docs/en/project/changelog.md': '---\ntitle: c\n---\n\nTwelve plugins in 0.2.0.\n',
    'CHANGELOG.md': 'Twelve plugins.\n',
    'ROADMAP.md': 'Twelve plugins.\n',
  }));
  assert.equal(r.status, 'clean');
});

test('marketplace: the plugin count must equal the tree', () => {
  const mk = { metadata: { version: '0.2.2' }, plugins: [{ name: 'emberdoor-core', source: './plugins/emberdoor-core' }] };
  const r = run(tree({ '.claude-plugin/marketplace.json': JSON.stringify(mk) }));
  assert.equal(r.status, 'drift');
  assert.match(messages(r), /marketplace\.json/);
  assert.match(messages(r), /1 plugin/);
});

test('marketplace: metadata.version must equal every plugin version (lockstep)', () => {
  const r = run(tree({ 'plugins/emberdoor-ops/.claude-plugin/plugin.json': JSON.stringify({ name: 'emberdoor-ops', version: '0.2.1' }) }));
  assert.equal(r.status, 'drift');
  assert.match(messages(r), /emberdoor-ops/);
  assert.match(messages(r), /0\.2\.1/);
});

test('a plugin dependency range must admit the kernel version', () => {
  const dep = JSON.stringify({ name: 'emberdoor-ops', version: '0.2.2', dependencies: [{ name: 'emberdoor-core', version: '^0.1.0' }] });
  const r = run(tree({ 'plugins/emberdoor-ops/.claude-plugin/plugin.json': dep }));
  assert.equal(r.status, 'drift');
  assert.match(messages(r), /\^0\.1\.0/);
});

test('a prose version claim must equal the release: "Emberdoor is at **0.1.0**"', () => {
  const r = run(tree({ 'site/src/content/docs/en/project/security.md': '---\ntitle: s\n---\n\nEmberdoor is at **0.1.0**. Fixes land on the current release.\n' }));
  assert.equal(r.status, 'drift');
  assert.match(messages(r), /security\.md:5/);
  const it = run(tree({ 'site/src/content/docs/it/project/security.md': '---\ntitle: s\n---\n\nEmberdoor è alla **0.2.2**.\n' }));
  assert.equal(it.status, 'clean');
});

test('could-not-measure is not clean: a missing README.md, docs tree or marketplace', () => {
  for (const missing of ['README.md', 'site/src/content/docs/en/index.mdx', '.claude-plugin/marketplace.json']) {
    const r = run(tree({ [missing]: null }));
    assert.equal(r.status, 'unmeasured', missing);
    assert.ok(r.unmeasured.length >= 1, missing);
    assert.notEqual(r.status, 'clean');
  }
});

test('an unparseable dependency range is reported as unmeasured, not silently passed', () => {
  const dep = JSON.stringify({ name: 'emberdoor-ops', version: '0.2.2', dependencies: [{ name: 'emberdoor-core', version: '>=0.2 || latest' }] });
  const r = run(tree({ 'plugins/emberdoor-ops/.claude-plugin/plugin.json': dep }));
  assert.equal(r.status, 'unmeasured');
});

test('drift outranks unmeasured when both occur', () => {
  const r = run(tree({ 'README.md': 'Twelve plugins.\n', 'site/src/content/docs/en/index.mdx': null }));
  assert.equal(r.status, 'drift');
  assert.ok(r.unmeasured.length >= 1);
});

test('parseFigures reports 1-based lines and ignores versions and dotted numbers', () => {
  const figs = parseFigures('a\n0.2.2 plugins and 3.5 agents\nthree agents\n');
  assert.deepEqual(figs.map((f) => [f.line, f.value, f.kind]), [[3, 3, 'agents']]);
});

/* ----------------------------------------------------------- review dates */

const docs = (files) => {
  const root = tree({ 'site/src/content/docs/en/index.mdx': null });
  for (const [rel, body] of Object.entries(files)) {
    const full = path.join(root, 'site/src/content/docs', rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  return root;
};

test('review dates: a page without last_reviewed fails, with the file path', () => {
  const r = checkReviewDates({ root: docs({ 'en/a.md': '---\ntitle: A\n---\n\nbody\n' }) });
  assert.equal(r.status, 'drift');
  assert.match(r.errors[0], /en\/a\.md/);
  assert.match(r.errors[0], /last_reviewed/);
});

test('review dates: .md and .mdx, quoted and bare, both pass; the loose forms fail', () => {
  const ok = checkReviewDates({ root: docs({
    'en/a.md': '---\ntitle: A\nlast_reviewed: 2026-11-29\n---\n',
    'it/b.mdx': '---\ntitle: B\nlast_reviewed: "2026-02-28"\n---\n',
  }) });
  assert.equal(ok.status, 'clean');
  assert.equal(ok.pagesChecked, 2);
  for (const bad of ['29/11/2026', '2026-1-5', '2026-02-30', '2026-13-01', 'yesterday', '']) {
    const r = checkReviewDates({ root: docs({ 'en/a.md': `---\ntitle: A\nlast_reviewed: ${bad}\n---\n` }) });
    assert.equal(r.status, 'drift', `"${bad}" must fail`);
  }
});

test('review dates: a page with no frontmatter at all fails; changelog pages are NOT exempt', () => {
  const r = checkReviewDates({ root: docs({ 'en/a.md': 'no frontmatter\n', 'en/project/changelog.md': '---\ntitle: C\n---\n' }) });
  assert.equal(r.errors.length, 2);
});

test('review dates: a missing docs tree is unmeasured, not clean; an empty one too', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'counts-gate-'));
  assert.equal(checkReviewDates({ root }).status, 'unmeasured');
  fs.mkdirSync(path.join(root, 'site/src/content/docs'), { recursive: true });
  assert.equal(checkReviewDates({ root }).status, 'unmeasured');
});

test('hooks: prose may count distinct scripts when the tally counts wiring entries', () => {
  const perPlugin = { ...PER_PLUGIN, 'emberdoor-core': { ...PER_PLUGIN['emberdoor-core'], hooks: 10, hookScripts: 9 } };
  const ok = tree({ 'README.md': 'The kernel wires nine hooks.\n' });
  assert.equal(checkCounts({ root: ok, tally: TALLY, perPlugin }).status, 'clean');
  const bad = tree({ 'README.md': 'The kernel wires eight hooks.\n' });
  assert.equal(checkCounts({ root: bad, tally: TALLY, perPlugin }).status, 'drift');
});

test('a per-plugin table row that disagrees with that plugin fails, a matching one passes', () => {
  const page = (row) => ({ 'site/src/content/docs/en/index.mdx': `---\ntitle: x\n---\n\n${row}\n` });
  assert.equal(run(tree(page('| `emberdoor-ops` | Delivery | 6 | 8 |'))).status, 'clean');
  const bad = run(tree(page('| `emberdoor-ops` | Delivery | 6 | 7 |')));
  assert.equal(bad.status, 'drift');
  assert.match(messages(bad), /index\.mdx:5: .*emberdoor-ops has 6 agents and 8 skills/);
});

test('the figure in the comment of a counting command is checked against the total', () => {
  const root = tree({ 'README.md': 'ls plugins | wc -l                # 13\nls -d plugins/*/skills/* | wc -l  # 83\n' });
  const r = run(root);
  assert.equal(r.errors.length, 1);
  assert.match(messages(r), /README\.md:2: .*84 skills/);
});

test('a row with the figures before the description is checked in a table headed Agents and Skills only', () => {
  const page = (header) => ({ 'site/src/content/docs/en/index.mdx': `---\ntitle: x\n---\n\n${header}\n|---|---|---|---|\n| \`emberdoor-ops\` | 6 | 7 | Delivery |\n` });
  const bad = run(tree(page('| Plugin | Agents | Skills | Focus |')));
  assert.match(messages(bad), /index\.mdx:7: .*emberdoor-ops has 6 agents and 8 skills/);
  assert.equal(run(tree(page('| Plugin | Lines | Files | Paths |'))).status, 'clean');
});

test('the verticals are every plugin but the kernel, where a sentence speaks of all of them', () => {
  for (const text of ['One kernel and 13 verticals.', 'Gli altri 25 verticali.']) {
    const r = run(tree({ 'README.md': `# Emberdoor\n\n${text}\n` }));
    assert.match(messages(r), /README\.md:3: says (13|25) verticals, the tree has 12/, text);
  }
  assert.equal(run(tree({ 'README.md': 'One kernel and 12 verticals. Two verticals once failed.\n' })).status, 'clean');
});

test('the stable and incubating figures are compared with what the manifests declare', () => {
  const manifest = (name, status) => JSON.stringify({ name, version: '0.2.2', metadata: { emberdoor: { status } } });
  const files = (line) => ({
    'README.md': `# Emberdoor\n\n${line}\n`,
    'plugins/emberdoor-core/.claude-plugin/plugin.json': manifest('emberdoor-core', 'stable'),
    'plugins/emberdoor-ops/.claude-plugin/plugin.json': manifest('emberdoor-ops', 'incubating'),
  });
  assert.equal(run(tree(files('1 stable and 1 incubating'))).status, 'clean');
  assert.match(messages(run(tree(files('2 stable and 1 incubating')))), /manifests say 1 and 1/);
  assert.match(messages(run(tree(files('1 stabili e 3 in incubazione')))), /says 1 stable and 3 incubating/);
});

test('a wrong number written as a word is seen, in English and Italian', () => {
  const page = (text) => run(tree({ 'README.md': `# Emberdoor\n\n${text}\n` }));
  for (const text of ['One kernel and fifteen verticals.', 'Gli altri quindici verticali.', 'All fifteen.', 'Tutti e quindici.',
    'One per plugin, fifteen in all.', 'Uno per plugin, quindici in tutto.', 'The fifteen departments that exist.', 'I quindici dipartimenti.']) {
    assert.equal(page(text).status, 'drift', text);
    assert.match(messages(page(text)), /README\.md:3: says (fifteen|quindici)/i, text);
  }
  for (const text of ['One kernel and twelve verticals.', 'Tutti e tredici.', 'All three were read, all three.']) assert.equal(page(text).status, 'clean', text);
  assert.match(messages(page('fifteen stable and two incubating')), /says 15 stable and 2 incubating/);
});
