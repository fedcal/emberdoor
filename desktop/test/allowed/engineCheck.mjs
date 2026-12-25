/** The check of the engine writes no file. Drawn in the tests of every page: nobody is signed in, and the plugins are on. */
const mine = { ours: true, alike: false, former: false, origin: 'marketplace', state: 'on', scope: 'user', broken: false, newer: null };
export default {
  answers: {
    'engineCheck.look': {
      at: '2026-12-25T10:24:00.000Z', inProject: true,
      claude: { state: 'found', reason: null, version: '2.1.336', canAsk: true }, signedIn: { state: 'no', reason: null },
      list: { state: 'read', reason: null, unreadable: 0, plugins: [{ ...mine, name: 'emberdoor-core', marketplace: 'emberdoor', version: '0.3.6' }, { ...mine, ours: false, name: 'meeting-notes', marketplace: 'tools', version: '1.0.0' }] },
    },
    'engineCheck.signIn': { outcome: 'opened' },
  },
};
