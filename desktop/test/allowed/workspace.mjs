/** Who sits in the workspace when the pages are drawn. Tasks and documents are invented. */
const desk = (id, agent, state, more = {}) => ({ id, key: id, taskId: 'github:example/orders#70', agent, state, status: null, tool: null, caller: null, document: null, at: '2026-12-25T10:24:00Z', walk: null, fresh: false, left: false, ...more });
export default {
  answers: {
    'workspace.read': {
      desks: [
        desk('desk-1', 'emberdoor-pmo:requirements-analyst', 'delivered', { document: 'docs/tasks/70/guide.md' }), desk('desk-2', 'emberdoor-dev:spring-engineer', 'asking'),
        desk('desk-3', 'emberdoor-dev:appsec-reviewer', 'seated', { at: null }), desk('desk-4', null, 'stopped', { status: 'failed' }),
      ],
      last: { kind: 'question', taskId: 'github:example/orders#70', agent: 'emberdoor-dev:spring-engineer', at: '2026-12-25T10:24:00Z' },
      programs: [{ taskId: 'github:example/orders#71', phase: 'code', since: '2026-12-25T10:20:00Z', state: 'may-still-run', agents: 'none-yet' }], asks: [],
    },
  },
};
