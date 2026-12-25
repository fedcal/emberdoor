/** What the page of the states is answered in the tests that draw it: an invented board with three options. */
export default {
  answers: {
    'taskStates.read': {
      state: 'read', provider: 'github', isFound: false, partly: null, boards: [{ id: 'example/orders/projects/3', name: 'Orders' }], board: { id: 'example/orders/projects/3', name: 'Orders' },
      options: ['Todo', 'In Progress', 'Done'], extra: [], counts: { Todo: 2 }, source: 'proposal', gone: [], disagreements: [], differs: false,
      choice: { map: { 'to-do': 'Todo', 'in-development': 'In Progress', done: 'Done' }, others: {} }, main: { state: 'absent', branch: null },
    },
  },
};
