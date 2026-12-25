/** What the page of the documents is answered in the tests that draw it: one page of each group, and one missing. Every name is invented. */
const row = (id, file, title, date, more = {}) => ({ id, file, title, date, author: 'Example Person', ...more });
export default {
  answers: {
    'documents.load': {
      state: 'read', listing: 1, history: true, count: 3, more: 0, links: ['docs/away.md'], folders: [{ folder: '', count: 1 }, { folder: 'docs', count: 2 }], at: '2026-12-25T08:00:00Z',
      waiting: [], missing: [{ file: 'docs/rollback.md', words: 'How to go back', from: { file: 'README.md', title: 'Orders' }, others: 0 }],
      old: [row(0, 'README.md', 'Orders', '2026-11-01T08:00:00Z', { because: { file: 'src/orders.mjs', date: '2026-12-01T08:00:00Z' } })],
      fine: [row(1, 'docs/export.md', 'Export', '2026-12-10T08:00:00Z')],
      unknown: [row(2, 'docs/notes.md', null, '2026-12-11T08:00:00Z', { why: 'names-nothing' })],
    },
    'documents.read': {
      state: 'read', reading: 2, id: 0, file: 'README.md', size: 120, format: 'markdown', approvable: true, warning: null,
      blocks: [{ type: 'heading', level: 1, id: 'orders', children: [{ type: 'text', text: 'Orders' }] }, { type: 'paragraph', children: [{ type: 'text', text: 'The bookings of a month.' }] }],
      contents: [{ id: 'orders', level: 1, text: 'Orders' }], left: { omitted: [] }, parts: null,
    },
  },
};
