import { doctorSummary } from '../../core/doctor-output.mjs';
import { definePart } from '../../core/part.mjs';
import { visible } from '../../core/plain.mjs';
import { readDeliveryOnShow } from '../../core/project-files.mjs';
import words from './words.mjs';

const look = (kit) => kit.act('project.inspect', undefined, (programs) => kit.change({ programs }), 'project.looking');

/** Home: what is known of the open project, and what waits. Without a project, the way to open one. */
export default definePart({
  id: 'project', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  heading({ project, example }) {
    if (example) return { title: ['project.example.title'], lead: ['project.example.lead'] };
    return project ? { title: ['project.name', { name: visible(project.name) }], lead: ['project.lead'] } : { title: ['project.welcome'], lead: ['project.welcome.lead'] };
  },
  commands: ['project.choose', 'project.inspect', 'project.doctor', 'project.startClaude'],
  onShow: readDeliveryOnShow,
  perProject: { programs: null, doctor: null, leaving: false },
  async onProject(kit, _project, here) {
    // The project before this one may still be looked at: its answer is dropped, and this one is asked after it.
    await kit.settled('project.inspect');
    if (here()) await look(kit);
  },
  actions: (kit) => ({
    /** Changes that were not saved are lost only when the person asks twice. */
    async chooseProject() {
      const { unsaved, leaving } = kit.get();
      if (unsaved && !leaving) { kit.change({ leaving: true }); kit.say('config.lose'); return; }
      await kit.act('project.choose', undefined, async (project) => {
        if (!project) { kit.change({ leaving: false }); return; }
        if (project.path === kit.get().project?.path) { kit.change({ leaving: false, example: false }); return; }
        kit.moveTo('title');
        await kit.openProject(project);
      });
    },
    look: () => look(kit),
    runDoctor: () => kit.act('project.doctor', undefined, (doctor) => { kit.change({ doctor }); kit.say(...doctorSummary(doctor)); }, 'doctor.running'),
    openClaude: () => kit.act('project.startClaude', undefined, ({ outcome }) => kit.say(`project.claude.${outcome}`)),
  }),
});
