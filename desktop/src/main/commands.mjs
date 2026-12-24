/**
 * Everything the window can ask for. There is no other way in: a command not listed here does not
 * exist, none of them takes a path or a program name, and none of them can decide a promotion
 * (`cycle.ask` opens a dialog; the person answers it).
 *
 * Plain functions over injected services, so the whole list is tested without Electron.
 */
import path from 'node:path';

const MAX_REQUEST = 64 * 1024;

/** A problem the window can explain; its message is a code, worded in src/locales. */
export class CommandError extends Error {}

export function createCommands({ about, settings, store, cycle, approvals, workbench, chooseFolder, openClaude, onSettings }) {
  let project = null;
  const needProject = () => { if (!project) throw new CommandError('no-project'); return project; };
  const describeProject = () => (project ? { name: path.basename(project), path: project } : null);

  return Object.freeze({
    'app.state': async () => ({ ...about, settings: settings.get(), project: describeProject() }),
    'settings.change': async (change) => {
      const next = await settings.change(change);
      onSettings(next);
      return next;
    },
    'project.choose': async () => {
      project = (await chooseFolder()) ?? project;
      return describeProject();
    },
    'project.inspect': async () => workbench.inspect(needProject()),
    'project.doctor': async () => workbench.doctor(needProject()),
    'project.startClaude': async () => openClaude(needProject()),
    'config.load': async () => store.load(needProject()),
    'config.save': async (config) => store.save(needProject(), config),
    'cycle.read': async () => cycle.read(),
    'cycle.ask': async (request) => approvals.request({ id: request?.id, decision: request?.decision }),
  });
}

/** Runs one command and always answers `{ ok, data }` or `{ ok, error }`; an unexpected error is logged, not shown. */
export async function answer(command, input, log) {
  try {
    if (input !== undefined && JSON.stringify(input).length > MAX_REQUEST) throw new CommandError('too-large');
    return { ok: true, data: await command(input) };
  } catch (error) {
    if (error instanceof CommandError) return { ok: false, error: error.message };
    log(error);
    return { ok: false, error: 'unexpected' };
  }
}
