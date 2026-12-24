import { limited } from '../../core/limit.mjs';

/** Each time starts the login shell and four programs. More often than for the plugins, because every project that is opened asks. */
const SELDOM = { most: 10, within: 60_000 };

export function commands({ project, workbench, openClaude }) {
  const inspect = limited(workbench.inspect, SELDOM);
  return {
    'project.choose': async () => project.choose(),
    'project.inspect': async () => inspect(project.need()),
    'project.doctor': async () => workbench.doctor(project.need()),
    'project.startClaude': async () => openClaude(project.need()),
  };
}
