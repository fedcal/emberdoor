/** What reading a task again is answered in the tests that draw every page: an invented task that both sides changed. */
const seen = `sha256:${'0'.repeat(64)}`;
export default {
  answers: {
    'taskSync.state': {
      state: 'read', provider: 'github', readAt: '2026-12-25T08:00:00Z', notFoundSince: null, names: {}, onBoard: false, silentSince: null, isTrying: false, writes: [], unknown: [],
      last: { state: 'ok', reason: null, detail: null, at: '2026-12-25T08:00:00Z', changed: [], isBack: false },
      conflicts: [{ name: 'text', base: 'Before', mine: 'Mine', read: 'Theirs', seen }],
      toSend: [{ name: 'title', base: 'A', mine: 'B', read: 'A', seen, canBeSent: true }],
    },
  },
};
