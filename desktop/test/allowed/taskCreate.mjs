/** What a new task is answered in the tests that draw it: an invented repository with one board and two types. */
export default {
  answers: {
    'taskCreate.ways': { state: 'ok', place: 'example/orders', kinds: { state: 'read', names: ['Bug', 'Feature'] }, boards: { state: 'read', isWhole: true, all: [{ id: 'PVT_1', title: 'Orders', statuses: ['To do', 'Done'], can: true }] } },
    'taskCreate.open': { state: 'ok', writes: [], placed: [] },
    'taskCreate.task': { task: null, papers: null },
  },
};
