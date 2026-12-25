/** What the panel of the result is answered in the tests that draw it: one invented condition, said and not proven. */
export default {
  answers: {
    'result.read': {
      state: 'read', commit: 'abc1234', version: 2, proofs: 'read', checks: 'none', files: 'no-list', changed: ['src/a.mjs'], stoodIn: { state: 'read', entries: [] },
      conditions: [{ id: 'C1', text: 'One line for each booking', outcome: 'said', proofs: [{ of: 'code', kind: 'test', name: 'one line each', file: 'test/a.test.mjs', reason: null }, { of: 'product', kind: 'none', name: null, file: null, reason: 'Cannot be tried by hand' }] }],
    },
  },
};
