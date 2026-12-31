/** What the panel for stopping, going back and opening again is answered in the tests that draw it: an invented task that is being developed. */
export default {
  answers: {
    'taskBack.read': {
      state: 'read', step: 'in-development', unsure: null, version: 2, half: null,
      can: [{ way: 'pause', from: 'In Progress', to: 'Blocked' }, { way: 'analysis' }, { way: 'cancel', from: 'In Progress', to: 'Dropped' }],
      cannot: [{ way: 'previous', why: 'not-merged' }, { way: 'revert', why: 'not-merged' }],
    },
    'taskBack.prepare': { state: 'ready', way: 'pause', account: 'octocat', rows: [{ what: 'status', before: 'In Progress', after: 'Blocked' }, { what: 'comment', before: '', after: 'We wait for the customer' }] },
    'taskBack.send': { outcome: 'done', done: ['state', 'comment'], left: [] },
    'taskBack.leave': {},
  },
};
