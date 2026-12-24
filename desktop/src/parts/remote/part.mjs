import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

/**
 * How the open project stands on its platform, as it was when a person asked. It has no page: Home, the cycle and the
 * approvals show it, each with the time of the reading. The shape is test/remote.fixture.json.
 */
export default definePart({
  id: 'remote', words,
  commands: ['remote.ask', 'remote.open'],
  perProject: { remote: null },
  actions: (kit) => ({
    /** A reading takes the place of the one before, also when it did not come: no old fact stays beside a new reason. */
    askRemote: () => kit.act('remote.ask', { project: kit.get().project?.path }, (remote) => {
      kit.change({ remote });
      kit.say(remote.ended ? `remote.ended.${remote.ended}` : `remote.state.${remote.state}`);
    }, 'remote.asking'),
    openRemote: (id) => kit.act('remote.open', { id }, () => kit.say('remote.opened')),
  }),
});
