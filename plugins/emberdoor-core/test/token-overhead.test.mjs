// `emberdoor tokens --budget` (ROADMAP M88) and the recall change it led to.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { config, readConfig, writeFact } from '../lib/emberdoor.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { eagerSurface, frontmatterText } from '../lib/eager-surface.mjs';
import { measureOverhead, overheadExit, sessionStartTokens } from '../lib/token-overhead.mjs';
import { recallText } from '../lib/prompt-recall.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(CORE, '..', '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const PROMPTS = path.join(CORE, 'data', 'irrelevant-prompts.json');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'token-overhead-')));

/** A project with Emberdoor state; `cfg` null leaves it uninitialised. */
function project(cfg = {}) {
  const root = tmp();
  fs.mkdirSync(path.join(root, '.git'));
  if (cfg) {
    fs.mkdirSync(path.join(root, '.emberdoor', 'memory', 'facts'), { recursive: true });
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  }
  return root;
}

/** A plugins directory: { name: { agents: { id: frontmatter }, skills: { id: frontmatter } } }; `version` gives the cache layout. */
function pluginsDir(plugins, version = '') {
  const dir = tmp();
  for (const [name, parts] of Object.entries(plugins)) {
    const root = path.join(dir, name, version);
    fs.mkdirSync(path.join(root, '.claude-plugin'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude-plugin', 'plugin.json'), JSON.stringify({ name }));
    const put = (file, front) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `---\n${front}\n---\n\nBody that is never counted.\n`); };
    for (const [id, front] of Object.entries(parts.agents ?? {})) put(path.join(root, 'agents', `${id}.md`), front);
    for (const [id, front] of Object.entries(parts.skills ?? {})) put(path.join(root, 'skills', id, 'SKILL.md'), front);
  }
  return dir;
}

function run(root, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
  return spawnSync(process.execPath, [CLI, 'tokens', ...args], { cwd: root, encoding: 'utf8', env: { ...env, HOME: root, USERPROFILE: root, EMBERDOOR_PROJECT_DIR: root } });
}

describe('the eager surface', () => {
  const words = 'one two three four five six seven eight nine ten eleven twelve';

  test('a folded, literal or continued description is counted in full (REQ-BENCH-P-006)', () => {
    for (const front of [`description: >\n  one two three four five six\n  seven eight nine ten eleven twelve`,
      `description: >-\n  ${words}`, `description: one two three four five six\n  seven eight nine ten eleven twelve`, `description: "${words}"`]) {
      assert.equal(frontmatterText(`---\nname: x\n${front}\nmodel: opus\n---\nbody`, 'description'), words, front);
    }
    assert.equal(frontmatterText('---\ndescription: |\n  a\n  b\n---\n', 'description'), 'a\nb');
    assert.equal(frontmatterText('no frontmatter', 'description'), '');
  });

  test('counts plugin name, component name, description and when_to_use, rounded up per component', () => {
    const dir = pluginsDir({ p: { agents: { a: 'description: abcd' }, skills: { s: 'description: abcd\nwhen_to_use: efgh' } } });
    const s = eagerSurface({ pluginsDir: dir });
    assert.deepEqual(s, { total: Math.ceil('p:a: abcd'.length / 4) + Math.ceil('p:s: abcd efgh'.length / 4), agents: 1, skills: 1, plugins: 1,
      byPlugin: [{ plugin: 'p', agents: 1, skills: 1, tokens: s.total }] });
  });

  test('a skill that only the person starts costs nothing until then, and is still counted as a skill', () => {
    const cost = (more) => eagerSurface({ pluginsDir: pluginsDir({ p: { agents: { a: 'description: abcd' }, skills: { s: `description: abcd${more}` } } }) });
    const agentOnly = Math.ceil('p:a: abcd'.length / 4);
    for (const more of ['\ndisable-model-invocation: true', '\ndisable-model-invocation: true   # only /s']) {
      assert.deepEqual([cost(more).total, cost(more).skills], [agentOnly, 1], more);
    }
    for (const more of ['', '\ndisable-model-invocation: false', '\nuser-invocable: false']) assert.ok(cost(more).total > agentOnly, more);
  });

  test('a marketplace install (one directory per version) is counted like a checkout, not as zero', () => {
    const parts = { p: { agents: { a: 'description: abcd' } }, q: { agents: { b: 'description: abcd' } } };
    const checkout = eagerSurface({ pluginsDir: pluginsDir(parts) });
    assert.deepEqual(eagerSurface({ pluginsDir: pluginsDir(parts, '0.3.4-abc') }), checkout);
    assert.ok(checkout.total > 0);
    assert.equal(eagerSurface({ pluginsDir: pluginsDir(parts), enabled: new Set(['p']) }).plugins, 1);
  });
});

describe('emberdoor tokens --budget', () => {
  const small = { p: { agents: { a: 'description: abcd' } } };
  const measure = (cfg, opts) => measureOverhead(project(cfg), { pluginsDir: pluginsDir(small), ...opts });

  test('within both ceilings exits 0; one token over either ceiling exits 1', () => {
    const base = measure({});
    assert.equal(overheadExit(base), 0);
    assert.equal(base.eager.tokens, base.eager.listing + base.eager.sessionStart);
    assert.equal(overheadExit(measure({ overheadBudget: { eagerTokens: base.eager.tokens } })), 0, 'at the ceiling is within');
    assert.equal(overheadExit(measure({ overheadBudget: { eagerTokens: base.eager.tokens - 1 } })), 1);
  });

  test('a figure that could not be measured exits 2, never 0', () => {
    const none = measure(null);
    assert.equal(none.recall.status, 'could-not-measure');
    assert.equal(overheadExit(none), 2);
    assert.equal(overheadExit(measure({}, { pluginsDir: tmp() })), 2, 'no plugin found');
    assert.equal(overheadExit(measure({}, { enabledOnly: true, home: tmp() })), 2, 'no plugin enabled in any settings file');
    assert.equal(overheadExit({ eager: { status: 'over' }, recall: { status: 'could-not-measure' } }), 1, 'over is the stronger answer');
    assert.throws(() => sessionStartTokens(path.join(os.tmpdir(), 'no-such-hook.mjs')), /did not run/);
  });

  test('recall over its ceiling exits 1', () => {
    const root = project({ overheadBudget: { recallTokens: 1 } });
    writeFact(root, { type: 'convention', scope: 'project', confidence: 'high', source: 't', expires: null, title: 'Sorting algorithm for parcels', body: 'x'.repeat(200), tags: ['sorting'] });
    const m = measureOverhead(root, { pluginsDir: pluginsDir(small) });
    assert.equal(m.recall.status, 'over');
    assert.equal(m.recall.facts, 1);
    assert.equal(overheadExit(m), 1);
  });

  test('the ceilings default to 5,000 and 150, and a wrong value is refused and reported', () => {
    assert.deepEqual(config(project({})).overheadBudget, { eagerTokens: 5000, recallTokens: 150 });
    for (const bad of [{ eagerTokens: 0 }, { eagerTokens: '9' }, { eager: 5 }, 5]) {
      const r = readConfig(project({ overheadBudget: bad }));
      assert.deepEqual(r.config.overheadBudget, { eagerTokens: 5000, recallTokens: 150 }, JSON.stringify(bad));
      assert.equal(r.issues.length, 1);
    }
  });

  test('a project set up under the earlier name is told its own state folder', () => {
    const root = project({ overheadBudget: { eagerTokens: 1_000_000 } });
    fs.renameSync(path.join(root, '.emberdoor'), path.join(root, STATE_DIRS[0]));
    assert.match(run(root, ['--budget']).stdout, new RegExp(`in \\${STATE_DIRS[0]}/config\\.json`));
  });

  test('the command counts every plugin whatever this machine enables, prints JSON, and refuses other arguments', () => {
    const root = project({ overheadBudget: { eagerTokens: 1_000_000 } });
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-core@emberdoor': true } }));
    const all = run(root, ['--budget', '--json']);
    assert.equal(all.status, 0, all.stderr);
    const m = JSON.parse(all.stdout);
    const inTree = fs.readdirSync(path.join(REPO, 'plugins')).filter((n) => fs.existsSync(path.join(REPO, 'plugins', n, '.claude-plugin', 'plugin.json')));
    assert.equal(m.eager.plugins, inTree.length);
    assert.equal(m.eager.basis, 'estimated');
    assert.equal(JSON.parse(run(root, ['--budget', '--enabled', '--json']).stdout).eager.plugins, 1);
    assert.equal(run(project({ overheadBudget: { eagerTokens: 1 } }), ['--budget']).status, 1);
    for (const args of [['--budget', '--all'], ['--json']]) assert.equal(run(root, args).status, 2, args.join(' '));
  });
});

describe('the published cost of each plugin', () => {
  // The figures are written by hand with their date. This notices when they are no longer those of this tree.
  const allowed = (measured) => Math.max(25, measured * 0.05);
  const surface = eagerSurface({ pluginsDir: path.join(REPO, 'plugins') });
  const near = (published, measured, what) => assert.ok(Math.abs(published - measured) <= allowed(measured),
    `${what}: ${published} is published, ${measured} is measured now. Measure both columns again and change the date`);
  const number = (text) => Number(text.replace(/[.,]/g, ''));

  for (const loc of ['en', 'it']) {
    test(`${loc}: one row for each plugin, the total and the README agree with a measurement now`, () => {
      const page = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', loc, 'concepts', 'token-economy.md'), 'utf8');
      const rows = new Map([...page.matchAll(/^\| `([\w-]+)` \| [\d.,]+ \| ([\d.,]+) \|$/gm)].map((m) => [m[1], number(m[2])]));
      assert.deepEqual([...rows.keys()].sort(), surface.byPlugin.map((p) => p.plugin).sort());
      for (const p of surface.byPlugin) near(rows.get(p.plugin), p.tokens, p.plugin);
      near(number(/^\| \*\*[^|]*\*\* \| \*\*[\d.,]+\*\* \| \*\*([\d.,]+)\*\* \|$/m.exec(page)[1]), surface.total, 'total');
      const readme = fs.readFileSync(path.join(REPO, loc === 'en' ? 'README.md' : 'README.it.md'), 'utf8');
      near(number(/(?:about|circa) ([\d.,]+) (?:tokens per session|token per sessione)/.exec(readme)[1]), surface.total + sessionStartTokens(), 'README');
    });
  }
});

describe('recall on every prompt', () => {
  const cfg = config(REPO);
  const recalled = (p) => recallText(REPO, p, cfg);

  test('the 20 irrelevant prompts are the frozen ones, and the hook reads each of them', () => {
    const text = fs.readFileSync(PROMPTS, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(crypto.createHash('sha256').update(text).digest('hex'), '97688a8cf740903b5ca089af0e21a44b44e2ce2a1732b3a18ad1a2623f1fd362');
    const { prompts } = JSON.parse(text);
    assert.equal(new Set(prompts).size, 20);
    assert.ok(prompts.every((p) => p.length >= 12), 'a shorter prompt is skipped by the hook and would measure nothing');
  });

  test('questions a recorded fact answers still find it: at least 34 of 40 on this repository', () => {
    // Measured on 2026-12-25: 20 of 20 on the set the scoring was adjusted to (20 before the change), 18 of
    // 20 on the held-out set (16 before). Three of the facts expire on 2027-06-05.
    const cases = [...readJson(path.join(REPO, 'evals/recall/relevant.v1.json')).cases, ...readJson(path.join(REPO, 'evals/recall/holdout.v1.json')).relevant];
    assert.equal(cases.length, 40);
    const missed = cases.filter((c) => !recalled(c.prompt).includes(`**${c.fact}**`)).map((c) => c.fact);
    assert.ok(missed.length <= 6, `missed ${missed.join(', ')}`);
  });

  test('a function word or the middle of a word is not a match; a word in few facts still is', () => {
    const root = project({});
    const fact = (title) => writeFact(root, { type: 'convention', scope: 'project', confidence: 'high', source: 't', expires: null, title, body: 'Body.', tags: [] });
    fact('The roadmap is written for the maintainer');
    fact('Invoices are numbered per year');
    const c = config(root);
    assert.equal(recallText(root, 'What is the map for this and the other?', c), '', '"the", "for" and the "map" of "roadmap"');
    assert.match(recallText(root, 'How is an invoice numbered?', c), /Invoices are numbered/);
    assert.equal(recallText(root, 'Come si scrive una mail per il condominio?', c), '');
  });
});
