/** What the page of what happens by itself is answered in the tests that draw it: the group lets a taking go. */
const GROUP = { taking: 'alone-and-tell', analysisReady: 'ask', merged: 'ask', done: 'ask' };
export default {
  answers: {
    'taskRules.read': {
      state: 'found', wasRead: true, branch: 'main', problems: [], group: GROUP, mine: {}, mineRead: true, how: GROUP, stopped: [],
      file: { state: 'read', choice: GROUP }, differs: false,
    },
  },
};
