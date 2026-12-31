/**
 * An environment that was production is not opened by calling it something else (REQ-DELIV-042). Node standard library only.
 *
 *   onceProduction({ git, line, fileOf, anyCase }, to) -> [check]     empty: it was never production, or it is now
 *     anyCase   the code platform reads "Production" and "production" as one name (data/platforms.json, `environmentNames`)
 *
 * Only the role `production` asks for an approval, and the role is a word in the delivery file. So one commit that writes `other` there
 * would open the same servers without anybody saying yes. This looks at every delivery file that the default branch had: an environment
 * with this id, or with the same environment of the code platform, that was production once is refused under any other role.
 *
 * It only closes. A project that really stopped using it for production gives the new environment another id and another environment of the
 * platform. A file of the past that this version cannot read says nothing: no release was judged with it.
 */
import { STATE_DIRS } from './names.mjs';
import { TENANT_NAME } from './tenant.mjs';

const check = (status, reason) => [{ id: 'once-production', status, reason, ref: null }];
const cannot = check('could-not-measure', 'the earlier delivery files of the default branch could not all be read here, so nobody can say whether this was production: fetch the whole history');
const PATHS = STATE_DIRS.map((dir) => `${dir}/${TENANT_NAME}`);

export function onceProduction({ git, line, fileOf, anyCase = false }, to) {
  if (!to || to.role === 'production') return [];
  if (!line?.complete || !line.commits.length) return cannot;
  const log = git(['log', '--first-parent', '--format=%H', line.commits[0], '--', ...PATHS]);
  if (!log.ok) return cannot;
  // Without a name of its own an environment has its id on the platform: the printed pipeline writes it so.
  const nameOn = (e) => { const name = e.forgeEnvironment ?? e.id; return anyCase ? name.toLowerCase() : name; };
  const isSame = (e) => e.role === 'production' && (e.id === to.id || nameOn(e) === nameOn(to));
  const commit = log.out.toString('utf8').split('\n').filter(Boolean).find((c) => fileOf(c).tenant?.environments.some(isSame));
  return commit ? check('fail', `${to.id} was production in the delivery file of commit ${commit.slice(0, 12)}, and another role does not open it: give an environment that is not production another id and another environment of the platform`) : [];
}
