/**
 * What happens by itself (screen E-30). What counts is tasks.json on the main branch, read by the service of the rules. The choice
 * of the group is written in the working folder by slice F4, after its difference was shown; that of this person stays in the
 * app's own data, and can only be stricter.
 */
import { createProjectFileWriter } from '../../computer/tasks/project-file-writer.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { choiceIn, isChoice, NAMES, nextRules } from '../../core/tasks/automatic.mjs';
import { RULES_NAME } from '../../core/tasks/rules.mjs';

/** A reading asks the remote for its main branch, and signs in as the person. */
const SELDOM = { most: 10, within: 60_000 };

/** The file of the folder: `{ state, text, choice }`. `state` is `read`, `absent`, `damaged` or why it could not be read. */
async function fileIn(writer, folder) {
  const { text, problem } = await writer.read(folder, RULES_NAME);
  if (problem || text === null) return { state: problem ?? 'absent', text: null, choice: null };
  const choice = choiceIn(text);
  return { state: choice ? 'read' : 'damaged', text, choice };
}

export function commands(given, adapters = {}) {
  const { project, tasks } = given;
  const writer = adapters.projectFileWriter ?? createProjectFileWriter(given);

  async function read(folder) {
    const rules = await tasks.automatic.read();
    const { state, choice } = await fileIn(writer, folder);
    return { ...rules, file: { state, choice }, differs: rules.wasRead && choice ? NAMES.some((name) => choice[name] !== rules.group[name]) : null };
  }

  async function preview(folder, choice) {
    if (!isChoice(choice)) throw new CommandError('unexpected');
    const { state, text } = await fileIn(writer, folder);
    if (state !== 'read') return { outcome: state };
    return writer.propose(folder, RULES_NAME, { before: text, next: nextRules(text, choice) });
  }

  async function save(folder, id) {
    const { outcome } = await writer.confirm(folder, id, ({ file, added, removed }) => ({
      title: ['confirm.taskRules.title'], button: ['confirm.taskRules.write'],
      lines: [['confirm.taskRules.file', { file }], ['confirm.taskRules.size', { added, removed }], ['confirm.taskRules.counts']],
    }));
    return { outcome };
  }

  const reading = limited(read, SELDOM);
  return {
    'taskRules.read': async (request) => reading(project.seen(request)),
    'taskRules.choose': project.changing(async (request) => {
      project.seen(request);
      await tasks.automatic.choose(request.name, request.how);
      return { chosen: true };
    }),
    'taskRules.preview': async (request) => preview(project.seen(request), request.choice),
    'taskRules.save': async (request) => save(project.seen(request), request.id),
  };
}
