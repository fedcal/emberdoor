import { doctorSummary } from '../../core/doctor-output.mjs';
import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

const look = (kit) => kit.act('project.inspect', undefined, (programs) => kit.change({ programs }), 'project.looking');

export default definePart({
  id: 'project', place: 'main', words, screen: () => import('./screen.jsx'),
  icon: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  commands: ['project.choose', 'project.inspect', 'project.doctor', 'project.startClaude'],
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
        if (!project || project.path === kit.get().project?.path) { kit.change({ leaving: false }); return; }
        kit.moveTo('title');
        await kit.openProject(project);
      });
    },
    look: () => look(kit),
    runDoctor: () => kit.act('project.doctor', undefined, (doctor) => { kit.change({ doctor }); kit.say(...doctorSummary(doctor)); }, 'doctor.running'),
    openClaude: () => kit.act('project.startClaude', undefined, ({ outcome }) => kit.say(`project.claude.${outcome}`)),
  }),
});
