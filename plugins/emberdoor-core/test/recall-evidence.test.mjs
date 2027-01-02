// What the prompt hook asks of a fact before it adds it: enough evidence that the match is not chance.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { config } from '../lib/emberdoor.mjs';
import { recallText } from '../lib/prompt-recall.mjs';

// Every generic word is in many facts of a memory that grows, as it is in a real one.
const GENERIC = ['file', 'test', 'report', 'change', 'page', 'command', 'status', 'server'];
const word = (i) => `zo${String.fromCharCode(97 + (Math.floor(i / 676) % 26), 97 + (Math.floor(i / 26) % 26), 97 + (i % 26))}`;
const filler = (n) => Array.from({ length: n }, (_, i) => ({
  title: `The ${word(i)} ${GENERIC[i % 8]} has an owner`,
  body: `Somebody looks after the ${GENERIC[(i + 1) % 8]} and the ${GENERIC[(i + 3) % 8]} of ${word(i)}.`,
}));
const INVOICE = { title: 'Invoices are rounded per line', body: 'The accountant wants rounding before the sum, never after it.' };
const LEDGER = { title: 'The export goes through ledger_writer.mjs', body: 'Nobody writes the ledger by hand.' };

const REPORT = 'Agent report: I have reviewed the checkout page of the bike shop. I changed no file, every test passes, the command '
  + 'ended with status 0 and the server log is clean. The full report lists each change on that page for you to check. Prices are rounded on the page.';

function recallOver(t, facts) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'recall-evidence-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  const dir = path.join(root, '.emberdoor', 'memory', 'facts');
  fs.mkdirSync(dir, { recursive: true });
  facts.forEach((f, i) => {
    const id = `fact-${String(i + 1).padStart(4, '0')}`;
    fs.writeFileSync(path.join(dir, `${id}.md`), `---\nid: ${id}\ntype: convention\nscope: project\nconfidence: medium\nsource: "test"\ntags: []\ntitle: "${f.title}"\n---\n\n${f.body}\n`);
  });
  return (prompt) => recallText(root, prompt, config(root));
}

describe('evidence a fact needs before the prompt hook adds it', () => {
  for (const size of [40, 400]) {
    test(`a long report made of common words adds nothing, with ${size} facts`, (t) => {
      assert.equal(recallOver(t, [INVOICE, LEDGER, ...filler(size)])(REPORT), '');
    });

    test(`one ordinary word in a long prompt adds nothing, with ${size} facts`, (t) => {
      const recall = recallOver(t, [INVOICE, LEDGER, ...filler(size)]);
      assert.equal(recall('Please make this paragraph about the export of olive oil in my novel shorter and less formal'), '');
    });

    test(`two telling words find their fact, with ${size} facts`, (t) => {
      const text = recallOver(t, [INVOICE, LEDGER, ...filler(size)])('Should we round the invoices after summing them? The accountant asked.');
      assert.match(text, /Invoices are rounded per line/);
      assert.equal(text.match(/^- \*\*fact-/gm).length, 1, 'no other fact fills the places left');
    });

    test(`one exact identifier finds its fact in a long prompt, with ${size} facts`, (t) => {
      const text = recallOver(t, [INVOICE, LEDGER, ...filler(size)])('Yesterday, while I was tidying the project up, I opened ledger_writer.mjs and it looked odd to me. Thoughts?');
      assert.match(text, /goes through ledger_writer\.mjs/);
    });
  }

  test('a word that ends a sentence is still read', (t) => {
    assert.match(recallOver(t, [INVOICE, ...filler(40)])('What about invoices.'), /Invoices are rounded/);
  });

  test('a word of three letters is a whole word: "add" is not "address"', (t) => {
    const facts = [{ title: 'Address labels use one font', body: 'The label printer has one font.' }, ...filler(40)];
    assert.equal(recallOver(t, facts)('Add printer?'), recallOver(t, facts)('printer?'));
  });

  test('a higher promptMinScore still makes the hook quieter', (t) => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'recall-evidence-')));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, '.emberdoor', 'memory', 'facts'), { recursive: true });
    fs.writeFileSync(path.join(root, '.emberdoor', 'memory', 'facts', 'fact-0001.md'), '---\nid: fact-0001\ntype: convention\nconfidence: medium\ntitle: "Invoices are rounded per line"\n---\n\nBefore the sum.\n');
    assert.match(recallText(root, 'What about invoices?', config(root)), /fact-0001/);
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{"memoryRetrieval":{"promptMinScore":20}}');
    assert.equal(recallText(root, 'What about invoices?', config(root)), '');
  });
});
