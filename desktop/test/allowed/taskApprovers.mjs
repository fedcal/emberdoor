/** What the page of who approves is answered in the tests that draw it: two invented people and no file yet. */
export default {
  answers: {
    'taskApprovers.read': {
      state: 'read', folder: '.emberdoor', exists: false, behind: false, others: 0, otherApprovers: 0, people: { state: 'read', reason: null, isWhole: true },
      rows: [{ id: '1001', login: 'marta-riva', name: 'Marta Riva', me: false, listed: true }, { id: '1002', login: 'luca-conti', name: null, me: true, listed: true }],
      chosen: { members: [], approvers: [] }, main: { state: 'absent', branch: 'main', says: null }, trial: { state: 'read', people: [{ provider: 'github', id: '1001' }] },
    },
  },
};
