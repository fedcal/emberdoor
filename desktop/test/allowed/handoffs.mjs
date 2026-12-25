/** A task with two passages, one that was sent back twice, and one that cannot be verified. */
const at = '2026-12-25T10:00:00Z';
const FOLDER = '.emberdoor/blackboard/tasks/70';
const first = { file: `${FOLDER}/0001.json`, number: 1, from: 'requirements-analyst', to: ['spring-engineer'], title: 'conditions.md', more: 0, round: 1 };
const second = { file: `${FOLDER}/0002.json`, number: 2, from: 'spring-engineer', to: ['appsec-reviewer'], title: 'code.md', more: 2, round: 1 };

export default {
  answers: {
    'handoffs.read': {
      state: 'read', at, unread: 1, passages: [second, first],
      unverified: [{ file: `${FOLDER}/0003.json`, number: 3, reason: 'changed', why: ['#/to: required'] }],
      returned: [{ by: 'spring-engineer', wave: 'development', kind: 'form', times: 2, parts: ['assumptions'], why: ['#/assumptions: required'], next: 'person', moments: [{ at, kind: 'form', parts: ['assumptions'] }, { at, kind: 'form', parts: ['assumptions'] }] }],
      paper: { ...second, state: 'read', newer: null, older: null, before: false, wave: 'development', status: 'complete', run: 'r-1', cc: [], gives: 'The code.', artifacts: ['src/bookings/code.md'], asks: 'Look for weak points.', wants: null, assumed: [], questions: [], blockedBy: [], answers: '0001.json' },
    },
  },
};
