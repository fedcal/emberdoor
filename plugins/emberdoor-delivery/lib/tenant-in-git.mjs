/**
 * The delivery file as one commit holds it. Node standard library only.
 *
 *   tenantIn(record, commit, kernel) -> { tenant, file } or { tenant: null, why, files, file, at, count }
 *     why   'missing'     no state folder of that commit has one
 *           'unreadable'  one is there, or may be, and git cannot read it: what the other folder has does not govern alone
 *           'two'         two state folders have one, and they differ: nobody can say which one governs
 *           'approvers'   the list of who may approve cannot be read. That is not "anybody": it is nobody
 *           'problems'    something else is wrong with it
 *     The rules of tasks.json of that same commit are in it (lib/group-files.mjs), so every step keeps the ones it was taken with.
 *   mapIn(record, commit, tenant)   the delivery file with its state map joined with tracker.json: { tenant } or { differ } or
 *                                   { unreadable }. Only for the file of today: no recorded step depends on that map
 *
 * A project keeps its state folder under the name the product had when it was made (state-folders.mjs), and
 * a commit of before a move has the older one, so every name is looked for.
 */
import { STATE_DIRS } from './names.mjs';
import { TENANT_NAME, parseTenant, withMap } from './tenant.mjs';
import { RULES_NAME, TRACKER_NAME, oneOf, rulesFrom, withRules } from './group-files.mjs';

/** A file of the group in one commit, in whichever state folder. */
const besideIn = (record, commit, name) => oneOf(STATE_DIRS.map((dir) => `${dir}/${name}`).filter((file) => record.hasPath(commit, file) !== false)
  .map((file) => record.fileAt(commit, file)?.toString('utf8') ?? null));

export const mapIn = (record, commit, tenant) => withMap(tenant, besideIn(record, commit, TRACKER_NAME));

/** Whether a problem is about who may approve, wherever the list was written. */
const isAboutApprovers = (p) => /^environments\.\d+\.approvers(\.|$)/.test(p.path) || (p.path === '' && p.code === 'unknown-key' && p.values.key === 'approvers');

export function tenantIn(record, commit, kernel) {
  const all = STATE_DIRS.map((dir) => `${dir}/${TENANT_NAME}`).map((file) => ({ file, bytes: record.fileAt(commit, file) }));
  const found = all.filter((f) => f.bytes);
  const no = (why, more = {}) => ({ tenant: null, why, files: found.map((f) => f.file), ...more });
  const lost = all.find((f) => !f.bytes && record.hasPath(commit, f.file) !== false);
  if (lost) return no('unreadable', { file: lost.file });
  if (!found.length) return no('missing');
  if (found.some((f) => !f.bytes.equals(found[0].bytes))) return no('two');
  const { file, bytes } = found.at(-1);
  const { tenant, problems } = parseTenant(bytes.toString('utf8'), kernel, file);
  if (tenant) return { tenant: withRules(tenant, rulesFrom(besideIn(record, commit, RULES_NAME), kernel)), file };
  const wrong = problems.find(isAboutApprovers);
  return wrong ? no('approvers', { file, at: wrong.path || 'approvers' }) : no('problems', { file, count: problems.length });
}
