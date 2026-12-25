/**
 * What the app changes on Jira, as a `PlatformWriter` (interface 2.2). One change is one call here: a state, a person, a comment or a
 * new task. The program of the product reads first, sends once and reads back; this file only asks it and believes nothing more
 * than it proves. Who calls it, src/services/tasks/writes.mjs, has shown the change and has the yes.
 *
 * `not-sent` is said here by itself only when no program was started. One that ended without an answer that can be believed is
 * `unknown`, whatever it printed: it may have sent.
 */
import { randomUUID } from 'node:crypto';
import { isJiraChange, JIRA_KINDS, writtenFrom } from '../../core/tasks/jira-task.mjs';
import { isRunning as isThere } from './program.mjs';

const no = (reason, detail) => ({ state: 'no', reason, ...(detail ? { detail } : {}) });
const failed = ({ reason, detail }) => no(reason, detail);
const CHANGED = no('changed', 'changed-by-another');
/** The words of the app for each kind. */
const WHAT = Object.freeze({ state: 'state', assignee: 'assignees', comment: 'comment', create: 'create' });

/** What is there now and what will be, for each kind: `{ before, after, more? }`, or why it cannot be. Nothing is sent. */
const PLANS = {
  async state({ target, with: { transition, from, to } }, reading) {
    const answer = await reading.transitions(target);
    if (answer.state === 'not-read') return failed(answer);
    const { now, offered } = answer.value;
    if (now === to) return no('already-so');
    if (now !== from) return CHANGED;
    const chosen = offered.find(({ id }) => id === transition);
    if (!chosen) return no('not-allowed', 'not-offered');
    if (chosen.to !== to) return no('changed', 'leads-elsewhere');
    return chosen.needs.length > 0 ? no('not-allowed', 'needs-fields') : { before: from, after: to };
  },
  async assignee({ target, with: { from, to } }, reading) {
    const answer = await reading.read(target);
    if (answer.state === 'not-read') return failed(answer);
    const people = answer.value.fields.assignees.read;
    if (people === null) return no('no-right');
    const now = people[0] ?? null;
    if (now === to) return no('already-so');
    return now === from ? { before: from, after: to } : CHANGED;
  },
  comment: async ({ with: { text } }) => ({ before: null, after: text }),
  async create({ place, with: { type, title, text } }, reading) {
    const answer = await reading.types(place);
    if (answer.state === 'not-read') return failed(answer);
    const kind = answer.value.find(({ id }) => id === type);
    if (!kind) return no('not-allowed', 'no-kind');
    return { before: null, after: title, more: [{ name: 'kind', value: kind.name }, ...(text === '' ? [] : [{ name: 'text', value: text }])] };
  },
};

/** Jira says people by a number that nobody reads. The only name that this app is told is that of the account which writes. */
const shownTo = ({ accountId, name }) => (value) => (value === accountId ? name : value);

function createPlan(reading) {
  return async function plan({ change, done }) {
    if (!isJiraChange(change)) return no('not-allowed', 'bad-change');
    if (done.length > 0) return no('already-so');
    const rights = await reading.abilities(change.place);
    if (rights.state === 'not-read') return failed(rights);
    const { account: { accountId }, name, can } = rights.value;
    if (can[change.kind] === false) return no('no-right');
    const { state, before, after, more, ...why } = await PLANS[change.kind](change, reading);
    if (state === 'no') return { state, ...why };
    const account = { accountId, name };
    const shown = change.kind === 'assignee' ? shownTo(account) : (value) => value;
    return { state: 'ready', account, calls: [{ what: WHAT[change.kind], before: shown(before), after: shown(after), ...(more ? { more } : {}) }] };
  };
}

export function createJiraWrites({ tool, reading, isRunning = isThere }) {
  /** One run of the program. `never` is what it means that no program was started. */
  async function ask(name, { change, writeId, account, sentAt }, never, started) {
    const { because, ...sent } = change;
    const question = { do: name, change: sent, accountId: account.accountId, writeId, sentAt };
    const { answer, failure, code } = await tool.ask(change.place.split('/')[0], question, started ? { started, isWrite: true } : {});
    if (failure) return { outcome: never, reason: failure.reason, ...(failure.detail ? { detail: failure.detail } : {}) };
    // An input that it refuses is one with which it did nothing, but of an earlier attempt that says nothing.
    if (answer?.state === 'not-read' && answer.detail === 'bad-input' && code === 2) return { outcome: never, reason: 'not-allowed', detail: 'bad-change' };
    const told = writtenFrom(answer, code, { change, account });
    if (!told) return { outcome: 'unknown', reason: 'no-network', detail: 'no-answer' };
    const shown = change.kind === 'assignee' ? shownTo(account) : (value) => value;
    return { ...told, ...('before' in told ? { before: shown(told.before) } : {}), ...('readBack' in told ? { readBack: shown(told.readBack) } : {}) };
  }
  return Object.freeze({
    provider: 'jira',
    kinds: JIRA_KINDS,
    newId: () => `w-${randomUUID()}`,
    isRunning,
    plan: createPlan(reading),
    write: (job, started) => ask('write', job, job.sentAt === null ? 'not-sent' : 'unknown', started),
    look: (job) => ask('look', job, 'unknown'),
  });
}
