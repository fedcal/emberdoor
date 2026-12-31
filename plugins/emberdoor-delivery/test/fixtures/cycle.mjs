/**
 * One task and its release, from a real branch in a real repository to production, on the fixture platform. The commits
 * and trees in the facts are the ones git made, and the receipt is published by the command that publishes it.
 *
 *   const c = await cycle({ tenant, receipt, task, release })   edits of the facts, after they were bound to git
 *   c.root  c.p  c.commit (the tested commit)  c.main (what main has after the merge)  c.tree
 *   c.promote(options)        emberdoor delivery promote, for the release and production unless said
 *   c.reconcile(options)      c.upTo(minutes)   hide from the platform what happened later
 *   c.addToRecord(path, text) what a hand with the right to push can do
 */
import fs from 'node:fs';
import path from 'node:path';
import { evidence } from '../../lib/evidence-command.mjs';
import { viewAt } from '../../lib/facts.mjs';
import { promote } from '../../lib/promote.mjs';
import { reconcile } from '../../lib/reconcile.mjs';
import { git, platform } from './platform.mjs';
import { at, digestsOf, releaseFacts, taskFacts } from './history.mjs';
import { keepReceipt, receiptFor } from './receipts.mjs';
import { tempDir, tenant as example } from './project.mjs';

const BUILT = digestsOf('r7');
const result = (n, kind, more) => ({ kind, status: 'pass', ran: 12, skipped: 0, at: at(n), ref: `run/${1000 + n}`, ...more });

/** The branch, the commit that was tested, and main after a squash of it. */
function gitHistory(p) {
  const root = p.clone();
  git(root, ['checkout', '-q', '-b', 'feature/ORD-142']);
  fs.writeFileSync(path.join(root, 'order.txt'), 'total\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'work']);
  const commit = git(root, ['rev-parse', 'HEAD']);
  git(root, ['checkout', '-q', 'main']);
  git(root, ['merge', '-q', '--squash', 'feature/ORD-142']);
  git(root, ['commit', '-q', '-m', 'ORD-142']);
  git(root, ['push', '-q', p.remote, 'main']);
  return { root, commit, main: git(root, ['rev-parse', 'HEAD']), tree: git(root, ['rev-parse', 'HEAD^{tree}']) };
}

const boundTask = ({ commit, main, tree }, edit) => taskFacts((f) => {
  Object.assign(f.changes[0], { heads: [{ commit, at: at(40) }], bases: [{ tree, at: at(20) }], merged: { commit: main, at: at(80) } });
  f.candidates = [{ commit, tree, digests: BUILT, at: at(50), ref: 'run/1050' }];
  f.tests = [
    result(51, 'unit', { commit, tree }), result(52, 'one-build', { commit, tree }), result(55, 'end-to-end', { commit, tree }),
    result(65, 'verify', { commit, environment: 'development', digests: BUILT }), result(70, 'functional', { commit, environment: 'development', digests: BUILT }),
  ];
  f.deployments[0].digests = BUILT;
  f.observations[0].digests = BUILT;
  edit?.(f);
});
const boundRelease = ({ main, tree }, edit) => releaseFacts((f) => { Object.assign(f, { commit: main, tree }); edit?.(f); });

export async function cycle({ tenant = example(), receipt = () => {}, publish = true, task, release } = {}) {
  const p = await platform({ tenant });
  const bound = gitHistory(p);
  const { root, commit } = bound;
  p.state.tasks['ORD-142'] = boundTask(bound, task);
  p.state.releases['r-7'] = boundRelease(bound, release);
  const whole = structuredClone({ tasks: p.state.tasks, releases: p.state.releases });
  const ctx = (more = {}) => ({ ...p.ctx(root), seams: undefined, ...more });
  if (publish) {
    keepReceipt(root, receiptFor(commit, receipt));
    const r = evidence(ctx({ now: () => Date.parse(at(53)) }), { commit });
    if (r.exitCode !== 0) throw new Error(`the receipt was not published: ${r.reason}`);
  }
  return {
    p, ...bound, ctx, close: () => p.close(),
    reconcile: (options = {}) => reconcile(ctx(), options),
    promote: (options = {}) => promote(ctx({ now: () => Date.parse(at(600)) }), { check: 'production', ...(options.task ? {} : { release: 'r-7' }), ...options }),
    upTo(minutes) {
      for (const kind of ['tasks', 'releases']) for (const [id, facts] of Object.entries(whole[kind])) p.state[kind][id] = viewAt(facts, at(minutes));
    },
    addToRecord(file, text) {
      const dir = path.join(tempDir(), 'record');
      git(path.dirname(dir), ['clone', '-q', '-b', 'emberdoor/delivery', p.remote, dir]);
      const to = path.join(dir, ...file.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, text);
      git(dir, ['add', '-A']);
      git(dir, ['commit', '-q', '-m', 'by hand']);
      git(dir, ['push', '-q', 'origin', 'HEAD:emberdoor/delivery']);
    },
  };
}
