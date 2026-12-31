/** The pipeline that Emberdoor makes for the example, as text and as the jobs that the reader of the platform finds in it. */
import path from 'node:path';
import fs from 'node:fs';
import { pipelineAdapter } from '../../lib/adapters/index.mjs';
import { loadPipelineStacks } from '../../lib/data.mjs';
import { readYaml } from '../../lib/yaml.mjs';
import { pipelineAt } from '../../lib/pipeline-files.mjs';
import { kernel } from './kernel.mjs';
import { project, tenant } from './project.mjs';

export const AT = 'e'.repeat(40);
export function generated(edit = (t) => t, { at = AT, folder = project(tenant(edit)) } = {}) {
  const data = pipelineAt({ root: folder, kernel }, { at });
  const r = { status: data.exitCode, data, all: JSON.stringify(data) };
  if (r.status !== 0) return { ...r, folder };
  const text = `${r.data.lines.join('\n')}\n`;
  const adapter = pipelineAdapter(tenant(edit));
  return { ...r, folder, text, raw: readYaml(text), read: adapter.readWorkflow(text), adapter };
}
export const MODELS = loadPipelineStacks().models;
/** Put a workflow file in a project. */
export function workflow(folder, name, text) {
  const at = path.join(folder, '.github', 'workflows', name);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, text);
}
export const stepOf = (jobs, job, step) => jobs[job].steps.find((s) => s.id === step);
