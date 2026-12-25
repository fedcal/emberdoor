/** The analysis of a task as a document (slice T7): its parts, its conditions, what it touches, and where it is. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createJsonStore } from '../../src/computer/json-store.mjs';
import {
  AREAS, branchOf, fileIn, folderOf, isClean, isWholeKind, LANGUAGES, movedNumbers, nextCondition, readAnalysis, SECTIONS, skeletonOf, touchesIn, touchesTable,
} from '../../src/core/tasks/analysis.mjs';
import { carriesKey, isBranch } from '../../src/core/tasks/github-write-paths.mjs';
import { readDocument } from '../../src/core/tasks/document/read.mjs';
import { NewerFormat } from '../../src/services/records.mjs';
import { createDrafts, isDraft } from '../../src/services/tasks/drafts.mjs';
import { loadTeamRules, proposeTeam } from '../../../plugins/emberdoor-core/lib/task-team.mjs';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { commands } from '../../src/parts/analysis/computer.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { cases } = readJson('../../../plugins/emberdoor-core/test/fixtures/task-touches.json');
const rules = loadTeamRules();
const NOT_KNOWN = { answer: 'not-known', point: null };
const ids = SECTIONS.map(({ id }) => id);

const CONDITIONS = '| It is done when | Proof of the code | Proof in the product |\n|---|---|---|\n| **C1.** The customer moves it | From the link to the new time | Move one from a message |\n| **C2.** The old time is free again | It can be booked at once | None: the proof of the code is enough |';
/** A whole document in English. `more` puts another text in a section, or takes it out with null. */
function whole(more = {}, language = 'en') {
  const text = { proofs: CONDITIONS, questions: '- [x] Does it count at once? Yes, said by Marta.', ...more };
  const parts = SECTIONS.filter(({ id }) => text[id] !== null).map(({ id, title }) => `## ${title[language]}\n\n${text[id] ?? `Something about ${id}.`}`);
  return `${['# Move a booking', ...parts].join('\n\n')}\n`;
}
const read = (text, language = 'en') => readAnalysis(text, { language });
const gapsOf = (text, language) => read(text, language).missing;

describe('what the task touches', () => {
  test('the areas are those of the one list, in its order', () => {
    assert.deepEqual([...AREAS], Object.keys(rules.areas));
  });

  for (const { name, text, problem, touches } of cases) {
    test(name, () => {
      const found = touchesIn(text.join('\n'));
      assert.equal(found.problem, problem);
      assert.deepEqual(found.touches, Object.fromEntries(AREAS.map((area) => [area, touches[area] ?? NOT_KNOWN])));
      // The rule of the framework finds nothing more to doubt in what this reader answers: both let the same people go.
      const { notAnswered } = proposeTeam({ touches: found.touches }, { installed: null, rules });
      assert.deepEqual(notAnswered.toSorted(), AREAS.filter((area) => found.touches[area].answer === 'not-known').toSorted());
    });
  }

  test('every way of being not known has a case', () => {
    const doubts = new Set(cases.flatMap(({ text }) => Object.values(touchesIn(text.join('\n')).doubts)));
    assert.deepEqual([...doubts].sort(), ['answer-not-understood', 'area-said-twice', 'name-not-understood', 'no-code-with-kinds', 'no-without-a-place', 'people-data-disagree', 'too-many-cells']);
  });

  test('a place longer than what the framework reads says nothing', () => {
    const row = (length) => touchesIn(touchesTable({ code: { answer: 'no', point: 'a'.repeat(length) } })).touches.code.answer;
    assert.deepEqual([row(1000), row(1001)], ['no', 'not-known']);
  });

  test('a yes that names nothing is still a yes, and is named', () => {
    assert.deepEqual(touchesIn(touchesTable({ screens: { answer: 'yes', point: null }, law: { answer: 'yes', point: 'C1' } })).bare, ['screens']);
  });

  test('the table that the app writes begins with every row not known, and is read back as it was given', () => {
    const empty = touchesIn(touchesTable());
    assert.deepEqual(empty, { problem: null, touches: Object.fromEntries(AREAS.map((area) => [area, NOT_KNOWN])), doubts: {}, bare: [] });
    assert.equal(touchesTable().split('\n').length, 3 + 16);
    const given = { code: { answer: 'yes', point: 'C1; `a|b`\nand more', kinds: ['spring-boot', 'c++'] }, 'customer-data': { answer: 'no', point: 'Risks' } };
    const { touches } = touchesIn(touchesTable(given));
    assert.deepEqual(touches.code, { answer: 'yes', point: 'C1; `a|b` and more', kinds: ['spring-boot', 'c++'] });
    assert.deepEqual(touches['customer-data'], given['customer-data']);
  });

  test('a kind is one name in small letters', () => {
    assert.deepEqual(['spring-boot', 'c++', '.net', 'Spring Boot', 'python\n', ''].map(isWholeKind), [true, true, false, false, false, false]);
  });
});

describe('the parts of the document', () => {
  test('a whole one lacks nothing, in both languages', () => {
    for (const language of LANGUAGES) {
      const { ok, approvable, missing, open, sections } = read(whole({}, language), language);
      assert.deepEqual({ ok, approvable, missing, open }, { ok: true, approvable: true, missing: [], open: [] });
      assert.deepEqual(sections.map(({ id, state }) => [id, state]), ids.map((id) => [id, 'there']));
    }
  });

  test('twelve parts, each with its name in both languages, and no name twice', () => {
    assert.equal(ids.length, 12);
    for (const language of LANGUAGES) assert.equal(new Set(SECTIONS.map(({ title }) => title[language].toLowerCase())).size, 12);
  });

  test('each part that is not there, or is empty, is named', () => {
    for (const id of ids) {
      const none = id === 'proofs' ? ['no-conditions:'] : [];
      assert.deepEqual(gapsOf(whole({ [id]: null })), [`section:${id}`, ...none]);
      for (const nothing of ['', '<!-- to write -->', '### Later', '…', 'TODO', 'da fare.', '| A | B |\n|---|---|']) {
        assert.ok(gapsOf(whole({ [id]: nothing })).includes(`section:${id}`), `${id}: ${nothing}`);
      }
    }
  });

  test('what is empty on purpose is written, and is not empty', () => {
    assert.deepEqual(gapsOf(whole({ risks: 'No risk was found.', questions: 'None.' })), []);
  });

  test('a part that is there twice is named', () => {
    assert.deepEqual(gapsOf(`${whole()}\n## Risks\n\nAnother one.\n`), ['section-twice:risks']);
  });

  test('a name in the other language, in a quote, in a list or in a block of code is no part of this document', () => {
    assert.equal(gapsOf(whole({}, 'it')).filter((gap) => gap.startsWith('section:')).length, 12);
    for (const hidden of ['> ## Risks\n>\n> Many.', '- ## Risks\n\n  Many.', '```\n## Risks\n\nMany.\n```']) assert.deepEqual(gapsOf(whole({ risks: null, goal: `Why.\n\n${hidden}` })), ['section:risks']);
  });

  test('capital letters and spaces in a name do not matter, and another heading ends a part', () => {
    assert.deepEqual(gapsOf(whole().replace('## Risks', '##   RISKS  ##')), []);
    assert.deepEqual(gapsOf(whole({ risks: '## Notes\n\nSomething else.' })), ['section:risks']);
    assert.deepEqual(gapsOf(whole({ risks: '# Notes\n\nSomething else.' })), ['section:risks']);
  });

  test('the table of what it touches is not a content of its part', () => {
    assert.deepEqual(gapsOf(whole({ changes: `### What this task touches\n\n${touchesTable()}` })), ['section:changes']);
  });

  test('nothing that is not understood is ever whole', () => {
    for (const text of ['', ' ', 'garbage', '\ufeff', '# Only a title', '<html><body>Goal</body></html>', '\u0000'.repeat(50)]) {
      const found = read(text);
      if (found.ok) assert.equal(found.missing.filter((gap) => gap.startsWith('section:')).length, 12, JSON.stringify(text));
    }
    assert.deepEqual(read('a'.repeat(1024 * 1024 + 1)), { ok: false, reason: 'too-large' });
    assert.deepEqual(read(new Uint8Array([0xff, 0xfe, 0xfd])), { ok: false, reason: 'not-utf8' });
    assert.throws(() => readAnalysis('text', { language: 'fr' }));
  });

  test('each part says where it is in the text, and they can be cut out of it', () => {
    for (const end of ['\n', '\r\n']) {
      const text = whole().replaceAll('\n', end);
      for (const { id, from, body, to } of read(text).sections) {
        assert.ok(text.slice(from, to).startsWith('## '), id);
        if (id !== 'proofs' && id !== 'questions') assert.equal(text.slice(body, to).trim(), `Something about ${id}.`);
      }
    }
    const under = read(whole().replace('## Risks', 'Risks\n-----'));
    const { from, body, to } = under.sections.find(({ id }) => id === 'risks');
    assert.equal(under.missing.length, 0);
    assert.equal(whole().replace('## Risks', 'Risks\n-----').slice(from, to).startsWith('Risks'), true);
    assert.equal(whole().replace('## Risks', 'Risks\n-----').slice(body, to).trim(), 'Something about risks.');
  });

  test('a document on which nobody may approve says so', () => {
    const { approvable, warning } = read(whole({ goal: '[a][b]\n\n[b]: https://a.example\n[b]: https://b.example' }));
    assert.deepEqual({ approvable, warning }, { approvable: false, warning: 'label-defined-twice' });
  });
});

describe('the questions', () => {
  test('one without a tick is open, and one with a tick is answered', () => {
    const { open } = read(whole({ questions: '- [ ] Does it count at once?\n- [x] How many times? No limit.\n- [ ] And the shop' }));
    assert.deepEqual(open, ['Does it count at once?', 'And the shop']);
  });

  test('a question that is written in another way is open as well', () => {
    for (const text of ['Does it count at once?', '1. Does it count at once?', '> - Does it count at once?', '### Does it count at once?\n\nYes.', '| Q |\n|---|\n| Does it count at once? |', '```\nDoes it count at once?\n```']) {
      assert.equal(read(whole({ questions: text })).open.length, 1, text);
    }
    assert.deepEqual(read(whole({ goal: 'Why? Because.' })).open, []);
  });

  test('one under a tick, or in a part that is there twice, does not get away', () => {
    assert.deepEqual(read(whole({ questions: '- [x] First? Yes\n  - [ ] Second' })).open, ['Second']);
    assert.deepEqual(read(`${whole()}\n## Questions\n\n- [ ] Third\n`).open, ['Third']);
  });
});

describe('the conditions', () => {
  const rows = (...lines) => whole({ proofs: `| Done | Code | Product |\n|---|---|---|\n${lines.join('\n')}` });

  test('each has its number, its words and its two proofs', () => {
    assert.deepEqual(read(whole()).conditions, [
      { id: 'C1', text: 'The customer moves it', code: 'From the link to the new time', product: 'Move one from a message' },
      { id: 'C2', text: 'The old time is free again', code: 'It can be booked at once', product: 'None: the proof of the code is enough' },
    ]);
  });

  test('one without a proof is named, with the proof that lacks', () => {
    assert.deepEqual(gapsOf(rows('| C1. One | a test | |', '| C2. Two | | by hand |', '| C3. Three |', '| C4. Four | a | b |')), ['product-proof:C1', 'code-proof:C2', 'code-proof:C3', 'product-proof:C3']);
  });

  test('a proof that is not needed says why: the word alone is not enough', () => {
    for (const word of ['None', 'none.', 'No', 'Nessuna', 'niente', 'n/a', '-', '—', 'TODO', '**None**']) assert.deepEqual(gapsOf(rows(`| C1. One | a test | ${word} |`)), ['product-proof:C1'], word);
    assert.deepEqual(gapsOf(rows('| C1. One | a test | Nessuna: basta la prova del codice |')), []);
  });

  test('a row without a number, a number that is there twice, and no condition at all', () => {
    assert.deepEqual(gapsOf(rows('| One | a | b |', '| C0. Two | a | b |', '| C1000. Three | a | b |', '| C1. | a | b |', '| C2. Four | a | b |')), ['no-number:1', 'no-number:2', 'no-number:3', 'no-number:4']);
    assert.deepEqual(gapsOf(rows('| C1. One | a | b |', '| C1. Two | a | b |')), ['number-twice:C1']);
    assert.deepEqual(gapsOf(whole({ proofs: 'We will see.' })), ['no-conditions:']);
  });

  test('every table of that part has conditions, also the second one and one in a quote', () => {
    const other = '| Done | Code | Product |\n|---|---|---|\n| C3. Later | | |';
    assert.deepEqual(gapsOf(whole({ proofs: `${CONDITIONS}\n\n${other}` })), ['code-proof:C3', 'product-proof:C3']);
    assert.deepEqual(gapsOf(whole({ proofs: `${CONDITIONS}\n\n${other.replace(/^/gm, '> ')}` })), ['code-proof:C3', 'product-proof:C3']);
  });

  test('a new number is above every one that any version had, also of one that was taken away', () => {
    const [first, second] = [rows('| **C1.** One | a | b |', '| C5. Two | a | b |'), rows('| C1. One | a | b |')];
    assert.equal(nextCondition([]), 'C1');
    assert.equal(nextCondition([second]), 'C2');
    assert.equal(nextCondition([first, second]), 'C6');
    assert.equal(nextCondition([first, 'cannot be read \u0000', second]), 'C6');
    assert.equal(nextCondition([rows('| C999. One | a | b |')]), null);
  });

  test('a number that has become another condition is found, and other words for the same one are not', () => {
    const [one, two, three] = [{ id: 'C1', text: 'One' }, { id: 'C2', text: 'Two' }, { id: 'C3', text: 'Three' }];
    assert.deepEqual(movedNumbers([[one, two, three]], [one, { id: 'C2', text: 'Three' }]), ['C2']);
    assert.deepEqual(movedNumbers([[one, two]], [one, { id: 'C2', text: 'Two, but better' }]), []);
    assert.deepEqual(movedNumbers([[one, two], [one]], [one, { id: 'C2', text: 'Another' }]), ['C2']);
    assert.deepEqual(movedNumbers([[one, two], [one]], [one, two]), []);
    assert.deepEqual(movedNumbers([[one, two]], [{ id: 'C1', text: 'Two' }, { id: 'C2', text: 'One' }]), ['C1', 'C2']);
    assert.deepEqual(movedNumbers([], [one]), []);
  });
});

describe('where it is', () => {
  test('one file for each task, in the language that is there; two languages are an error', () => {
    assert.equal(folderOf('PRE-70'), 'docs/tasks/PRE-70');
    assert.deepEqual(fileIn('PRE-70', []), { state: 'absent' });
    assert.deepEqual(fileIn('PRE-70', ['approvals', 'analisi.md', 'team.json']), { state: 'found', path: 'docs/tasks/PRE-70/analisi.md', language: 'it' });
    assert.deepEqual(fileIn('70', ['analysis.md']), { state: 'found', path: 'docs/tasks/70/analysis.md', language: 'en' });
    assert.deepEqual(fileIn('70', ['analysis.md', 'analisi.md']), { state: 'two-languages' });
    // On a disk that does not tell capital letters apart these are one file, and in git they are two.
    assert.deepEqual(fileIn('70', ['Analysis.md']), { state: 'other-name' });
    assert.deepEqual(fileIn('70', ['Analysis.md', 'analysis.md']), { state: 'two-languages' });
  });

  test('the branch carries the key of the task, as the writing on a platform asks', () => {
    for (const [key, task] of [['70', 'github:example/orders#70'], ['PRE-70', 'jira:PRE#PRE-70'], ['LOCAL-t7kq2m', 'local:#LOCAL-t7kq2m']]) {
      assert.equal(branchOf(key), `analysis/${key}`);
      assert.ok(isBranch(branchOf(key)));
      assert.ok(carriesKey(branchOf(key), task));
    }
    for (const key of ['', '../x', 'a/b', 'a..b', '-a', 'a\n', 'con', null]) assert.throws(() => branchOf(key), `${key}`);
    assert.throws(() => folderOf('../x'));
  });
});

describe('a new one', () => {
  test('has the twelve parts and sixteen rows, and says of all of them that they lack', () => {
    for (const language of LANGUAGES) {
      const text = skeletonOf({ language, title: 'Move a booking' });
      const { ok, approvable, missing, open, touches } = read(text, language);
      assert.deepEqual({ ok, approvable, open }, { ok: true, approvable: true, open: [] });
      assert.deepEqual(missing, [...ids.map((id) => `section:${id}`), 'no-conditions:']);
      assert.deepEqual(Object.values(touches.touches), AREAS.map(() => NOT_KNOWN));
    }
  });

  test('the title of the task is only words: it makes no link, no part and no hidden sign', () => {
    const text = skeletonOf({ language: 'en', title: 'A [link](https://evil.example) `x` <b>\n## Risks\n\nNone \u202e| *y* emberdoor:touches' });
    const { blocks, contents } = readDocument(text);
    assert.equal(contents[0].text, 'A [link](https://evil.example) `x` <b> ## Risks None \uFFFD| *y* emberdoor:touches'.replace('emberdoor:touches', 'emberdoor touches'));
    assert.ok(blocks[0].children.every(({ type }) => type === 'text'));
    assert.equal(read(text).missing.length, 13);
    assert.equal(read(text).touches.problem, null);
  });
});

test('a text with a sign that is not seen cannot be kept', () => {
  assert.ok(isClean('One\r\n\ttwo — tre è 👍🏽'));
  for (const text of ['a\u200bb', 'a\u202eb', 'a\u0007b', '\ud800']) assert.ok(!isClean(text));
});

describe('a draft', () => {
  const COMMIT = 'a'.repeat(40);
  const draft = (more = {}) => ({ language: 'en', base: { commit: COMMIT, text: '# One\n' }, text: '# Two\n', typing: { field: 'risks:1', text: 'half a sen' }, place: 'risks', ...more });
  const drafts = (dataStore, folder = '/work/orders') => createDrafts({ dataStore, project: { need: () => folder }, now: () => new Date('2026-12-25T10:00:00.000Z') });
  const TASK = 'github:example/orders#70';

  test('is found again as it was, with the open field and the place', async () => {
    const { store } = createMemoryStore();
    assert.deepEqual(await drafts(store).read(TASK), { state: 'absent', draft: null, at: null });
    assert.equal(await drafts(store).save(TASK, draft()), '2026-12-25T10:00:00.000Z');
    assert.deepEqual(await drafts(store).read(TASK), { state: 'found', draft: draft(), at: '2026-12-25T10:00:00.000Z' });
  });

  test('belongs to one task of one folder, and goes away when it is removed', async () => {
    const { store } = createMemoryStore();
    await drafts(store).save(TASK, draft());
    assert.equal((await drafts(store, '/work/copy').read(TASK)).state, 'absent');
    assert.equal((await drafts(store).read('github:example/orders#7')).state, 'absent');
    await drafts(store).remove(TASK);
    assert.equal((await drafts(store).read(TASK)).state, 'absent');
  });

  test('a damaged one is said to be damaged, and is left beside the next one', async () => {
    const memory = createMemoryStore();
    const id = JSON.stringify(['/work/orders', TASK]);
    await memory.plant('analysis-drafts', id, '{"format":1,"id":"x","val');
    assert.equal((await drafts(memory.store).read(TASK)).state, 'damaged');
    await drafts(memory.store).save(TASK, draft());
    assert.deepEqual(await memory.aside(), ['{"format":1,"id":"x","val']);
    await memory.plant('analysis-drafts', id, JSON.stringify({ format: 1, id, value: { draft: { ...draft(), text: 7 }, at: 'x' } }));
    assert.equal((await drafts(memory.store).read(TASK)).state, 'damaged');
  });

  test('one of a newer app is not read and not replaced', async () => {
    const memory = createMemoryStore();
    const id = JSON.stringify(['/work/orders', TASK]);
    const text = JSON.stringify({ format: 2, id, value: {} });
    await memory.plant('analysis-drafts', id, text);
    assert.equal((await drafts(memory.store).read(TASK)).state, 'newer');
    await assert.rejects(drafts(memory.store).save(TASK, draft()), NewerFormat);
    assert.equal(await memory.raw('analysis-drafts', id), text);
  });

  test('a disk that is full is said, and the one before stays', async () => {
    const { store } = createMemoryStore();
    await drafts(store).save(TASK, draft());
    const full = { ...store, write: async () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); } };
    await assert.rejects(drafts(full).save(TASK, draft({ text: 'lost' })), { message: 'draft-not-written' });
    assert.equal((await drafts(store).read(TASK)).draft.text, '# Two\n');
  });

  test('of two that are given together the later one stays', async () => {
    const { store } = createMemoryStore();
    const slow = { ...store, write: async (...given) => { await new Promise((done) => { setTimeout(done, given[2].value.draft.text === 'first' ? 30 : 0); }); return store.write(...given); } };
    const service = drafts(slow);
    await Promise.all([service.save(TASK, draft({ text: 'first' })), service.save(TASK, draft({ text: 'second' }))]);
    assert.equal((await service.read(TASK)).draft.text, 'second');
  });

  test('what is not a draft is refused before anything is written', () => {
    const { store } = createMemoryStore();
    const wrong = [null, {}, draft({ language: 'fr' }), draft({ more: 1 }), draft({ base: { commit: 'main', text: '' } }), draft({ text: '\ud800' }), draft({ text: 'è'.repeat(600_000) }), draft({ typing: 'x' }), draft({ typing: { field: 'x'.repeat(201), text: '' } }), draft({ place: 'elsewhere' })];
    for (const one of wrong) assert.throws(() => drafts(store).save(TASK, one), { message: 'unexpected' });
    assert.ok(isDraft(draft({ base: null, typing: null, place: null })));
  });

  test('survives the end of the program in the middle of a writing', { timeout: 60_000 }, async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'analysis-draft-'));
    try {
      const program = `
        const { createDrafts } = await import(${JSON.stringify(new URL('../../src/services/tasks/drafts.mjs', import.meta.url).href)});
        const { createJsonStore } = await import(${JSON.stringify(new URL('../../src/computer/json-store.mjs', import.meta.url).href)});
        const drafts = createDrafts({ dataStore: createJsonStore(${JSON.stringify(folder)}), project: { need: () => '/work/orders' } });
        for (let i = 1; ; i += 1) { await drafts.save(${JSON.stringify(TASK)}, { language: 'en', base: null, text: String(i).padEnd(300000, '.'), typing: null, place: null }); console.log(i); }`;
      for (let round = 0; round < 3; round += 1) {
        const child = spawn(process.execPath, ['--input-type=module', '-e', program], { stdio: ['ignore', 'pipe', 'ignore'] });
        const ended = once(child, 'exit');
        let said = 0;
        for await (const lines of child.stdout) { said = Number(String(lines).trim().split('\n').at(-1)); if (said >= 5) child.kill('SIGKILL'); }
        await ended;
        const { state, draft: found } = await drafts(createJsonStore(folder)).read(TASK);
        assert.equal(state, 'found');
        assert.equal(found.text.length, 300_000);
        assert.ok(Number.parseInt(found.text, 10) >= said, 'never one that is older than the last that was said to be saved');
      }
    } finally { await rm(folder, { recursive: true, force: true }); }
  });
});

describe('the versions on their branch', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  const AUTHOR = { name: 'Marta Riva', email: 'marta@example.invalid' };
  const PATH = 'docs/tasks/70/analysis.md';
  async function open(options) {
    const repo = await repository(options);
    made.push(repo);
    const branch = createAnalysisBranch(repo.given);
    const save = (more = {}) => branch.save(repo.folder, { key: '70', language: 'en', text: whole(), seen: null, message: 'Analysis of 70, version 1', author: AUTHOR, at: '2026-12-25T10:00:00Z', ...more });
    return { ...repo, branch, save, read: (key = '70') => branch.read(repo.folder, key) };
  }

  test('a save is a commit on the branch of the task, and nothing that the person has open changes', async () => {
    const s = await open();
    const [before, there] = [await s.state(), s.there()];
    assert.equal((await s.read()).state, 'absent');
    const first = await s.save();
    assert.equal(first.ok, true);
    const text = whole({ goal: 'Another reason, è così.\r\n' });
    const second = await s.save({ text, seen: first.commit, message: 'Analysis of 70, version 2' });
    assert.deepEqual(await s.state(), before);
    assert.deepEqual([s.refs(), s.there()], [['refs/heads/analysis/70'], there], 'nothing went to the platform');
    const found = await s.read();
    assert.deepEqual([found.state, found.language, found.path, found.commit, found.text, found.relation, found.unsent, found.there], ['found', 'en', PATH, second.commit, text, 'only-here', [first.commit, second.commit], null]);
    assert.deepEqual(found.versions.map(({ number, commit, by, at }) => [number, commit, by, at]), [[1, first.commit, 'Marta Riva', '2026-12-25T10:00:00Z'], [2, second.commit, 'Marta Riva', '2026-12-25T10:00:00Z']]);
    assert.equal(found.versions[0].text, whole());
    assert.equal(found.document, `sha256:${createHash('sha256').update(text).digest('hex')}`);
    assert.equal(s.git('rev-parse', `${first.commit}~1`), s.git('rev-parse', 'main'), 'it begins at the main branch, and not at the one that is open');
  });

  test('one that was saved by hand outside the app is a version, with the name of who saved it', async () => {
    const s = await open();
    const first = await s.save();
    const byHand = await s.commit('analysis/70', { [PATH]: whole({ risks: 'One.' }) });
    await s.commit('analysis/70', { 'docs/tasks/70/approvals/1.json': '{}' });
    const { versions, commit } = await createAnalysisBranch(s.given).read(s.folder, '70');
    assert.deepEqual([commit, versions.map(({ number, by }) => [number, by])], [byHand, [[1, 'Marta Riva'], [2, 'Luca']]], 'an answer beside it is no version');
    assert.equal((await createAnalysisBranch(s.given).save(s.folder, { key: '70', language: 'en', text: whole(), seen: first.commit, message: 'x', author: AUTHOR, at: '2026-12-25T11:00:00Z' })).detail, 'other-version', 'and a save does not take its place unseen');
  });

  test('two languages, a link and a name in other letters are errors, and nothing is saved over them', async () => {
    const s = await open();
    await s.commit('analysis/70', { [PATH]: whole(), 'docs/tasks/70/analisi.md': whole({}, 'it') });
    await s.commit('analysis/71', { 'docs/tasks/71/Analysis.md': whole() });
    await s.commit('analysis/72', { 'docs/tasks/72/analysis.md': 'x'.repeat(1024 * 1024 + 1) });
    await s.commit('analysis/73', { 'docs/tasks/73/analysis.md': Buffer.from([0x23, 0x20, 0xff, 0xfe]) });
    assert.deepEqual(await Promise.all(['70', '71', '72', '73'].map(async (key) => (await s.read(key)).state)), ['two-languages', 'other-name', 'too-large', 'not-utf8']);
    const at = s.git('rev-parse', 'analysis/70');
    assert.deepEqual([(await s.save()).detail, s.git('rev-parse', 'analysis/70')], ['two-languages', at]);
    const blob = s.git('rev-parse', 'main:README.md');
    const tree = (lines) => execFileSync('git', ['mktree'], { cwd: s.top, input: lines, encoding: 'utf8' }).trim();
    const link = ['analysis.md', '74', 'tasks', 'docs'].reduce((id, name, i) => tree(`${i === 0 ? '120000 blob' : '040000 tree'} ${id}\t${name}\n`), blob);
    s.git('update-ref', 'refs/heads/analysis/74', s.git('commit-tree', link, '-p', 'main', '-m', 'x'));
    assert.equal((await createAnalysisBranch(s.given).read(s.folder, '74')).state, 'not-a-file');
  });

  test('a newer one of the platform is read, and the next version goes on from it', async () => {
    const s = await open();
    const first = await s.save();
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    assert.deepEqual([(await createAnalysisBranch(s.given).read(s.folder, '70')).relation], ['same']);
    const newer = await s.commit('analysis/70', { [PATH]: whole({ risks: 'From a colleague.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    s.git('update-ref', 'refs/heads/analysis/70', first.commit);
    const branch = createAnalysisBranch(s.given);
    const behind = await branch.read(s.folder, '70');
    assert.deepEqual([behind.relation, behind.commit, behind.versions.length, behind.unsent], ['behind', newer, 2, []]);
    const third = await branch.save(s.folder, { key: '70', language: 'en', text: whole({ risks: 'Both.' }), seen: newer, message: 'x', author: AUTHOR, at: '2026-12-25T11:00:00Z' });
    assert.equal(s.git('rev-parse', `${third.commit}~1`), newer);
    assert.deepEqual([(await branch.read(s.folder, '70')).relation, (await branch.read(s.folder, '70')).unsent], ['ahead', [third.commit]]);
    // Only on the platform: a branch of this computer is made from it.
    s.git('update-ref', '-d', 'refs/heads/analysis/70');
    const again = createAnalysisBranch(s.given);
    assert.equal((await again.read(s.folder, '70')).commit, newer);
    const fourth = await again.save(s.folder, { key: '70', language: 'en', text: whole({ risks: 'Again.' }), seen: newer, message: 'x', author: AUTHOR, at: '2026-12-25T12:00:00Z' });
    assert.equal(s.git('rev-parse', `${fourth.commit}~1`), newer);
  });

  test('two branches that have parted are told, and nothing is saved', async () => {
    const s = await open();
    const base = await s.commit('analysis/70', { [PATH]: whole() });
    await s.commit('analysis/70', { [PATH]: whole({ risks: 'There.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    s.git('update-ref', 'refs/heads/analysis/70', base);
    const mine = await s.commit('analysis/70', { [PATH]: whole({ risks: 'Here.' }) });
    const { relation, commit, unsent } = await s.read();
    assert.deepEqual([relation, commit, unsent], ['apart', mine, null]);
    assert.equal((await s.save({ seen: mine, text: whole({ risks: 'More.' }) })).detail, 'apart');
  });

  test('a branch that somebody has open is not moved', async () => {
    const s = await open();
    const { commit } = await s.save();
    s.git('worktree', 'add', '-q', `${s.home}/open`, 'analysis/70');
    assert.equal((await s.save({ seen: commit, text: whole({ risks: 'More.' }) })).detail, 'branch-in-use');
    assert.equal(s.git('rev-parse', 'analysis/70'), commit);
  });

  test('a project with no platform, one inside a bigger repository, and one whose main branch is not known', async () => {
    const alone = await open({ platform: false });
    const { commit } = await alone.save({ key: 'LOCAL-t7kq2m' });
    const found = await alone.read('LOCAL-t7kq2m');
    assert.deepEqual([found.commit, found.unsent, found.path], [commit, [], 'docs/tasks/LOCAL-t7kq2m/analysis.md']);
    const inside = await open({ at: 'apps/shop' });
    await inside.save({ language: 'it', text: whole({}, 'it') });
    assert.equal((await inside.read()).path, 'apps/shop/docs/tasks/70/analisi.md');
    const lost = await open();
    lost.git('remote', 'set-head', 'origin', '-d');
    assert.equal((await lost.save()).detail, 'no-main-branch');
    const { given } = lost;
    assert.equal((await createAnalysisBranch({ ...given, project: { ...given.project, folder: () => lost.home } }).read(lost.home, '70')).state, 'no-repository');
  });

  test('after the merge, when its branch is gone, it is read from the main one', async () => {
    const s = await open();
    await s.commit('main', { [PATH]: whole() });
    s.git('push', '-q', 'origin', 'main');
    s.git('fetch', '-q');
    const { state, isMerged, versions } = await s.read();
    assert.deepEqual([state, isMerged, versions.length], ['found', true, 1]);
  });

  test('when a part of the history is not here, nobody knows which version it is', async () => {
    const s = await open();
    const first = await s.save();
    await s.save({ seen: first.commit, text: whole({ risks: 'More.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    const copy = `${s.home}/copy`;
    execFileSync('git', ['clone', '-q', '--depth=1', '--branch', 'analysis/70', `file://${s.remote}`, copy], { stdio: 'ignore' });
    assert.equal((await createAnalysisBranch({ ...s.given, project: { ...s.given.project, folder: () => copy } }).read(copy, '70')).state, 'history-not-read');
  });

  test('under the example nothing is saved and nothing is noted', async () => {
    const s = await open();
    const branch = createAnalysisBranch({ ...s.given, project: { ...s.given.project, changing: () => async () => { throw new Error('example-open'); } } });
    await assert.rejects(branch.save(s.folder, { key: '70' }), { message: 'example-open' });
    await assert.rejects(branch.sent(s.folder, { key: '70' }), { message: 'example-open' });
    assert.deepEqual(s.refs(), []);
  });

  test('the name of who saves is the one that the person gave to git', async () => {
    const [s, nobody] = [await open(), await open({ signed: false })];
    assert.deepEqual(await s.branch.author(s.folder), AUTHOR);
    assert.equal(await nobody.branch.author(nobody.folder), null);
  });

  test('many tasks without an analysis ask git once', async () => {
    const s = await open();
    let asked = 0;
    const branch = createAnalysisBranch(s.given, { startProgram: (...args) => { asked += 1; return runProgram(...args); } });
    await Promise.all(Array.from({ length: 300 }, (_, i) => branch.read(s.folder, String(i + 1000))));
    assert.ok(asked < 12, `${asked} programs`);
  });

  /* ---------------------------------------------------------------- the commands */

  const taskOf = (local) => (local ? taskFrom({ provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' }) : taskFrom());
  async function wired({ local = false, outcome = 'done', ...options } = {}) {
    const s = await open(options);
    const task = taskOf(local);
    const { store } = createMemoryStore();
    const [facts, prepared, told] = [new Map(), [], []];
    const project = { ...s.given.project, need: () => s.folder, seen: () => s.folder };
    const drafts = createDrafts({ dataStore: store, project });
    const writes = {
      prepare: async (change, about) => { prepared.push({ change, about }); return { state: 'ready', preview: { id: 'p', change } }; },
      send: async () => ({ outcome, calls: [{ what: 'commit', after: prepared.at(-1).change.with.commit, outcome }] }),
    };
    const tasks = { store: { read: async (id) => (id === task.id ? task : null) }, drafts, writes, facts: { give: (name, read) => facts.set(name, read), read: async () => ({ taskNow: `sha256:${'0'.repeat(64)}` }) } };
    const all = commands({ ...s.given, project, tasks, delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) }, tell: (name) => told.push(name) });
    const say = (name, more = {}) => all[name]({ id: task.id, ...more });
    const draft = (text, base = null) => drafts.save(task.id, { language: 'en', base, text, typing: null, place: null });
    return { ...s, task, prepared, told, say, draft, drafts, fact: () => facts.get('analysis')(task) };
  }

  test('a draft becomes a version, and then it is no draft any more', async () => {
    const s = await wired();
    assert.equal(await s.fact(), null);
    await assert.rejects(s.say('analysis.save'), { message: 'analysis-no-draft' });
    await s.draft(whole({ questions: '- [ ] And the shop?', risks: '' }));
    assert.deepEqual(await s.say('analysis.save'), { outcome: 'saved', number: 1 });
    assert.equal((await s.drafts.read(s.task.id)).state, 'absent');
    const { version, document, blocking, missing } = await s.fact();
    assert.deepEqual([version, blocking, missing, /^sha256:[a-f0-9]{64}$/.test(document)], [1, 1, ['section:risks'], true]);
    assert.match(s.git('log', '-1', '--format=%B%an', 'analysis/70'), /^Analysis of 70, version 1\n\nTask-Text: sha256:0{64}\n+Marta Riva$/);
    assert.deepEqual(s.told, ['task']);
  });

  test('a draft that cannot be saved stays, and says why', async () => {
    const s = await wired();
    await s.draft(whole());
    await s.say('analysis.save');
    const { commit, text } = await s.read();
    const base = { commit, text };
    const refused = async (words, from = base) => { await s.draft(words, from); const answer = await s.say('analysis.save'); assert.equal((await s.drafts.read(s.task.id)).state, 'found'); return answer; };
    assert.deepEqual(await refused(whole().replace('**C2.** The old time is free again', '**C2.** The customer moves it').replace('**C1.** The customer moves it', '**C1.** Something else')), { outcome: 'refused', reason: 'number-moved', numbers: ['C2'] });
    assert.equal((await refused(whole(), base)).reason, 'same-files');
    assert.equal((await refused(whole({ risks: 'x' }), null)).reason, 'other-version');
    await s.draft('a\u200bb', base);
    await assert.rejects(s.say('analysis.save'), { message: 'analysis-hidden-signs' });
    await s.drafts.save(s.task.id, { language: 'en', base, text: whole({ risks: 'x' }), typing: { field: 'risks:0', text: 'half' }, place: null });
    await assert.rejects(s.say('analysis.save'), { message: 'analysis-still-typing' });
    const nobody = await wired({ signed: false });
    await nobody.draft(whole());
    await assert.rejects(nobody.say('analysis.save'), { message: 'analysis-no-author' });
  });

  test('what nobody can read is never a fact', async () => {
    const s = await wired();
    await s.commit('analysis/70', { [PATH]: whole(), 'docs/tasks/70/analisi.md': whole({}, 'it') });
    await assert.rejects(s.fact(), { message: 'analysis-two-languages' });
    const other = await wired();
    await other.commit('analysis/70', { [PATH]: '\u0000'.repeat(10) + '`'.repeat(3) });
    const fact = await other.fact().catch((error) => error.message);
    assert.ok(fact === 'analysis-unreadable' || fact.missing.length > 11);
  });

  test('the versions go out one by one, each from where the one before it ended', async () => {
    const s = await wired();
    await s.draft(whole());
    await s.say('analysis.save');
    const one = await s.read();
    await s.draft(whole({ risks: 'More.' }), { commit: one.commit, text: one.text });
    await s.say('analysis.save');
    const main = s.git('rev-parse', 'main');
    assert.equal((await s.say('analysis.prepare')).left, 2);
    assert.deepEqual(s.prepared[0], { change: { kind: 'commit', place: 'example/orders', target: 'analysis/70', with: { commit: one.commit, expected: null, base: main }, because: '' }, about: { task: s.task.id } });
    assert.equal((await s.say('analysis.send', { preview: 'p' })).outcome, 'done');
    assert.equal((await s.say('analysis.prepare')).left, 1);
    assert.deepEqual([s.prepared[1].change.with.expected, s.prepared[1].change.with.base], [one.commit, null]);
    await s.say('analysis.send', { preview: 'p' });
    await assert.rejects(s.say('analysis.prepare'), { message: 'analysis-all-sent' });
    assert.equal(s.there().length, 1, 'the stand-in sent nothing, and only the service of the writes could');
  });

  test('a sending that is not certain changes nothing of what is known', async () => {
    const s = await wired({ outcome: 'unknown' });
    await s.draft(whole());
    await s.say('analysis.save');
    await s.say('analysis.prepare');
    await s.say('analysis.send', { preview: 'p' });
    assert.equal((await s.say('analysis.prepare')).left, 1);
  });

  test('the analysis of a task that is only here is never sent, whatever the page asks', async () => {
    for (const platform of [true, false]) {
      const s = await wired({ local: true, platform });
      await s.draft(whole());
      assert.equal((await s.say('analysis.save')).outcome, 'saved');
      const there = s.there();
      await assert.rejects(s.say('analysis.prepare'), { message: 'analysis-stays-here' });
      await assert.rejects(s.say('analysis.send', { preview: 'p' }), { message: 'analysis-stays-here' });
      assert.deepEqual([s.prepared, s.there(), s.refs()], [[], there, ['refs/heads/analysis/LOCAL-t7kq2m']]);
    }
  });
});

test('the time to read it grows with its length, and not faster', () => {
  const time = (size) => {
    const row = `| C1. ${'a '.repeat(20)}| b | c |\n`;
    const text = whole({ proofs: `| A | B | C |\n|---|---|---|\n${row.repeat(size)}`, goal: '## x\n\n- [ ] ?\n\n'.repeat(size) });
    const start = process.cpuUsage();
    assert.equal(read(text).conditions.length, size);
    nextCondition([text]);
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  };
  time(200);
  const best = (size) => Math.min(...Array.from({ length: 5 }, () => time(size)));
  const ratio = best(1600) / best(200);
  assert.ok(ratio < 28, `8 times as long took ${ratio.toFixed(1)} times as much`);
});
