/** What the page of a task is answered in the tests that draw it: the task of docs/requirements/app-tasks-interfaces.md, with the step of its example. */
export default {
  answers: {
    'task.read': {
      task: {
        id: 'github:example/orders#70', key: '70',
        source: { provider: 'github', place: 'example/orders', sourceId: '70', projectItem: null, url: 'https://github.com/example/orders/issues/70' },
        fields: { title: { read: 'Export the bookings of a month' }, text: { read: 'The front desk copies them by hand.' }, state: { read: 'In Progress' }, assignees: { read: ['583231'] } },
        comments: [], unread: [], readAt: '2026-12-25T08:00:00Z',
      },
      step: { step: 'analysis-ready', at: 'analysis-ready', waitsFor: 'me', action: 'analysisApproval', missing: [], why: ['task.why.lapsed', { version: 2 }], lapsed: 'task-changed', notValid: 0 },
      unread: [],
    },
  },
};
