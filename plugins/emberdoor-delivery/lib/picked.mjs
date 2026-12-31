/**
 * Whose work a worktree is (REQ-DELIV-028). Node standard library only.
 *
 *   keepPick(git, pick)      note in this clone who had the item when it was picked: { item, assignee, assignment }
 *   pickOf(git, item)        that note, or null
 *   takenOver(ctx)           null, or the sentence that says who has the item of this worktree now
 *
 * The note is an object of git under `refs/emberdoor/picked/<item>`: every worktree of the clone sees it, it is never pushed, and
 * no file of the project changes. It holds an account id and no name. It protects nobody from a person who removes it: it is there
 * so that somebody does not go on, by mistake, with work that another person has now.
 */
import { openAdapter } from './adapters/index.mjs';
import { sameAccount } from './decisions.mjs';
import { lastOf, problemIn } from './facts.mjs';
import { createGit } from './git.mjs';
import { counting } from './history.mjs';
import { isItemKey } from './ids.mjs';
import { itemIn } from './promote.mjs';
import { BEFORE_MERGE } from './states.mjs';
import { readTenant } from './tenant.mjs';
import { clean } from './text.mjs';
import { openLedger } from './verify-ledger.mjs';

const refOf = (item) => `refs/emberdoor/picked/${item}`;
const said = (r) => r.out.toString('utf8').trim();

export function keepPick(git, pick) {
  const blob = git(['hash-object', '-w', '--stdin'], { input: JSON.stringify(pick) });
  return blob.ok && git(['update-ref', refOf(pick.item), said(blob)]).ok;
}

export function pickOf(git, item) {
  if (!isItemKey(item)) return null;
  const r = git(['cat-file', 'blob', refOf(item)]);
  if (!r.ok) return null;
  try { return JSON.parse(said(r)); } catch { return null; }
}

/** The last account that the record holds for a task that is still open. */
function holderIn(ledger, item) {
  const steps = counting(ledger.subjects.task.get(item) ?? []);
  if (!steps.length || !BEFORE_MERGE.includes(steps.at(-1).to)) return null;
  return steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item' && e.account)?.account ?? null;
}

/** Who has it, as the platform says now: { account }, or null when it could not be asked. Once it is merged, nobody's work is stopped any more. */
async function holderNow(ctx, item) {
  const { tenant } = readTenant(ctx.root, ctx.kernel);
  const { adapter } = tenant ? openAdapter('facts', tenant, ctx) : {};
  const answer = adapter ? await adapter.readTask(item) : null;
  if (answer?.status !== 'ok' || problemIn('task', answer.facts) || answer.facts.id !== item) return null;
  return { account: answer.facts.changes.some((c) => c.merged) ? null : lastOf(answer.facts.items, (i) => i.assignee)?.assignee ?? null };
}

/** What the record says, fetched when that is possible. A change of the assignee is in it only from the next step that names the item. */
function holderRecorded(ctx, item) {
  const fresh = openLedger(ctx, { fetch: true });
  const o = fresh.problem ? openLedger(ctx) : fresh;
  return o.problem ? null : holderIn(o.ledger, item);
}

export async function takenOver(ctx) {
  const git = createGit({ root: ctx.root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn });
  const head = git(['symbolic-ref', '--quiet', 'HEAD']);
  const item = head.ok ? itemIn(said(head).replace(/^refs\/heads\//, '')) : null;
  const pick = item ? pickOf(git, item) : null;
  if (!pick?.assignee) return null;
  const asked = await holderNow(ctx, item);
  const now = asked ? asked.account : holderRecorded(ctx, item);
  if (!now || sameAccount(now, pick.assignee)) return null;
  return `${item} was given to ${clean(now.provider)} ${clean(now.accountId)} after it was picked here: they go on from what was pushed. Work that you did not push is not visible to them`;
}
