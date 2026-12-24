import { definePart } from '../../core/part.mjs';
import { readDeliveryAgain } from '../../core/project-files.mjs';
import words from './words.mjs';

/**
 * How the open project stands on its platform, as it was when a person asked. It has no page: Home, the cycle and the
 * approvals show it, each with the time of the reading, and only through `readingOf` in core/remote-view.mjs. The shape is test/remote.fixture.json.
 */
export default definePart({
  id: 'remote', words,
  commands: ['remote.ask', 'remote.open'],
  perProject: { remote: null },
  actions: (kit) => ({
    /**
     * A reading takes the place of the one before, also when it did not come: no old fact stays beside a new reason. It read
     * the file as it is on the disk, which can be newer than what the pages have, so they read it again before it is shown.
     */
    askRemote: () => {
      const { project } = kit.get();
      const here = () => kit.get().project === project;
      return kit.act('remote.ask', { project: project?.path }, async (remote) => {
        await readDeliveryAgain(kit, here);
        if (!here()) return;
        kit.change({ remote });
        kit.say(remote.ended ? `remote.ended.${remote.ended}` : `remote.state.${remote.state}`);
      }, 'remote.asking');
    },
    openRemote: (id) => kit.act('remote.open', { id }, () => kit.say('remote.opened')),
  }),
});
