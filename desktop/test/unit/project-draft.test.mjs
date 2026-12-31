/** The idea and the people of a project: kept by the app after a yes, never in the project, with no way to reach anybody. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commands } from '../../src/parts/projectDraft/computer.mjs';
import { DRAFT_FORMAT, IDEA_MAX, problemsOf } from '../../src/core/project-draft.mjs';
import { createMemoryStore } from '../memory-store.mjs';

function setup({ yes = true } = {}) {
  const asked = [];
  const { store } = createMemoryStore();
  const made = commands({
    project: { seen: (request) => request.project }, dataStore: store,
    askToConfirm: async (question) => { asked.push(question); return yes; },
  });
  const save = (draft) => made['projectDraft.save']({ project: '/p', draft });
  return { asked, store, save, open: () => made['projectDraft.open']({ project: '/p' }) };
}

test('nothing is kept before the person has seen all of it and said yes', async () => {
  const no = setup({ yes: false });
  assert.deepEqual(await no.save({ idea: 'A shop', people: 'Ada' }), { outcome: 'cancelled' });
  assert.deepEqual([await no.open(), await no.store.list('project-drafts')], [{ idea: '', people: '' }, []]);
  const yes = setup();
  assert.equal((await yes.save({ idea: ' A shop ', people: 'Ada\n\n Bo ' })).outcome, 'saved');
  assert.deepEqual(yes.asked[0].lines.slice(0, 2), [['confirm.draft.idea', { idea: 'A shop' }], ['confirm.draft.people', { people: 'Ada, Bo' }]]);
  assert.deepEqual(await yes.open(), { idea: 'A shop', people: 'Ada\nBo' });
  assert.equal((await yes.store.list('project-drafts'))[0].value.schema, DRAFT_FORMAT);
  assert.equal((await yes.save({ idea: 'A shop', people: 'Ada\nBo' })).outcome, 'nothing');
  assert.equal((await yes.save({ idea: '', people: '' })).outcome, 'removed');
  assert.deepEqual(await yes.store.list('project-drafts'), [], 'no document stays, and so no path of the folder');
  assert.deepEqual(await yes.open(), { idea: '', people: '' });
});

test('a credential, a way to reach somebody and a text too long are not taken, and nothing is asked', async () => {
  const s = setup();
  const token = ['ghp', 'Abcd1234Abcd1234Abcd1234Abcd1234Abcd'].join('_');
  for (const [draft, found] of [
    [{ idea: token, people: '' }, [['idea', 'secret']]],
    [{ idea: '', people: 'Ada ada@example.com' }, [['people', 'contact']]],
    [{ idea: '', people: 'Bo +39 333 1234567' }, [['people', 'contact']]],
    [{ idea: 'x'.repeat(IDEA_MAX + 1), people: '' }, [['idea', 'long']]],
  ]) {
    const answer = await s.save(draft);
    assert.deepEqual([answer.outcome, answer.problems.map(({ field, code }) => [field, code])], ['wrong', found]);
  }
  assert.deepEqual([s.asked, problemsOf({ idea: 'Version 2 for 2027', people: 'Jean-Luc O’Neil' })], [[], []]);
  await assert.rejects(s.save({ idea: 1 }), /not-written/);
});
