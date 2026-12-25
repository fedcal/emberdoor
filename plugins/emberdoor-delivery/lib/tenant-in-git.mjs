/**
 * The delivery file as one commit holds it. Node standard library only.
 *
 *   tenantIn(record, commit, kernel) -> { tenant, file } or { tenant: null, why, files, file, at, count }
 *     why   'missing'     no state folder of that commit has one
 *           'two'         two state folders have one, and they differ: nobody can say which one governs
 *           'approvers'   the list of who may approve cannot be read. That is not "anybody": it is nobody
 *           'problems'    something else is wrong with it
 *
 * A project keeps its state folder under the name the product had when it was made (state-folders.mjs), and
 * a commit of before a move has the older one, so every name is looked for.
 */
import { STATE_DIRS } from './names.mjs';
import { TENANT_NAME, parseTenant } from './tenant.mjs';

/** Whether a problem is about who may approve, wherever the list was written. */
const isAboutApprovers = (p) => /^environments\.\d+\.approvers(\.|$)/.test(p.path) || (p.path === '' && p.code === 'unknown-key' && p.values.key === 'approvers');

export function tenantIn(record, commit, kernel) {
  const found = STATE_DIRS.map((dir) => `${dir}/${TENANT_NAME}`)
    .map((file) => ({ file, bytes: record.fileAt(commit, file) })).filter((f) => f.bytes);
  const no = (why, more = {}) => ({ tenant: null, why, files: found.map((f) => f.file), ...more });
  if (!found.length) return no('missing');
  if (found.some((f) => !f.bytes.equals(found[0].bytes))) return no('two');
  const { file, bytes } = found.at(-1);
  const { tenant, problems } = parseTenant(bytes.toString('utf8'), kernel, file);
  if (tenant) return { tenant, file };
  const wrong = problems.find(isAboutApprovers);
  return wrong ? no('approvers', { file, at: wrong.path || 'approvers' }) : no('problems', { file, count: problems.length });
}
