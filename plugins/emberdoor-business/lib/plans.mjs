/** A plan.v1 of the project, read and validated once for every check that ties a register to it. */
import { projectText } from './check.mjs';

/** { plan } or { error }. */
export function readPlan(kernel, root, file) {
  const read = projectText(root, file);
  if (read.error) return { error: read.error };
  let plan;
  try { plan = JSON.parse(read.text); } catch { return { error: `${file} is not JSON` }; }
  if (plan?.schema !== 'plan.v1' || kernel.contractProblems('plan.v1', plan).length) return { error: `${file} is not a valid plan.v1` };
  return { plan };
}
