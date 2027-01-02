import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const look = (kit, use = () => {}) => kit.act('plugins.look', { project: kit.get().project?.path ?? null }, (plugins) => { kit.change({ plugins }); use(plugins); }, 'plugins.looking');

/**
 * The plugins of Claude Code on this computer. Looking only reads: what changes them is a command that the person
 * copies, or that the app runs after a yes. It is asked when the page is first shown and when the person asks, never when the app starts.
 */
export default definePart({
  id: 'plugins', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4',
  heading: () => ({ title: ['plugins.title'], lead: ['plugins.lead'] }),
  commands: ['plugins.look', 'plugins.run'],
  /** What is on depends on the folder, so another project is another list. */
  perProject: { plugins: null, pluginRun: null },
  async onShow(kit) {
    // The project before this one may still be asked about: its answer is dropped, and this one is asked after it.
    await kit.settled('plugins.look');
    if (!kit.get().plugins) await look(kit);
  },
  actions: (kit) => ({
    lookForPlugins: () => look(kit, ({ state }) => kit.say(state === 'read' ? 'plugins.looked' : 'plugins.not-looked')),
    /** Asks the computer's side to run one step: it shows the command and asks for a yes before anything. */
    runPlugin: ({ act, id = null, scope = null }) => kit.act('plugins.run', { project: kit.get().project?.path ?? null, act, id, scope }, ({ ran, results, notRun, outcome, found }) => {
      if (!ran) return;
      kit.change({ ...(found && { plugins: found }), pluginRun: { results, notRun } });
      kit.say({ timeout: 'plugins.still-running', failed: 'plugins.not-ran', cancelled: 'plugins.stopped', 'part-done': 'plugins.part-done' }[outcome] ?? 'plugins.ran');
    }, 'plugins.running'),
  }),
});
