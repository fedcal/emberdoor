// Recall in a memory with few facts: when most facts are on one subject, the word of
// that subject is in all of them, and a question about it must still find them.
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { config, writeFact } from '../lib/emberdoor.mjs';
import { recallText } from '../lib/prompt-recall.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The hook shows at most this many facts. */
const SHOWN = 5;

const DATABASE = [
  ['Database is PostgreSQL 17', 'The team chose the database for its row-level security.'],
  ['Database backups run at 02:00', 'The nightly job copies the database to a second region.'],
  ['Database schema changes go through Flyway', 'Nobody alters the database by hand.'],
  ['Database access is read-only for analysts', 'Analysts use a replica of the database.'],
  ['Database names are in English', 'Tables of the database are plural nouns.'],
  ['Database connections are pooled', 'The pool in front of the database holds 20 connections.'],
];
const ORDERS = [
  ['Orders older than ten years are archived', 'Finance needs orders for ten years; never delete one.'],
  ['Orders are numbered per year', 'The number of an order never changes.'],
  ['Orders are cancelled, not deleted', 'A cancelled order keeps its lines.'],
];
const OTHER = [
  ['The mobile app supports Android 12 and later', 'Older phones get the web site.'],
  ['Release notes are written in Italian', 'The customers are Italian.'],
  ['Images are stored as WebP', 'The upload converts them.'],
];
// Subjects no other fact here shares a word with, to make a memory larger.
const FILLER = Array.from({ length: 60 }, (_, i) => [`Topic${String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26))} has an owner`, 'Somebody looks after it.']);

function recallFrom(t, facts) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'young-memory-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor', 'memory', 'facts'), { recursive: true });
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  for (const [title, body] of facts) {
    writeFact(root, { type: 'convention', scope: 'project', confidence: 'medium', source: 'test', expires: null, title, body, tags: [] });
  }
  return (prompt) => recallText(root, prompt, config(root));
}
const found = (text, facts) => facts.filter(([title]) => text.includes(`: ${title}\n`)).length;

describe('recall in a memory with few facts', () => {
  for (let n = 1; n <= DATABASE.length; n++) {
    test(`${n} fact(s), all about the database: a question about the database finds them`, (t) => {
      const facts = DATABASE.slice(0, n);
      assert.equal(found(recallFrom(t, facts)('Which database do we use?'), facts), Math.min(n, SHOWN));
    });
  }

  for (let others = 0; others <= OTHER.length; others++) {
    test(`3 facts about orders and ${others} on other subjects: the question finds the 3 and no other`, (t) => {
      const text = recallFrom(t, [...ORDERS, ...OTHER.slice(0, others)])('Can I delete old orders?');
      assert.equal(found(text, ORDERS), ORDERS.length);
      assert.equal(found(text, OTHER), 0);
    });
  }

  test('a prompt none of the few facts answers still adds nothing', (t) => {
    const recall = recallFrom(t, [...DATABASE.slice(0, 3), ...ORDERS]);
    for (const prompt of ['What is the capital of Australia, and why is it not Sydney?', 'Come si scrive una mail per il condominio?', 'Give me three titles for a talk about remote work.']) {
      assert.equal(recall(prompt), '', prompt);
    }
  });

  test('four invented projects, a set the scoring was not adjusted to: at least 11 of 12 questions, and silence', (t) => {
    // Run once on 2026-12-25: 11 of 12 ("overbooking" does not find "overbooked"); 9 before the fix.
    const { projects } = JSON.parse(fs.readFileSync(path.join(REPO, 'evals', 'recall', 'young-memory.v1.json'), 'utf8'));
    const missed = projects.flatMap(({ facts, questions }) => {
      const recall = recallFrom(t, facts);
      return questions.filter(({ prompt, expect }) => {
        const text = recall(prompt);
        return expect.length ? found(text, expect.map((i) => facts[i])) < expect.length : text !== '';
      }).map(({ prompt }) => prompt);
    });
    assert.ok(missed.length <= 1, missed.join(' | '));
    assert.ok(missed.every((prompt) => projects.some((p) => p.questions.some((q) => q.prompt === prompt && q.expect.length))), 'an irrelevant prompt was answered');
  });

  test('where a question with one telling word goes silent: the limit the token page states', (t) => {
    const shown = (holders, size) => found(recallFrom(t, [...DATABASE.slice(0, holders), ...FILLER.slice(0, size - holders)])('Tell me about the database'), DATABASE);
    for (const size of [18, 20]) assert.equal(shown(6, size), SHOWN, `6 of ${size}`);
    for (const size of [25, 44]) {
      assert.equal(shown(5, size), 5, `5 of ${size}`);
      assert.equal(shown(6, size), 0, `6 of ${size}: a known limit. When this finds them, correct the token page`);
    }
  });

  test('the three facts on one subject stay found while the memory grows around them', (t) => {
    for (const size of [6, 10, 15, 19, 20, 21, 30, 45, 63]) {
      const text = recallFrom(t, [...DATABASE.slice(0, 3), ...FILLER.slice(0, size - 3)])('Which database do we use?');
      assert.equal(found(text, DATABASE), 3, `${size} facts`);
    }
  });
});
