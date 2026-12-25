/** What a new task is answered in the tests that draw it: an invented repository with one board, two types and two people. */
export default {
  answers: {
    'taskCreate.ways': { ways: [{ provider: 'github', state: 'ok', place: 'example/orders', kinds: { state: 'read', names: ['Bug', 'Feature'] }, boards: { state: 'read', isWhole: true, all: [{ id: 'PVT_1', title: 'Orders', statuses: ['To do', 'Done'], can: true, isOwn: true }] }, people: { state: 'read', isWhole: true, all: [{ id: '11', name: 'anna' }, { id: '12', name: 'bianca' }] } }] },
    'taskCreate.open': { state: 'ok', writes: [], placed: [] },
    'taskCreate.task': { task: null, papers: null },
  },
};
