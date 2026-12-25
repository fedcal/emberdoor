/** The two pages as a person reads them: every text is there, in both languages. Needs the switch `engine`. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTeamRules, changeTeam, checkTeam, proposeTeam } from '../../../plugins/emberdoor-core/lib/task-team.mjs';
import { viewOf } from '../../src/core/engine/team.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { ON, PARTS } from '../../src/parts/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

const OFF = ON.engine ? false : 'the switch engine is off';
const rules = loadTeamRules();
const installed = Object.entries(rules.departments).map(([plugin, agents]) => ({ plugin, enabled: true, agents }));

function viewFor(touches) {
  const proposal = proposeTeam({ touches }, { rules, installed });
  const team = changeTeam(proposal).team;
  const check = { ...checkTeam(proposal, team.map(({ id }) => id), []), refused: [] };
  return viewOf({ answer: { proposal, change: null, check }, saved: { state: 'absent', saved: null }, analysis: 'x' });
}

let bundled;
before(async () => { if (ON.engine) bundled = await bundleScreens(); });
after(() => bundled?.remove());

async function page(id, language, state) {
  const ask = async (command) => (command === 'app.state'
    ? { ok: true, data: { settings: defaultPreferences(language), person: 'maria', version: '0.0.0', project: null } }
    : { ok: false, error: 'unexpected' });
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.show(id);
  const shown = { ...session, getState: () => ({ ...session.getState(), ...state }) };
  return bundled.drawing.draw(shown, ask);
}

test('the team and the departments have every text, in both languages', { skip: OFF }, async () => {
  const views = [viewFor({ code: { answer: 'yes', point: 'C1', kinds: ['go'] } }), viewFor({})];
  const open = { project: { path: '/p', name: 'p' }, task: { id: 't', state: 'reading' } };
  const departments = { view: { departments: proposeTeam({ touches: {} }, { rules, installed }).departments } };
  for (const language of ['en', 'it']) {
    const drawn = [
      ...await Promise.all(views.map((view) => page('team', language, { ...open, team: { id: 't', view, refused: 'no-account' } }))),
      await page('team', language, { ...open, team: { id: 't', view: { state: 'failed', error: 'other' } } }),
      await page('departments', language, { departments }),
    ];
    for (const markup of drawn) {
      assert.deepEqual(textsOutsideText(markup), []);
      assert.doesNotMatch(markup.replace(/<[^>]*>/g, ' '), /\b(?:team|departments)\.[a-z][\w-]*/, 'a text is missing');
    }
  }
});
