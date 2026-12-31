/** The service of the approvals with a branch, a platform and a dialog in memory. The facts, the step and the rules are the real ones. */
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { readAnalysis, touchesTable } from '../../src/core/tasks/analysis.mjs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { createApprovals } from '../../src/services/tasks/approvals.mjs';
import { createFacts } from '../../src/services/tasks/facts.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { whole } from './analysis-text.mjs';
import { taskFrom } from './platform.mjs';

export const MARTA = { provider: 'github', accountId: '9919' };
export const LUCA = { provider: 'github', accountId: '583231' };
const LUCAS = '583231+luca@users.noreply.github.com';
export const NOW = '2026-12-25T10:00:00Z';
const digest = createDigest();
/** A part with only the table is an empty part. */
export const withTable = (touches) => `Something.\n\n${touchesTable(touches)}`;
const rulesText = (approvers, members) => JSON.stringify({ schema: 'task-rules.v1', members, approvers: { analysis: approvers } });
const id = (n) => String(n).padStart(40, '0');

const latest = (world) => world.versions.at(-1);

/** The one path for writing, which answers what the test wants. */
const writesOf = (world) => ({
  prepare: async (change) => ({ state: 'ready', preview: { id: change.with.commit, change } }),
  send: async (commit) => {
    if (world.breaks) throw new Error('broken');
    if (world.outcome === 'unknown') world.open = [{ writeId: 'w', task: world.task.id, kind: 'commit', commit }];
    return { outcome: world.outcome, calls: [{ outcome: world.outcome, after: commit, ...(world.outcome === 'refused' ? { reason: 'changed', detail: 'branch-moved' } : {}) }] };
  },
  look: async () => { const [{ commit }] = world.open; if (world.looked !== 'unknown') world.open = []; return { outcome: world.looked, calls: [{ after: commit }] }; },
  open: async () => ({ state: 'ok', writes: world.open.map((one) => ({ ...one, calls: [{ after: one.commit }] })) }),
});

/** The task as its own platform has it. The other one is never asked. */
const readBy = (world, provider) => async () => {
  if (world.task.source.provider !== provider) throw new Error(`${provider} is not asked`);
  return world.answer ?? (world.platformTask ? { state: 'ok', value: world.platformTask } : { state: 'not-read', reason: 'no-network' });
};

/** The ports of the service. The platform has the branch when the task is of one. */
function portsOf(world, { store, isLocal }) {
  const listed = (files) => files.map((one, i) => ({ number: i + 1, name: `${i + 1}.json`, text: one }));
  const project = { need: () => '/work/orders', folder: () => '/work/orders', changing: (act) => act };
  return {
    project, digest, dataStore: store, runOf: () => { if (world.run === 'unread') throw new Error('unread'); return null; }, now: () => world.now,
    delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) },
    githubRead: { abilities: async () => (world.me ? { state: 'ok', value: { account: world.me } } : { state: 'not-read', reason: 'no-network' }), read: readBy(world, 'github') },
    jiraProgram: { read: readBy(world, 'jira') },
    mainBranchFile: { read: async () => { world.fetched += 1; return world.rules; } },
    analysisBranch: {
      read: async () => ({ state: 'found', language: 'en', path: 'docs/tasks/70/analysis.md', commit: latest(world).commit, text: latest(world).text, document: digest.sha256(latest(world).text), versions: world.versions, relation: world.relation, isMerged: world.isMerged, unsent: world.unsent, there: isLocal ? null : id(9), start: id(8) }),
      author: async () => world.author(),
      sent: async (_, { commit }) => { if (world.isNoted === false) throw new Error('not noted'); world.sent.push(commit); world.there = [...world.here]; },
    },
    approvalFiles: {
      read: async () => ({ state: 'ok', there: listed(world.there), here: listed(world.here) }),
      write: async (_, { make, takeAway }) => {
        if (takeAway) { const isLast = takeAway === id(20 + world.here.length); if (isLast) world.here = world.here.slice(0, -1); return isLast; }
        const before = [...world.here];
        world.here = [...world.here, make(world.here.length + 1)];
        return { ok: true, commit: id(20 + world.here.length), number: world.here.length, undo: async () => { world.here = before; return true; } };
      },
    },
    askToConfirm: async (dialog) => { world.dialogs.push(dialog); world.onAsk(); return world.agreed; },
  };
}

/** Marta may answer; Luca wrote the analysis. */
export function approvalsWorld({ task = taskFrom(), approvers = [MARTA], members = [LUCA], writer = LUCAS, text = whole({ changes: withTable({}) }), store = createMemoryStore().store, unread = {} } = {}) {
  const isLocal = task.source.provider === 'local';
  const world = {
    task, store, now: new Date(NOW), agreed: true, dialogs: [], me: MARTA, rules: { state: 'read', branch: 'main', commit: id(1), text: rulesText(approvers, members) },
    versions: [{ number: 1, commit: id(1), by: 'Luca', email: writer, at: NOW, text }], there: [], here: [], unsent: [], relation: 'same', isMerged: false,
    outcome: 'done', looked: 'unknown', open: [], sent: [], fetched: 0, platformTask: task, onAsk: () => {}, delivery: null, author: () => ({ name: 'Marta Riva', email: 'marta@example.invalid' }), isNoted: true, ...unread,
  };
  const ports = portsOf(world, { store, isLocal });
  const writes = writesOf(world);
  let service = null;
  const tasks = { store: { read: async () => task }, writes };
  tasks.facts = createFacts({ ...ports, tasks, approvalsOf: (one) => service.of(one) });
  tasks.facts.give('analysis', async () => { const { open, missing } = readAnalysis(latest(world).text, { language: 'en' }); return { version: world.versions.length, document: digest.sha256(latest(world).text), blocking: open.length, missing }; });
  tasks.facts.give('delivery', async () => { if (world.delivery === 'unread') throw new Error('unread'); return world.delivery && { state: world.delivery, since: NOW }; });
  tasks.facts.give('me', async () => world.me);
  /** The app starts again: what is on the disk stays. */
  const restart = () => { service = createApprovals({ ...ports, tasks }); return service; };
  restart();
  const look = () => service.look(task);
  return Object.assign(world, {
    restart, look, services: () => ({ ...tasks, approvals: service }), facts: () => tasks.facts.read(task.id), step: async () => stepOf(await tasks.facts.read(task.id)),
    approve: async (more = {}) => { const { version, document, taskNow } = await look(); return service.approve(task, { version, document, taskNow, ...more }); },
    withdraw: (reason = 'I read it wrong') => service.withdraw(task, { reason }), finish: () => service.finish(task), drop: () => service.drop(task), of: () => service.of(task),
    add: (more, version = 1) => { const { text: words } = world.versions[version - 1]; const file = JSON.stringify({ schema: 'approval.v1', subject: { kind: 'analysis', id: task.key, version, document: digest.sha256(words), task: digest.sha256(JSON.stringify([task.fields.title.read, task.fields.text.read, []])) }, answer: 'yes', by: MARTA, ownWork: false, at: NOW, enforcement: 'stated', ...more }); world.there = [...world.there, file]; world.here = [...world.there]; },
    save: (words) => { const number = world.versions.length + 1; world.versions = [...world.versions, { number, commit: id(number), by: 'Luca', email: LUCAS, at: NOW, text: words }]; },
  });
}
