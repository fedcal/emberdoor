/** The written direction, the word comparison and the dated look rules (design-direction). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'design-direction');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-direction-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const run = (script, ...args) => {
  const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', script), ...args], { encoding: 'utf8' });
  return { code: r.status, all: r.stdout + r.stderr };
};
const write = (name, text) => {
  const f = path.join(dir, `${n += 1}`, name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
};

const FIELDS = {
  'Who it is for': 'People in the valley who buy bread before work and check the hours on a phone.',
  'The one action': 'Order bread by phone before six in the evening.',
  'What is specific to this business': 'Flour from three farms nearby, and one oven lit since 1961.',
  'What it will not look like': 'A delivery app, or a wine bar with black walls.',
  'The one memorable element': 'The oven clock, showing when the next loaves come out.',
};
const APPROVAL = 'Approved by: Maria Rossi, 2026-12-20, "yes, the one with the clock"';
const record = (change = {}, approval = APPROVAL) => `# Direction: Forno Rossi\n\n${approval}\n\n${Object.entries({ ...FIELDS, ...change })
  .filter(([, v]) => v !== null).map(([k, v]) => `## ${k}\n\n${v}\n`).join('\n')}`;
const check = (text, ...args) => run('check-direction.mjs', write('direction.md', text), '--today', '2026-12-24', ...args);

describe('check-direction: the record', () => {
  test('a complete, approved record is clean and names who approved it', () => {
    const r = check(record());
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /Maria Rossi/);
    assert.match(r.all, /five answers, none empty/);
    assert.doesNotMatch(r.all, /each with something concrete/);
  });
  for (const field of Object.keys(FIELDS)) {
    test(`an empty "${field}" is a finding and brings its question`, () => {
      const r = check(record({ [field]: '' }));
      assert.equal(r.code, 1);
      assert.match(r.all, new RegExp(`EMPTY {2}${field}`));
      assert.match(r.all, /ask: .+\?/);
    });
  }
  test('a missing section, a placeholder and template text are empty too', () => {
    for (const v of [null, 'TBD', '...', '<who comes to this page>', '- ', 'To be decided', '<!-- later -->']) {
      const r = check(record({ 'Who it is for': v }));
      assert.equal(r.code, 1, String(v));
      assert.match(r.all, /EMPTY {2}Who it is for/, String(v));
    }
  });
  test('a field made only of generic words is a finding; one concrete word is enough to pass', () => {
    for (const v of ['Modern and clean.', 'A modern, professional and user-friendly website for our customers', 'High quality, 100% innovative, 24/7', 'Quality and professionalism at your service']) {
      const r = check(record({ 'The one memorable element': v }));
      assert.equal(r.code, 1, v);
      assert.match(r.all, /GENERIC {2}The one memorable element/);
    }
    assert.equal(check(record({ 'The one memorable element': 'A modern clock' })).code, 0);
    assert.equal(check(record({ 'Who it is for': 'People over 60' })).code, 0);
  });
  test('two actions, or two memorable elements, are more than one', () => {
    const r = check(record({ 'The one action': '- Order bread by phone\n- Subscribe to the newsletter' }));
    assert.equal(r.code, 1);
    assert.match(r.all, /MORE THAN ONE {2}The one action/);
    assert.equal(check(record({ 'The one action': '- Order bread by phone' })).code, 0);
    assert.equal(check(record({ 'What it will not look like': '- A delivery app\n- A wine bar' })).code, 0);
  });
  test('the same answer in two fields is a finding', () => {
    const r = check(record({ 'What is specific to this business': FIELDS['The one memorable element'] }));
    assert.equal(r.code, 1);
    assert.match(r.all, /SAME ANSWER/);
  });
});

describe('check-direction: approval', () => {
  test('without a person the record is not approved; --draft checks the fields alone and still says so', () => {
    const r = check(record({}, ''));
    assert.equal(r.code, 1);
    assert.match(r.all, /NOT APPROVED/);
    const d = check(record({}, ''), '--draft');
    assert.equal(d.code, 0, d.all);
    assert.match(d.all, /NOT APPROVED/);
    assert.equal(check(record({ 'The one action': '' }, ''), '--draft').code, 1);
  });
  for (const [why, line] of [
    ['a future date', 'Approved by: Maria Rossi, 2027-01-05, "yes"'],
    ['a date that does not exist', 'Approved by: Maria Rossi, 2026-02-31, "yes"'],
    ['a placeholder name', 'Approved by: TBD, 2026-12-20, "yes"'],
    ['the agent itself', 'Approved by: Claude, 2026-12-20, "yes"'],
    ['no words from the person', 'Approved by: Maria Rossi, 2026-12-20'],
  ]) test(`${why} approves nothing`, () => {
    const r = check(record({}, line));
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /NOT APPROVED/);
  });
});

describe('check-direction: other languages', () => {
  const it = (memorable) => `# Direzione\n\nApprovato da: Maria Rossi, 2026-12-20, "sì"\n
## A chi serve\n\nChi compra il pane prima del lavoro.\n
## L'unica azione\n\nOrdinare il pane per telefono.\n
## Che cosa è solo di questa attività\n\nLa farina di tre aziende della valle.\n
## Che cosa non deve sembrare\n\nUn'app di consegne.\n
## L’elemento da ricordare\n\n${memorable}\n`;
  test('an Italian record is read, and its generic words are known', () => {
    assert.equal(check(it("L'orologio del forno")).code, 0);
    const r = check(it('Moderno, pulito e professionale, con la massima qualità'));
    assert.equal(r.code, 1);
    assert.match(r.all, /GENERIC/);
    assert.match(r.all, /chiedi: .+\?/);
  });
  const marked = (extra = '') => `${extra}\nApproved by: Anna Weber, 2026-12-20, "ja, so"\n${['audience', 'action', 'specific', 'avoid', 'memorable']
    .map((id, i) => `\n## Titel ${i}\n<!-- field: ${id} -->\nBrot aus dem Tal ${i + 1}`).join('\n')}\n`;
  test('a language with no word list: fields are read by marker, generic words are not measured, exit 2', () => {
    const r = check(marked('Language: de'));
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT MEASURED.*de/);
  });
  test('the project can bring the list', () => {
    const words = write('words.json', JSON.stringify({ de: { function: ['aus', 'dem', 'und'], generic: ['modern', 'sauber'] } }));
    assert.equal(check(marked('Language: de'), '--words', words).code, 0);
    assert.equal(check(marked('Language: de').replace('Brot aus dem Tal 3', 'modern und sauber'), '--words', words).code, 1);
  });
});

describe('check-direction: could not measure', () => {
  test('no file, a missing file, an unknown option and a page with no field all exit 2', () => {
    assert.equal(run('check-direction.mjs').code, 2);
    assert.equal(run('check-direction.mjs', path.join(dir, 'none.md')).code, 2);
    assert.equal(check(record(), '--fast').code, 2);
    assert.equal(check('# Notes\n\nNothing here.\n').code, 2);
    assert.equal(check('').code, 2);
  });
  test('a hostile record ends', () => {
    assert.equal(check(`## Who it is for\n\n${'<'.repeat(60000)}${' '.repeat(60000)}- `).code, 1);
    assert.equal(check('x'.repeat(300 * 1024)).code, 2);
  });
});

describe('compare-words: a refinement keeps the words', () => {
  const page = (body) => `<!doctype html><title>Forno</title><style>p{color:red}</style><body>${body}</body>`;
  const compare = (a, b) => run('compare-words.mjs', write('p.html', a), write('p.html', b));
  test('new classes, new wrappers and new styles leave the words alone', () => {
    const r = compare(page('<h1>Pane fresco</h1><p>Alle sette.</p>'), page('<header class="top"><h1 class="big" data-x="a > b">Pane\n fresco</h1></header><p>Alle sette.</p>').replace('red', 'blue'));
    assert.equal(r.code, 0, r.all);
  });
  test('a changed sentence, a lost sentence and a changed alternative text are named', () => {
    const r = compare(page('<h1>Pane fresco</h1><p>Alle sette.</p><img alt="Il forno">'), page('<h1>Il pane migliore</h1><img alt="Forno">'));
    assert.equal(r.code, 1);
    for (const t of ['GONE  Pane fresco', 'NEW  Il pane migliore', 'GONE  Alle sette.', 'GONE  Il forno']) assert.ok(r.all.includes(t), `${t}\n${r.all}`);
  });
  test('the same words in another order pass and are mentioned', () => {
    const r = compare(page('<p>A one</p><p>B two</p>'), page('<p>B two</p><p>A one</p>'));
    assert.equal(r.code, 0);
    assert.match(r.all, /order/);
  });
  test('a template with expressions is read the same way', () => {
    const jsx = (c) => `<li className="${c}" onClick={() => a > b}>Hello {name}</li>`;
    const r = run('compare-words.mjs', write('a.jsx', jsx('x')), write('a.jsx', jsx('y')));
    assert.equal(r.code, 0, r.all);
  });
  test('two folders are compared file by file, and a page that is gone is a finding', () => {
    const a = path.dirname(write('one.html', page('<p>One</p>')));
    fs.writeFileSync(path.join(a, 'two.html'), page('<p>Two</p>'));
    const b = path.dirname(write('one.html', page('<p>One</p>')));
    const r = run('compare-words.mjs', a, b);
    assert.equal(r.code, 1);
    assert.match(r.all, /two\.html/);
  });
  test('a skipped folder that holds pages is said, and is not a pass', () => {
    const at = path.dirname(write('one.html', page('<p>One</p>')));
    fs.mkdirSync(path.join(at, 'dist'));
    fs.writeFileSync(path.join(at, 'dist', 'two.html'), page('<p>Two</p>'));
    const r = run('compare-words.mjs', at, at);
    assert.equal(r.code, 2, r.all);
    assert.match(r.all, /NOT MEASURED .*dist/);
  });
  test('nothing to read is 2', () => {
    assert.equal(compare('<div></div>', '<div></div>').code, 2);
    assert.equal(run('compare-words.mjs', write('a.html', page('x'))).code, 2);
    assert.equal(run('compare-words.mjs', path.join(dir, 'no'), path.join(dir, 'no2')).code, 2);
  });
  test('unclosed tags and quotes end', () => {
    assert.equal(compare(`<p>a</p>${'<a b="'.repeat(20000)}`, `<p>a</p>${'<a b="'.repeat(20000)}`).code, 0);
  });
});
