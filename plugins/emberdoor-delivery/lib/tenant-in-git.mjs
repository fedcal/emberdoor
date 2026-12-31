/**
 * The delivery file as one commit holds it. Node standard library only.
 *
 *   tenantIn(record, commit, kernel) -> { tenant, file } or { tenant: null, why, files, file, at, count }
 *     why   'missing'     no state folder of that commit has one
 *           'two'         two state folders have one, and they differ: nobody can say which one governs
 *           'approvers'   the list of who may approve cannot be read. That is not "anybody": it is nobody
 *           'problems'    something else is wrong with it
 *
 *   tenantOfRemote(record, here, kernel) -> { outcome, tenant, commit, file } or { outcome, reason }: the one of the default branch
 *
 * A project keeps its state folder under the name the product had when it was made (state-folders.mjs), and
 * a commit of before a move has the older one, so every name is looked for.
 */
import { loadPlatforms } from './data.mjs';
import { STATE_DIRS } from './names.mjs';
import { repositoryOf } from './repository.mjs';
import { TENANT_FILE, TENANT_NAME, parseTenant } from './tenant.mjs';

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

/**
 * The tenant file of the default branch on the remote: a change under review does not judge itself. `here` is the
 * repository that the file of this clone names, and the remote is that one (lib/record-git.mjs). The file that is
 * read there has to name it too, or two repositories would each be called the one of this project.
 */
export function tenantOfRemote(record, here, kernel) {
  const head = record.fetchHead();
  if (head.status !== 'ok') return { outcome: 'could-not-measure', reason: head.reason };
  const { tenant, why, files, file, at, count } = tenantIn(record, head.commit, kernel);
  if (tenant && repositoryOf(tenant.forge, loadPlatforms())?.key !== here.key) return { outcome: 'could-not-measure', reason: `${file} on the default branch names another repository than ${here.name}, so nobody can say which one holds the record` };
  if (tenant) return { outcome: 'ok', tenant, commit: head.commit, file };
  if (why === 'missing') return { outcome: 'could-not-measure', reason: `${TENANT_FILE} is not on the default branch of the remote` };
  if (why === 'two') return { outcome: 'could-not-measure', reason: `the default branch has ${files.join(' and ')}, and they differ: keep one` };
  if (why === 'approvers') return { outcome: 'could-not-measure', reason: `${at} in ${file} on the default branch cannot be read, so nobody may approve or confirm: run emberdoor delivery check` };
  return { outcome: 'refused', reason: `${file} on the default branch has ${count} problem(s): run emberdoor delivery check` };
}
