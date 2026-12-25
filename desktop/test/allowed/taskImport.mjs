/** What importing is answered in the tests that draw it: an invented repository with one board. */
export default {
  answers: {
    'taskImport.ways': { state: 'read', repository: 'example/orders', at: '2026-12-25T08:00:00Z', reason: null, last: null, failure: null, places: [{ id: 'example/orders', name: 'example/orders', kind: 'issues', provider: 'github', at: '2026-12-25T08:00:00Z' }, { id: 'example/orders/projects/3', name: 'Orders', kind: 'project', provider: 'github', at: '2026-12-25T08:00:00Z' }] },
    'taskImport.state': { running: false, read: 0 },
  },
};
