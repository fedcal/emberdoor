/** The page of a new task with a real session and invented answers, for the tests of what the window does and of what it draws. */
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { localTask } from '../../src/core/tasks/create.mjs';
import { EVERY_PART } from '../../src/parts/index.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { taskFrom } from './platform.mjs';

export const [WAYS] = ANSWERS['taskCreate.ways'].ways;
/** What the project has: each of these, or nothing. */
export const only = (...ways) => ({ 'taskCreate.ways': { ways } });
export const JIRA = { provider: 'jira', place: 'example.atlassian.net/PRE', state: 'ok', kinds: { state: 'read', isNeeded: true, all: [{ id: '10001', name: 'Story' }, { id: '10002', name: 'Bug' }] }, boards: null, people: { state: 'later' } };
export const AT = '2026-12-25T10:41:00Z';
export const PROJECT = '/work/orders';
export const DRAFT = { title: 'Mark who did not come', text: 'On paper.', first: 'The day shows it', second: '' };
export const MINE = localTask('LOCAL-t7kq4m', { ...DRAFT, second: 'It can be searched' });
export const THERE = taskFrom({ title: 'Too large' });
export const call = (what, after, outcome = 'done', more = {}) => ({ what, before: null, after, outcome, ...more });
export const planned = (title) => [{ what: 'issue', before: null, after: title, more: [{ name: 'text', value: 'Whole text\n\n- [ ] The day shows it' }] }, { what: 'project', before: null, after: 'Orders' }, { what: 'status', before: null, after: 'To do' }];
export const ready = (key = 'LOCAL-t22222', title = DRAFT.title, more = {}) => ({ state: 'ready', id: `local:#${key}`, key, provider: 'github', preview: { id: `p-${key}`, writeId: `w-${key}`, account: 'maria', calls: planned(title), done: 0, ...more } });
export const sent = (outcome, calls, more = {}) => ({ result: { writeId: 'w-1', outcome, account: 'maria', at: AT, by: 'press', calls }, placed: null, ...more });
export const DONE = sent('done', [call('issue', DRAFT.title, 'done', { made: '74' }), call('project', 'Orders'), call('status', 'To do')], { placed: { id: 'github:example/orders#74', key: '74' } });
export const PARTLY = sent('partly', [call('issue', DRAFT.title, 'done', { made: '74' }), call('project', 'Orders'), call('status', 'To do', 'refused', { reason: 'not-allowed', detail: 'no-status' })], { placed: DONE.placed });
export const UNKNOWN = sent('unknown', [call('issue', DRAFT.title, 'unknown', { reason: 'no-network', detail: 'no-answer', candidates: ['81'] })]);
/** GitHub made it, and GitHub has it without the type. */
export const MADE = sent('unknown', [call('issue', DRAFT.title, 'unknown', { made: '74', readBack: DRAFT.title, reason: 'changed', detail: 'kind-differs' }), call('project', 'Orders', 'not-sent'), call('status', 'To do', 'not-sent')], { placed: DONE.placed });
/** Whether it is on the board is not known. */
export const HALF_KNOWN = sent('partly', [call('issue', DRAFT.title, 'done', { made: '74' }), call('project', 'Orders', 'unknown', { reason: 'no-network', detail: 'no-answer' }), call('status', 'To do', 'not-sent')], { placed: DONE.placed });
export const ALREADY = { state: 'no', reason: 'not-allowed', detail: 'made-already', already: '74', provider: 'github', placed: DONE.placed };
export const NOTHING = (outcome, more = {}) => sent(outcome, [call('issue', DRAFT.title, outcome === 'cancelled' ? 'not-sent' : 'refused', more)]);

export async function open(answers = {}, language = 'en', begin = (session) => session.beginTask()) {
  const asked = [];
  const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: PROJECT }, ...ANSWERS, ...answers };
  const ask = async (command, input) => {
    asked.push([command, input]);
    const given = replies[command];
    const reply = Array.isArray(given) ? given.shift() : typeof given === 'function' ? given(input) : given;
    return reply?.error ? { ok: false, error: reply.error } : { ok: true, data: command === 'settings.change' ? input : reply };
  };
  const session = createSession({ ask, parts: EVERY_PART });
  await session.start();
  await session.chooseProject();
  begin(session);
  await session.show('taskCreate');
  return { session, ask, given: (command) => asked.filter(([name]) => name === command).map(([, input]) => input), view: () => session.getState().taskCreate, said: () => session.getState().status?.key };
}
export const typed = (session) => Object.entries(DRAFT).forEach(([name, value]) => session.typeCreate(name, value));
/** The page after a new task was sent and `answer` came. */
export async function after1(answer, language) {
  const one = await open({ 'taskCreate.prepare': ready(), 'taskCreate.send': answer }, language);
  typed(one.session);
  await one.session.previewCreate();
  await one.session.sendCreate();
  return one;
}
