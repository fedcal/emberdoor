/**
 * The delivery file as it was when a step was recorded. Node standard library only.
 *
 *   pastFiles({ record, head, kernel }) -> fileOf(commit) ->
 *     { status: 'ok', tenant, place } | { status: 'could-not-measure', reason }
 *
 * `place` is how many commits of the default branch came after it: 0 is the present one.
 *
 * Only the commits that the default branch itself went through count, by first parent. A file that was
 * only on another branch, or inside a branch before it was merged, was never the file of the project:
 * whoever may push a branch could write one that allows everything, and name it in a forged step. Whether
 * a commit of the default branch was reviewed is for the rules of the forge to say, not for this.
 *
 * Nothing is fetched for it. A clone that holds only a part of the history cannot answer, and says so.
 */
import { TENANT_FILE, parseTenant } from './tenant.mjs';

const cannot = (reason) => ({ status: 'could-not-measure', reason });

export function pastFiles({ record, head, kernel }) {
  let line = null;
  const places = () => {
    if (!line) {
      const { commits, complete } = record.mainLine(head);
      line = { complete, of: new Map(commits.map((c, i) => [c, i])) };
    }
    return line;
  };
  const kept = new Map();
  const read = (commit) => {
    const { of, complete } = places();
    const name = `commit ${commit.slice(0, 12)}`;
    if (!of.has(commit)) {
      return cannot(complete ? `${name} is not one that the default branch went through`
        : `${name} is not in this clone: reconcile needs the whole history of the default branch`);
    }
    const bytes = record.fileAt(commit, TENANT_FILE);
    if (!bytes) return cannot(`${name} has no ${TENANT_FILE}`);
    const { tenant } = parseTenant(bytes.toString('utf8'), kernel);
    return tenant ? { status: 'ok', tenant, place: of.get(commit) } : cannot(`${TENANT_FILE} of ${name} is not valid for this version`);
  };
  return (commit) => {
    if (!kept.has(commit)) kept.set(commit, read(commit));
    return kept.get(commit);
  };
}
