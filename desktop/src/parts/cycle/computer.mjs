import { plainAll } from '../../core/plain.mjs';

/**
 * Reading the invented data is what opens the example, and from then on nothing changes a project (main/commands.mjs).
 * None of these can decide: `cycle.ask` opens a dialog of the system, and the person answers it.
 */
export const commands = ({ cycle, approvals, project, openListed }) => ({
  'cycle.read': () => project.showExample(async () => plainAll(await cycle.read())),
  'cycle.close': async () => project.closeExample(),
  'cycle.openPlatform': async (request) => openListed(await approvals.pageOf(request?.id)),
  'cycle.ask': async (request) => approvals.request({ id: request?.id, decision: request?.decision }),
});
