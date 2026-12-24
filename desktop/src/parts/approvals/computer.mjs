import { plainAll } from '../../core/plain.mjs';

/** None of these can decide: `cycle.ask` opens a dialog of the system, and the person answers it. */
export const commands = ({ cycle, approvals, openListed }) => ({
  'cycle.read': async () => plainAll(await cycle.read()),
  'cycle.openPlatform': async (request) => openListed(await approvals.pageOf(request?.id)),
  'cycle.ask': async (request) => approvals.request({ id: request?.id, decision: request?.decision }),
});
