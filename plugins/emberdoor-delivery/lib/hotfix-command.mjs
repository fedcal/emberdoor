/**
 * `emberdoor delivery hotfix <item> [--remote <name>]` (REQ-DELIV-048): a branch that starts from what runs in production.
 *
 * It asks the platform which release runs there, and makes the branch `hotfix/<item>` on the commit that release was built from,
 * never on the default branch. It makes a branch and nothing else: no file of the working folder changes, nothing is pushed.
 *
 * Exit: 0 the branch is there; 1 refused: nothing runs, production is halted, or the branch exists on another commit; 2 nobody could say what runs.
 */
import { createGit } from './git.mjs';
import { HOTFIX, liveAt, seenLive } from './hotfix.mjs';
import { isItemKey } from './ids.mjs';
import { reconcile } from './reconcile.mjs';

const REPORT = { command: 'hotfix', format: 1, item: null, release: null, commit: null, branch: null };
const EXIT = { created: 0, there: 0, refused: 1, 'could-not-measure': 2 };
const end = (verdict, reason, more = {}) => ({ ...REPORT, ...more, verdict, exitCode: EXIT[verdict], reason });

/** The commit that a branch points at, or null. */
function branchAt(git, name) {
  const r = git(['rev-parse', '--verify', '--quiet', '--end-of-options', `refs/heads/${name}`]);
  return r.ok ? r.out.toString('latin1').trim() : null;
}

function makeBranch(git, name, commit, more) {
  const there = branchAt(git, name);
  if (there === commit) return end('there', 'the branch is there already, on this commit', more);
  if (there) return end('refused', `the branch ${name} exists on another commit: go on with it, or delete it yourself`, more);
  if (!git(['cat-file', '-e', `${commit}^{commit}`]).ok) return end('could-not-measure', 'this clone does not hold the running commit: fetch it', more);
  const made = git(['branch', '--no-track', name, commit]);
  return made.ok ? end('created', null, more) : end('could-not-measure', 'git could not make the branch', more);
}

export async function hotfix(ctx, { key: item, remote }) {
  if (!isItemKey(item)) return end('could-not-measure', 'that is not the key of an item');
  let seen = null;
  const r = await reconcile({ ...ctx, readOnly: true, inspect: (x) => { seen = x; } }, { remote });
  if (r.problems.length) return end('refused', r.reason, { item });
  if (!seen?.results?.length) return end(r.verdict === 'ok' ? 'refused' : 'could-not-measure', r.reason ?? 'the record knows of no release in production', { item });
  const releases = seen.results.filter((x) => x.kind === 'release');
  const id = liveAt(new Map(releases.map((x) => [x.id, x.steps])), seen.now);
  if (!id) return end('refused', 'the record knows of no release in production', { item });
  const live = releases.find((x) => x.id === id);
  const more = { item, release: id };
  const production = seen.tenant.environments.find((e) => e.role === 'production');
  if (live.outcome !== 'ok' || !live.facts) return end('could-not-measure', `the release ${id} could not be confirmed: ${live.reason ?? 'the platform did not say'}`, more);
  if (!seenLive(live.facts, production.id)) return end('could-not-measure', `the platform does not show the digests of ${id} in ${production.id}`, more);
  const halt = seen.proofs.extra(seen.tenant, production, seen.now, seen.ledger).find((c) => c.id === 'not-halted');
  if (halt.status !== 'pass') return end(halt.status === 'fail' ? 'refused' : 'could-not-measure', halt.reason, more);
  const branch = `${HOTFIX}${item}`;
  return makeBranch(createGit({ root: ctx.root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn }), branch, live.facts.commit, { ...more, commit: live.facts.commit, branch });
}

export const renderHotfix = (r) => [
  ...(r.commit ? [`${r.release} runs in production, built from commit ${r.commit}`] : []),
  ...(r.exitCode === 0 ? [`The branch ${r.branch} starts there. Go to it with: git switch ${r.branch}`, 'It skips development only. Receipt, tests, acceptance and approval are still needed, and the next release has to hold this change.'] : []),
  `${{ created: 'Made', there: 'Nothing to do', refused: 'Refused', 'could-not-measure': 'Could not measure' }[r.verdict]}${r.reason ? `: ${r.reason}` : ''} (exit ${r.exitCode})`,
].join('\n');
