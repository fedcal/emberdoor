/** What the window sends when a choice about the team is pressed, and what it says when the version was another. No screen is drawn. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import team from '../../src/parts/team/part.mjs';

const VIEW = { state: 'proposed', stage: 'assigned', seen: { tip: 'a'.repeat(40), analysis: `sha256:${'a'.repeat(64)}` } };
const LATER = { ...VIEW, seen: { ...VIEW.seen, tip: 'b'.repeat(40) } };

async function open(answer) {
  const sent = [];
  const views = [VIEW, LATER];
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences('en'), person: 'marta', version: '1', project: { name: 'orders', path: '/p' } } };
    if (command === 'team.read') return { ok: true, data: views.length > 1 ? views.shift() : views[0] };
    sent.push(input);
    return { ok: true, data: answer };
  };
  const session = createSession({ ask, parts: [definePart({ id: 'app', commands: ['app.state'], state: { task: { id: 't' } } }), team] });
  await session.start();
  await session.readTeam();
  return { session, sent };
}

test('a press sends the version that is on the page', async () => {
  const { session, sent } = await open({ outcome: 'saved' });
  await session.changeTeam({ act: 'confirm' });
  assert.deepEqual(sent, [{ project: '/p', id: 't', seen: VIEW.seen, act: 'confirm' }]);
  await session.changeTeam({ act: 'reset' });
  assert.deepEqual(sent[1].seen, LATER.seen, 'after a write it is the version that was read again');
});

test('when the version is another nothing is said to be written, the reason stays, and the page shows what is there now', async () => {
  const { session } = await open({ outcome: 'refused', reason: 'branch-moved' });
  await session.changeTeam({ act: 'confirm' });
  const { team: shown, status } = session.getState();
  assert.equal(status.key, 'team.not-saved');
  assert.deepEqual([shown.refused, shown.view.seen], ['branch-moved', LATER.seen]);
});

test('a choice that is on the branch and not in the history says both', async () => {
  const { session } = await open({ outcome: 'saved', isInHistory: false });
  await session.changeTeam({ act: 'confirm' });
  assert.deepEqual([session.getState().status.key, session.getState().team.refused], ['team.saved.no-history', null]);
});
