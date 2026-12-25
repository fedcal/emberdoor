/** What the list of the tasks is answered in the tests that draw it. The tasks are invented. */
const row = (key, more) => ({
  id: `github:example/orders#${key}`, key, provider: 'github', title: `Task ${key}`, place: 'to-do', native: null, waitsFor: 'me',
  why: ['task.why.planned', {}], mine: false, others: [], names: {}, toSend: false, readAt: '2026-12-25T08:00:00Z', ...more,
});

export default {
  answers: {
    'tasks.read': {
      rows: [
        row('70', { title: 'Export the bookings of a month', place: 'analysis-ready', why: ['task.why.to-approve', {}], mine: true }),
        row('LOCAL-t7kq4m', { id: 'local:#LOCAL-t7kq4m', provider: 'local', title: 'Ask the shops for their hours in August', mine: true, readAt: null }),
        row('47', { place: 'in-development', waitsFor: 'engine', why: ['task.why.agents', {}], mine: true, toSend: true }),
        row('52', { place: 'not-recognised', native: 'Boh', waitsFor: 'not-known', why: ['task.why.unmapped', { state: 'Boh' }], others: null, title: null }),
        row('PRE-36', { id: 'jira:example.atlassian.net/PRE#PRE-36', provider: 'jira', place: 'done', waitsFor: 'nobody', why: ['task.why.delivered', {}], others: ['5b10a2844c20165700ede21g'], names: { '5b10a2844c20165700ede21g': 'Marta Riva' }, readAt: '2026-12-24T17:02:00Z' }),
      ],
      broken: [{ key: 'LOCAL-t22222', newer: false }, { key: '99', newer: true }], whole: true,
    },
    'tasks.former': { folder: '/work/orders-before', sign: 'disk', count: 3, local: 2, own: 1, both: 1 },
    'tasks.bring': { outcome: 'cancelled' },
    'tasks.refuse': { outcome: 'cancelled' },
    'tasks.create': { key: 'LOCAL-t33333' },
  },
};
