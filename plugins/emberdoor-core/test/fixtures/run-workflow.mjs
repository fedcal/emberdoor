/** Runs a workflow script as the Workflow tool does (an async body after `export const meta`), with a stand-in for `agent`. */
import fs from 'node:fs';

const AsyncFunction = (async () => {}).constructor;
export async function runWorkflow(file, { args, agent, log = () => {} }) {
  const body = fs.readFileSync(file, 'utf8').replace(/^export const meta/m, 'const meta');
  const parallel = (jobs) => Promise.all(jobs.map((j) => j()));
  const pipeline = (items, ...stages) => Promise.all(items.map(async (item) => { let v = item; for (const s of stages) v = await s(v, item); return v; }));
  return new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', 'pipeline', body)(args, agent, log, () => {}, parallel, pipeline);
}
