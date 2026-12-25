/** What the panel of "I work on this" is answered in the tests that draw it: an invented task with two changes. */
export default {
  answers: {
    'taskTake.read': {
      state: 'ready', holders: [], rows: [{ what: 'assignees', before: '', after: 'octocat' }, { what: 'status', before: 'Todo', after: 'In Progress' }],
      open: [], limit: null, limitRead: true, over: false, account: 'octocat',
    },
  },
};
