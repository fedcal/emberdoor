/** The two pages as a person reads them: every text is there, in both languages. Needs the switch `engine`. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTeamRules, changeTeam, checkTeam, proposeTeam } from '../../../plugins/emberdoor-core/lib/task-team.mjs';
import { viewOf } from '../../src/core/engine/team.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { ON, PARTS } from '../../src/parts/index.mjs';
import { bundleScreens, textsOutsideText } from '../native/bundle.mjs';

/** As the computer's side gives it: the view, and where the task is. */
const staged = (view, stage) => ({ choices: [], ...view, stage, analysisTeam: [{ id: 'emberdoor-core:context-broker', available: 'yes' }] });
const OFF = ON.engine ? false : 'the switch engine is off';
const rules = loadTeamRules();
const installed = Object.entries(rules.departments).map(([plugin, agents]) => ({ plugin, enabled: true, agents }));

function viewFor(touches) {
  const proposal = proposeTeam({ touches }, { rules, installed });
  const team = changeTeam(proposal).team;
  const check = { ...checkTeam(proposal, team.map(({ id }) => id), []), refused: [] };
  return viewOf({ answer: { proposal, change: null, check }, saved: { state: 'absent', saved: null }, analysis: 'x', touches });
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

test('the team is changed only while assigned, and each worker has a title with the id beside it', { skip: OFF }, async () => {
  const open = { project: { path: '/p', name: 'p' }, task: { id: 't', state: 'reading' } };
  const view = viewFor({ code: { answer: 'yes', point: 'C1', kinds: ['go'] }, documents: { answer: 'yes', point: 'C1' } });
  const [changing, reading] = await Promise.all(['assigned', 'after'].map((stage) => page('team', 'en', { ...open, team: { id: 't', view: staged(view, stage) } })));
  for (const markup of [changing, reading]) {
    assert.match(markup, /Who writes the documents/);
    assert.match(markup, /emberdoor-research:technical-writer/);
    assert.match(markup, /Who writes an analysis/);
    assert.match(markup, /Who looks for the context/);
  }
  assert.match(changing, /team-remove-emberdoor-research:technical-writer/);
  assert.match(changing, /Choose another agent/);
  assert.doesNotMatch(reading, /team-remove-|Choose another agent|>Add</);
  assert.match(reading, /The work has already started/);
});

test('the page says the order, when each works, how many use the plan, and which department was not called and why', { skip: OFF }, async () => {
  const open = { project: { path: '/p', name: 'p' }, task: { id: 't', state: 'reading' } };
  const no = { answer: 'no', point: 'C1' };
  const touches = { ...Object.fromEntries(Object.keys(rules.areas).map((area) => [area, no])), code: { answer: 'yes', point: 'C1', kinds: ['python'] }, documents: { answer: 'yes', point: 'C1' } };
  const drawn = async (view) => (await page('team', 'en', { ...open, team: { id: 't', view: staged(view, 'assigned') } })).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const text = await drawn(viewFor(touches));
  assert.match(text, /The order 1\. First: Python developer 2\. Then, together: Python developer, Who writes the documents 3\. /);
  assert.match(text, /Works at step 1 and 2 of the order\./);
  assert.match(text, new RegExp(`${viewFor(touches).rows.length} workers use your Claude plan`));
  assert.match(text, /Not called, and why/);
  const who = { agent: 'emberdoor-dev:python-engineer', change: 'stands-in', kind: 'go', at: '2026-12-25T10:00:00Z', by: { account: '583231', name: null, isMe: false } };
  const go = viewFor({ ...touches, code: { answer: 'yes', point: 'C1', kinds: ['go'] } });
  const standing = { ...go, gaps: [], choices: [who], rows: [{ ...viewFor(touches).rows.find(({ id }) => id === who.agent), by: 'person', standsIn: [{ kind: 'go', specialist: 'no' }] }] };
  assert.match(await drawn(standing), /Not the specialist of go\. .*Chosen by account 583231, Dec 25, 2026/);
  assert.match(await drawn(go), /Who writes the code is not in the order yet/);
  assert.match(await drawn(viewFor({})), /No team can be proposed.* Open the task/);
});

test('with a team file that cannot be read the page offers the proposal, and says of which other task the file is', { skip: OFF }, async () => {
  const open = { project: { path: '/p', name: 'p' }, task: { id: 't', state: 'reading' } };
  const view = { ...viewFor({ code: { answer: 'yes', point: 'C1', kinds: ['go'] } }), isUnreadable: true, otherTask: null };
  const drawn = async (one, language = 'en') => page('team', language, { ...open, team: { id: 't', view: one } });
  assert.match(await drawn(staged(view, 'assigned')), /id="team-reset"/);
  assert.doesNotMatch(await drawn(staged(view, 'after')), /id="team-reset"/);
  const link = await drawn(staged({ ...view, fault: 'no-file' }, 'assigned'));
  assert.match(link, /A link or a folder is in the place/);
  assert.doesNotMatch(link, /id="team-reset"/, 'a button that could only fail is not there');
  assert.match(await drawn(staged({ ...view, fault: 'newer' }, 'assigned')), /newer format/);
  for (const [language, says] of [['en', /says that it is of another task, PRE-71/], ['it', /dice di essere di un’altra attività, PRE-71/]]) assert.match(await drawn(staged({ ...view, fault: 'other-task', otherTask: 'PRE-71' }, 'assigned'), language), says);
});

test('the team and the departments have every text, in both languages', { skip: OFF }, async () => {
  const views = [viewFor({ code: { answer: 'yes', point: 'C1', kinds: ['go'] } }), viewFor({})];
  const open = { project: { path: '/p', name: 'p' }, task: { id: 't', state: 'reading' } };
  const departments = { view: { departments: proposeTeam({ touches: {} }, { rules, installed }).departments } };
  for (const language of ['en', 'it']) {
    const drawn = [
      ...await Promise.all(views.map((view) => page('team', language, { ...open, team: { id: 't', view: staged(view, 'assigned'), refused: 'no-account' } }))),
      await page('team', language, { ...open, team: { id: 't', view: { state: 'before', stage: 'before', analysisTeam: null } } }),
      await page('team', language, { ...open, team: { id: 't', view: { state: 'failed', error: 'other' } } }),
      await page('departments', language, { departments }),
    ];
    for (const markup of drawn) {
      assert.deepEqual(textsOutsideText(markup), []);
      assert.doesNotMatch(markup.replace(/<[^>]*>/g, ' '), /\b(?:team|departments)\.[a-z][\w-]*/, 'a text is missing');
    }
  }
});

test('a planned department has no date and no button, and Claude Code that does not answer is "not known", never off', { skip: OFF }, async () => {
  const rows = proposeTeam({ touches: {} }, { rules, installed }).departments;
  const real = rows.find((one) => one.department.endsWith('-quality'));
  for (const [language, soon, unknown, off] of [['en', /No date\./, /Not known/, /Switched off/], ['it', /Nessuna data\.|Senza data\./, /Non noto/, /Spento/]]) {
    const planned = await page('departments', language, { departments: { view: { departments: [{ ...real, status: 'planned', agents: [], room: null }] } } });
    assert.match(planned, soon);
    assert.doesNotMatch(planned, /departments-switch-|20[2-9][0-9]/);
    const silent = await page('departments', language, { departments: { view: { departments: [{ ...real, state: 'not-known', room: null }] } } });
    assert.match(silent, unknown);
    assert.doesNotMatch(silent, off);
  }
});
