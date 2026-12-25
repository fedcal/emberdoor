/** What the panel of the merge is answered in the tests that draw it: one invented pull request with nothing in the way. */
const row = (what, after, before = '') => ({ what, before, after });

export default {
  answers: {
    'taskMerge.read': {
      state: 'read', number: 118, title: 'Invented', head: 'c'.repeat(40), source: '70', base: 'develop', targets: ['develop'], mainBranch: 'main', deletes: false, local: 'found', blocker: null, conflicting: null, held: null,
      preview: { id: 'w-1', account: 'octocat', rows: [row('merge', 'merged', 'open'), row('commit', 'c'.repeat(40)), row('base', 'develop'), row('source', '70'), row('way', 'merge')] },
    },
  },
};
