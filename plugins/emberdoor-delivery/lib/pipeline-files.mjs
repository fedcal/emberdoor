/**
 * The pipeline files of a project for `check`, and `emberdoor delivery pipeline`. Node standard library only. It writes nothing.
 *
 *   pipelineFiles(root, tenant, kernel) -> { read: [file], problems: [{ file, code, job, what }], byHand: [{ file, environment }], notRead: [{ file, detail }] } or null
 *     null: no adapter reads the pipelines of this platform
 *
 * `emberdoor delivery pipeline --at <commit> [--address <address>]` prints the pipeline that Emberdoor proposes. A person puts it in the project
 * and reads it first. `--at` is the commit of Emberdoor that it will use, and there is no default: a version nobody chose is a version nobody
 * checked. It has to be the commit of a published version, which is asked of the public repository, and the name of the version is printed.
 * `--address` is where the runner fetches it, for one that cannot reach the public repository: the comparison with the commit makes that safe.
 */
import fs from 'node:fs';
import path from 'node:path';
import { openVersions, pipelineAdapter } from './adapters/index.mjs';
import { loadPipelineStacks } from './data.mjs';
import { pipelineFor } from './pipeline.mjs';
import { byHand, problemsIn } from './pipeline-rules.mjs';
import { readTenant } from './tenant.mjs';
import { clean } from './text.mjs';

const MAX_FILES = 200;
const COMMIT = /^[a-f0-9]{40,64}$/;
/** https, a host and a path: no user, no password, no query, and nothing that a shell or a YAML file would read as its own. */
const ADDRESS = /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*(:\d{1,5})?(\/(?!\.{1,2}(\/|$))[A-Za-z0-9._~-]+)+$/;

export function pipelineFiles(root, tenant, kernel) {
  const adapter = pipelineAdapter(tenant);
  if (!adapter) return null;
  const folder = path.join(root, ...adapter.FOLDER.split('/'));
  let names = [];
  try { names = fs.readdirSync(folder).filter(adapter.isWorkflowFile).sort(); } catch (err) { if (err.code !== 'ENOENT') return { read: [], problems: [], byHand: [], notRead: [{ file: adapter.FOLDER, detail: err.code }] }; }
  const seen = names.slice(0, MAX_FILES).map((name) => {
    const file = `${adapter.FOLDER}/${clean(name)}`;
    const text = kernel.readInside(root, path.join(folder, name));
    if (text === null) return { file, detail: 'it is not an ordinary file of this project' };
    if (!adapter.concerns(text)) return null;
    try {
      const pipeline = adapter.readWorkflow(text);
      return { file, problems: problemsIn(pipeline, { tenant }), byHand: byHand(pipeline, tenant) };
    } catch (err) {
      if (err.name !== 'YamlError') throw err;
      return { file, detail: err.message };
    }
  }).filter(Boolean);
  return {
    read: seen.filter((s) => s.problems).map((s) => s.file),
    problems: seen.flatMap((s) => (s.problems ?? []).map((p) => ({ file: s.file, ...p }))),
    byHand: seen.flatMap((s) => (s.byHand ?? []).map((e) => ({ file: s.file, environment: e.id }))),
    notRead: [...seen.filter((s) => s.detail).map(({ file, detail }) => ({ file, detail })), ...(names.length > MAX_FILES ? [{ file: adapter.FOLDER, detail: `more than ${MAX_FILES} files` }] : [])],
  };
}

const end = (exitCode, reason, more = {}) => ({ command: 'pipeline', format: 1, verdict: ['made', 'refused', 'could-not-measure'][exitCode], exitCode, reason, file: null, lines: [], notes: [], ...more });

export async function pipeline(ctx, { at = null, address = null }) {
  if (address !== null && !ADDRESS.test(address)) return end(2, 'the address has to be https, with no user, password or query: --address https://<host>/<path>');
  const made = pipelineAt(ctx, { at, address });
  if (made.exitCode !== 0) return made;
  const answer = await openVersions(ctx).at(at);
  if (answer.status !== 'ok') return end(2, `nobody could say whether that commit is a published version of Emberdoor: ${answer.reason.text}`);
  if (!answer.version) return end(2, 'that commit is not the one of a published version of Emberdoor: take the commit of a release');
  return pipelineAt(ctx, { at, address, version: answer.version });
}

/** The text alone: nobody is asked whether the commit is a published version. For `pipeline`, and for the tests. */
export function pipelineAt(ctx, { at = null, address = null, version = null }) {
  const read = readTenant(ctx.root, ctx.kernel);
  if (!read.tenant) return end(read.unreadable ? 2 : 1, `the delivery file cannot be used: ${read.problems[0].text}`);
  if (!COMMIT.test(at ?? '')) return end(2, 'say which commit of Emberdoor the pipeline shall use, whole: --at <commit>');
  const adapter = pipelineAdapter(read.tenant);
  if (!adapter?.render) return end(2, 'no version of Emberdoor writes a pipeline for this platform');
  const { stacks, actions } = loadPipelineStacks();
  const exists = (p) => fs.existsSync(path.join(ctx.root, ...p.split('/')));
  const made = pipelineFor(read.tenant, { stacks, exists });
  if (made.problems.length) return end(1, made.problems.join('; '));
  try {
    return end(0, null, { file: adapter.PIPELINE_FILE, lines: adapter.render(made.jobs, { tenant: read.tenant, actions, emberdoorAt: at, emberdoorFrom: address, version, notes: made.notes }).trimEnd().split('\n'), notes: made.notes });
  } catch (err) {
    if (err.name === 'PipelineError') return end(1, err.message);
    throw err;
  }
}
export const renderPipelineCommand = (r) => r.lines.length ? r.lines.join('\n') : `${clean(r.reason, 1000)} (exit ${r.exitCode})`;
