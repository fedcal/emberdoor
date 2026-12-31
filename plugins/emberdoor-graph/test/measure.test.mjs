/** The measurement scripts of this checkout (evals/graph), and the rule that no claim precedes a run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { graph, jsSmall, project, write } from './helpers.mjs';
import { unbackedClaims, repositoryTexts } from '../scripts/claims.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const checkout = { skip: fs.existsSync(path.join(ROOT, 'evals', 'graph')) ? false : 'not a source checkout' };

test('REQ-GRAPH-011: the dry run prints a plan and an estimate and starts no session', checkout, () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'evals/graph/run.mjs'), '--dry-run'], { encoding: 'utf8', env: { ...process.env, PATH: '' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /30 questions x 2 arms = 60 sessions/);
  assert.match(r.stdout, /estimated tokens/);
  assert.match(r.stdout, /no session started/);
});

test('REQ-GRAPH-011: the question set is the frozen one', checkout, async () => {
  const { loadQuestions, QUESTIONS } = await import('../../../evals/graph/lib.mjs');
  assert.equal(loadQuestions().length, 30);
  assert.throws(() => loadQuestions(QUESTIONS, '0'.repeat(64)), /not the frozen set/);
});

test('REQ-GRAPH-011: a report labels its figures, and too many items without usage is could-not-measure', checkout, async () => {
  const { report } = await import('../../../evals/graph/report.mjs');
  const arm = (n, lookups = 0) => ({ usage: { input_tokens: n, output_tokens: 1 }, found: 1, lookups });
  const ok = report({ items: Array.from({ length: 10 }, (_, i) => ({ expected: 1, A0: arm(100), A1: arm(90, i < 8 ? 2 : 0) })) });
  assert.equal(ok.code, 0);
  assert.equal(ok.A0.tokens.label, 'measured');
  assert.deepEqual(ok.A0minusA1.ci95, [10, 10]);
  const bad = report({ items: [{ expected: 1, A0: arm(1), A1: arm(1) }, { expected: 1, A0: { usage: null }, A1: arm(1) }] });
  assert.equal(bad.code, 2);
  assert.equal(bad.verdict, 'could-not-measure');
  assert.deepEqual(ok.A1.graphLookups, { total: 16, medianPerBriefing: 2, briefingsWithNone: 2 });
  assert.equal(ok.A0.graphLookups.total, 0);
  const { outcome } = await import('../../../evals/graph/run.mjs');
  const stream = [
    { type: 'result', result: '- `b.mjs`\n', usage: { input_tokens: 1 } },
  ].map((e) => JSON.stringify(e)).join('\n');
  assert.deepEqual(outcome(stream, { expected: ['b.mjs', 'c.mjs'] }), { usage: { input_tokens: 1 }, costUsd: null, found: 1 });
});

test('REQ-GRAPH-010: lookups are counted from the events the plugin records, whichever way it was asked', checkout, async () => {
  const { lookups } = await import('../../../evals/graph/lib.mjs');
  const root = jsSmall();
  graph(root, 'build');
  assert.equal(lookups(root), 0);
  for (const file of ['a.mjs', 'b.mjs']) graph(root, 'importers', file);
  assert.equal(lookups(root), 2);
});

test('REQ-GRAPH-010, -011: the arms differ by the plugin alone, and the prompt does not name the graph', checkout, async () => {
  const { flags, prompt } = await import('../../../evals/graph/run.mjs');
  const [a0, a1] = ['A0', 'A1'].map((arm) => flags(arm, { model: 'm', budget: 1 }));
  const extra = ['--plugin-dir', path.join(ROOT, 'plugins', 'emberdoor-graph')];
  assert.deepEqual(a1, [...a0.slice(0, 2), ...extra, ...a0.slice(2)]);
  assert.doesNotMatch(prompt({ question: 'Which files import a.mjs?' }), /graph/i);
});

test('REQ-GRAPH-010: the broker says which path it took, and its commands exist', checkout, () => {
  const text = fs.readFileSync(path.join(ROOT, 'plugins', 'emberdoor-core', 'agents', 'context-broker.md'), 'utf8');
  assert.match(text, /^PATH: <graph \| search/m);
  const commands = [...text.matchAll(/emberdoor\.mjs" graph (.+)$/gm)].map((m) => m[1].replace('<file>', 'a.mjs').replace('<name>', 'a.mjs').split(' '));
  assert.equal(commands.length, 2);
  const root = jsSmall();
  graph(root, 'build');
  for (const args of commands) assert.equal(graph(root, ...args).code, 0, args.join(' '));
});

test('REQ-GRAPH-011: a token claim with no run behind it is named by file and line', () => {
  const root = project({ 'README.md': '# x\nThe graph spends fewer tokens.\n' });
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:2']);
  write(root, 'README.md', 'With the graph, fewer tokens: [run](evals/runs/graph-2027-01-01-1.json).\n');
  write(root, 'evals/runs/graph-2027-01-01-1.json', JSON.stringify({ items: [{ A0: { usage: null }, A1: { usage: {} } }] }));
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:1']);
  write(root, 'evals/runs/graph-2027-01-01-1.json', JSON.stringify({ items: [{ A0: { usage: {} }, A1: { usage: {} } }] }));
  assert.deepEqual(unbackedClaims(root, ['README.md']), []);
  write(root, 'README.md', 'With the graph, fewer tokens: [run](evals/runs/graph-missing.json).\n');
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:1']);
});

test('REQ-GRAPH-011: a claim wrapped over two lines is one sentence; two sentences are not one claim', () => {
  const root = project({ 'README.md': 'Intro. With the project graph a session\nspends far fewer tokens.\n\nThe graph is new. Fewer tokens is another goal.\n- the graph\n- fewer tokens\n' });
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:1']);
});

test('REQ-GRAPH-011: no README, site or plugin page of this repository claims a saving', checkout, () => {
  assert.deepEqual(unbackedClaims(ROOT, repositoryTexts(ROOT)), []);
});

test('REQ-GRAPH-011: every README, site page and plugin page is read, and a page about the graph need not name it', () => {
  const claim = 'The project graph spends fewer tokens.\n';
  const own = 'It spends fewer tokens than Grep.\n';
  const root = project({
    'README.md': claim, 'evals/README.md': claim, 'plugins/emberdoor-pmo/README.md': claim, 'plugins/emberdoor-core/agents/a.md': claim,
    'plugins/emberdoor-core/README.md': own, 'site/src/content/docs/en/start/x.mdx': claim, 'site/src/content/docs/en/plugins/graph.md': own,
    'plugins/emberdoor-graph/README.md': own, 'plugins/emberdoor-graph/test/t.md': claim, 'node_modules/x/README.md': claim, 'site/src/content/docs/en/project/roadmap.md': claim,
  });
  assert.deepEqual(unbackedClaims(root, repositoryTexts(root)).sort(), [
    'README.md:1', 'evals/README.md:1', 'plugins/emberdoor-core/agents/a.md:1', 'plugins/emberdoor-graph/README.md:1', 'plugins/emberdoor-pmo/README.md:1',
    'site/src/content/docs/en/plugins/graph.md:1', 'site/src/content/docs/en/start/x.mdx:1',
  ]);
});

// The check is a list of words. It finds the wordings below and those like them, and another one can still pass it.
test('REQ-GRAPH-011: a saving is a claim in other words too (a list of words, not a proof), in both languages and wherever the site takes its text', () => {
  const claims = [
    'The graph decreases tokens by a lot.', 'The graph shrinks your token use.', 'The graph minimises tokens.', 'The graph spares you tokens.', 'The graph is token-efficient.', 'The graph is lighter on tokens.',
    'The graph spends a tenth of the tokens.', 'The graph keeps token use low.', 'Il grafo usa un decimo dei token.', 'Con il grafo i token calano.', 'Il grafo fa spendere pochi token.',
    'No token saving has been measured below 50%, says the graph.', 'With the graph no token saving has been measured, only guessed.',
    'The graph lowers token use.', 'The graph trims tokens.', 'The graph saves tokens.', 'Tokens drop with the graph.',
    'Il grafo abbassa i token.', 'Il grafo taglia i token.', 'Con il grafo i token costano la metà.', 'Il grafo diminuisce i token.', 'Con il grafo spendi meno token.', 'Il grafo risparmia token.', 'Il grafo dimezza i token.', 'Il grafo riduce i token.', 'Il grafo alleggerisce il consumo di token.',
  ];
  const fair = ['The graph counts tokens as characters divided by four.', '`--budget` caps an answer of the graph at so many tokens.', 'Il grafo stima i token.', 'No token saving has been measured.', 'Nessun risparmio di token è stato misurato.', 'Nothing is claimed about the tokens a session spends with the graph.'];
  const root = project({ 'README.md': `${[...claims, ...fair].join('\n\n')}\n` });
  assert.deepEqual(unbackedClaims(root, ['README.md']), claims.map((_, i) => `README.md:${i * 2 + 1}`));
  const text = '{ "a": "The project graph reduces tokens by 70%." }\n';
  const places = ['site/astro.config.mjs', 'site/src/data/departments.json', 'site/src/components/Home.astro', 'site/src/i18n/en.ts', 'scripts/data/plugin-readmes.json', 'plugins/emberdoor-pmo/.claude-plugin/plugin.json', 'plugins/emberdoor-core/data/departments.json', 'plugins/emberdoor-core/profiles/full.json', '.claude-plugin/marketplace.json'];
  const tree = project(Object.fromEntries(places.map((p) => [p, text])));
  assert.deepEqual(unbackedClaims(tree, repositoryTexts(tree)).sort(), places.map((p) => `${p}:1`).sort());
});
