/**
 * Everything the window can ask for. There is no other way in: a command not listed here does not
 * exist, none of them takes a path, an address or a program name, and none of them can decide a promotion
 * (`cycle.ask` opens a dialog; the person answers it).
 *
 * Plain functions over injected services, so the whole list is tested without Electron.
 */
import path from 'node:path';
import { addressOf } from '../core/about.mjs';
import { linkOf } from '../core/guides.mjs';
import { NewerFormat } from '../services/records.mjs';
import { PLATFORM_LIMITS, pageOf } from '../core/platform-limits.mjs';

const MAX_REQUEST = 64 * 1024;

/** A problem the window can explain; its message is a code, worded in src/locales. */
export class CommandError extends Error {}

export function createCommands({ about, settings, store, cycle, approvals, workbench, guides, contributors, notices, log, appWindow, chooseFolder, openClaude, openPage, onSettings }) {
  // Only the approvals may hold it, so a mistake in the wiring stops the app instead of opening a way around.
  if ('decide' in cycle) throw new Error('the commands were given the function that decides');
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
    'guides.read': async () => guides,
    'guides.open': async (request) => {
      const page = guides && linkOf(guides, request?.id);
      if (!page) throw new CommandError('unexpected');
      await openPage(page);
    },
    'about.read': async () => (notices ? { notices } : null),
    'contributors.read': async () => contributors,
    'about.open': async (request) => {
      const page = addressOf(request?.id, { contributors, language: settings.get().language });
      if (!page) throw new CommandError('unexpected');
      await openPage(page);
    },
    'log.read': async () => log.read(),
    'log.clear': async () => log.clear(),
    'display.read': async () => appWindow.read(),
    'display.change': async (request) => {
      const state = appWindow.change(request);
      if (!state) throw new CommandError('unexpected');
      return state;
    },
    'limits.read': async () => PLATFORM_LIMITS.map(({ id, platform, read }) => ({ id, platform, read })),
    'limits.open': async (request) => {
      const page = pageOf(request?.id);
      if (!page) throw new CommandError('unexpected');
      await openPage(page);
    },
    'cycle.read': async () => cycle.read(),
    'cycle.openPlatform': async (request) => {
      const page = approvals.pageOf(request?.id);
      if (!page) throw new CommandError('unexpected');
      await openPage(page);
    },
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
    if (error instanceof NewerFormat) return { ok: false, error: 'newer' };
    log(error);
    return { ok: false, error: 'unexpected' };
  }
}
