// The prompt hook: which facts it gives (the search's own answer, nothing lost) and in what form
// (with their text, or by title alone). The numbers below sit on both sides of each threshold.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { activeFacts, config, estimateTokens, searchFacts } from '../lib/emberdoor.mjs';
import { contentWords } from '../lib/function-words.mjs';
import { recallText } from '../lib/prompt-recall.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(REPO, file), 'utf8'));
const CEILING = 150;

function project(t, facts, cfg = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'recall-evidence-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  const dir = path.join(root, '.emberdoor', 'memory', 'facts');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  facts.forEach((f, i) => {
    const id = `fact-${String(i + 1).padStart(4, '0')}`;
    fs.writeFileSync(path.join(dir, `${id}.md`), `---\nid: ${id}\ntype: ${f.type ?? 'convention'}\nscope: project\nconfidence: medium\nsource: "test"\ntags: []\ntitle: "${f.title}"\n---\n\n${f.body}\n`);
  });
  return root;
}

/** The facts of `text` as `{ id, title, full }`, in the order given. */
function given(text) {
  const lines = text.split('\n');
  return lines.flatMap((line, i) => {
    const m = /^- \*\*(fact-\d+)\*\* \([^)]*\): (.*)$/.exec(line);
    return m ? [{ id: m[1], title: m[2], full: lines[i + 1]?.startsWith('  ') === true }] : [];
  });
}
const ask = (t, facts, prompt, cfg) => {
  const root = project(t, facts, cfg);
  return given(recallText(root, prompt, config(root)));
};

const letters = (i) => String.fromCharCode(97 + (Math.floor(i / 26) % 26), 97 + (i % 26));
const filler = (n) => Array.from({ length: n }, (_, i) => ({ title: `Topic${letters(i)} has an owner`, body: 'Somebody looks after it.' }));
/** `holders` facts sharing two invented words, among `size` facts. */
const pair = (holders, size) => [
  ...Array.from({ length: holders }, (_, i) => ({ title: `Quorvex blimtar ${letters(i)}`, body: 'Quorvex blimtar.' })),
  ...filler(size - holders),
];
/** A prompt of `words` words to search for, the first ones given. */
const promptOf = (words, ...first) => [...first, ...Array.from({ length: words - first.length }, (_, i) => `xyzzy${letters(i)}`)].join(' ');
const fulls = (answers) => answers.map((a) => a.full);

describe('which facts come with their text', () => {
  const both = (words) => promptOf(words, 'quorvex', 'blimtar');
  const cases = [
    ['two words held by 16 of 100 facts, a prompt of 8 words', 16, 100, 8, true],
    ['the same with one word more: a longer prompt asks more', 16, 100, 9, false],
    ['two words held by 10 facts, a prompt of 12 words', 10, 100, 12, true],
    ['the same two words in a prompt of 20 words', 10, 100, 20, false],
  ];
  for (const [label, holders, size, words, full] of cases) {
    test(label, (t) => {
      const answers = ask(t, pair(holders, size), both(words));
      assert.equal(answers.length, 5, 'every fact found is still given');
      assert.deepEqual(fulls(answers), Array(5).fill(full));
    });
  }

  test('a larger memory asks more of the same match', (t) => {
    // 6 holders, 16 words: evidence 2 ln((N+1)/6.5) grows with N more slowly than the share it is of.
    assert.deepEqual(fulls(ask(t, pair(6, 40), both(12))), Array(5).fill(false));
    assert.deepEqual(fulls(ask(t, pair(6, 100), both(12))), Array(5).fill(true));
  });

  test('one word: its text up to 10 facts, then less and less, and from 40 on the title alone', (t) => {
    const one = [{ title: 'Quorvex is chosen', body: 'Nothing else.' }];
    const form = (size, words) => fulls(ask(t, [...one, ...filler(size - 1)], promptOf(words, 'quorvex')));
    assert.deepEqual(form(10, 12), [true]);
    assert.deepEqual(form(25, 6), [true], 'half grown, a short enough prompt');
    assert.deepEqual(form(25, 12), [false], 'half grown, a long prompt');
    assert.deepEqual(form(40, 6), [false]);
    assert.deepEqual(form(100, 3), [false]);
    assert.deepEqual(form(100, 2), [true], 'a prompt that says nothing else');
  });

  const named = (holders, where, size = 100) => [
    ...Array.from({ length: holders }, (_, i) => (where === 'title'
      ? { title: `Ledger_writer.mjs ${letters(i)}`, body: 'Only ledger_writer.mjs.' }
      : { title: `Rule ${letters(i)}`, body: 'Goes through ledger_writer.mjs only.' })),
    ...filler(size - holders),
  ];
  const LONG = promptOf(30, 'ledger_writer.mjs');

  test('an identifier held by at most five facts brings their text, from the title or the body', (t) => {
    for (const where of ['title', 'body']) {
      assert.deepEqual(fulls(ask(t, named(1, where), LONG)), [true], where);
      assert.deepEqual(fulls(ask(t, named(5, where), LONG)), Array(5).fill(true), where);
    }
  });

  test('held by six it is not evidence: titles alone, and a text-only match is not added', (t) => {
    assert.deepEqual(fulls(ask(t, named(6, 'title', 15), LONG)), Array(5).fill(false));
    assert.deepEqual(ask(t, named(6, 'body'), LONG), []);
  });

  test('a raised promptMinScore adds no fact by identifier', (t) => {
    assert.deepEqual(ask(t, named(1, 'body'), LONG, { memoryRetrieval: { promptMinScore: 6 } }), []);
  });

  test('a fact given by its title says where the text is; one given whole does not', (t) => {
    const root = project(t, pair(16, 100));
    assert.match(recallText(root, both(9), config(root)), /Title only: `memory_search`/);
    const small = project(t, pair(3, 8));
    assert.doesNotMatch(recallText(small, both(6), config(small)), /Title only/);
  });

  test('the best match comes first, and a constraint or decision before an equal convention', (t) => {
    const facts = [
      { title: 'Quorvex alone', body: 'One word.' },
      { title: 'Quorvex blimtar as usage', body: 'Two words.' },
      { title: 'Quorvex blimtar as a rule', body: 'Two words.', type: 'constraint' },
      ...filler(40),
    ];
    const titles = ask(t, facts, 'quorvex blimtar').map((a) => a.title);
    assert.deepEqual(titles, ['Quorvex blimtar as a rule', 'Quorvex blimtar as usage', 'Quorvex alone']);
  });
});

const EVALS = ['precision.dev', 'precision.heldout'].map((n) => readJson(`evals/recall/${n}.v1.json`));
const CONTRADICTIONS = readJson('evals/recall/contradictions.v1.json').cases;

describe('on the evaluation sets', () => {
  const prompts = [
    ...EVALS.flatMap((s) => [...s.unrelated, ...s.relevant.map((c) => c.prompt)]),
    ...CONTRADICTIONS.map((c) => c.prompt),
    ...readJson('evals/recall/relevant.v1.json').cases.map((c) => c.prompt),
    ...readJson('evals/recall/holdout.v1.json').relevant.map((c) => c.prompt),
  ];

  test('every fact the search finds for a prompt is given, in the same order', () => {
    const cfg = config(REPO);
    for (const prompt of prompts) {
      const found = searchFacts(REPO, contentWords(prompt), { limit: Math.min(5, cfg.memoryRetrieval.maxFacts), minScore: cfg.memoryRetrieval.promptMinScore, strict: true }).map((f) => f.id);
      assert.deepEqual(given(recallText(REPO, prompt, cfg)).map((a) => a.id).slice(0, found.length), found, prompt);
    }
  });

  test('unrelated prompts of both sets cost at most the ceiling on average', () => {
    for (const set of EVALS) {
      const tokens = set.unrelated.map((p) => estimateTokens(recallText(REPO, p, config(REPO))));
      const mean = tokens.reduce((a, b) => a + b, 0) / tokens.length;
      assert.ok(mean <= CEILING, `${mean} over ${CEILING}, ${activeFacts(REPO).length} facts`);
    }
  });

  test('requests that contradict a rule: at least 20 of 31 still bring it', () => {
    const found = CONTRADICTIONS.filter((c) => recallText(REPO, c.prompt, config(REPO)).includes(c.fact));
    assert.ok(found.length >= 20, `${found.length} of ${CONTRADICTIONS.length}`);
  });

  test('an Italian memory: the requests that contradict it bring the rule', (t) => {
    const { facts, cases } = readJson('evals/recall/italian-memory.v1.json');
    const root = project(t, facts.map(([title, body]) => ({ title, body })));
    const missed = cases.filter(({ expect, prompt }) => !expect.every((i) => given(recallText(root, prompt, config(root))).some((a) => a.title === facts[i][0])));
    assert.ok(missed.length <= 1, missed.map((c) => c.prompt).join(' | '));
  });

  for (const [page, pattern] of [['README.md', /adds about (\d+) more on average, within the ceiling of 150/], ['README.it.md', /in media circa altri (\d+), entro il tetto di 150/],
    ['site/src/content/docs/en/concepts/token-economy.md', /\| 150 \| about (\d+) on /], ['site/src/content/docs/it/concepts/token-economy.md', /\| 150 \| circa (\d+) il /]]) {
    test(`the figure ${page} publishes is within 20 tokens of what the hook adds now`, () => {
      const published = Number(pattern.exec(fs.readFileSync(path.join(REPO, page), 'utf8'))?.[1]);
      const { prompts: fixed } = readJson('plugins/emberdoor-core/data/irrelevant-prompts.json');
      const now = fixed.reduce((n, p) => n + estimateTokens(recallText(REPO, p, config(REPO))), 0) / fixed.length;
      assert.ok(Math.abs(published - now) <= 20, `published ${published}, measured ${Math.round(now)}`);
    });
  }
});
