/**
 * `emberdoor delivery clean <item> [--yes]`: remove the data and the worktree of one task (REQ-DELIV-029). Node standard library only.
 *
 * It removes the database, the folder and the worktree of the item, and only what `area` marked for it: a worktree that somebody made and
 * in which `area` never ran stays. First it looks and changes
 * nothing. Then it shows what goes, and asks. A worktree with work that is not committed stays and is named; its branch stays in every
 * case, so a commit is never lost.
 *
 * git removes a worktree with every file that it ignores there, such as a local `.env`, and nobody can bring those back. So each one is
 * named before the yes, and also in the answer. So are commits that are on no remote. A worktree with either goes only when a person
 * answers after the list was shown: `--yes`, which can stand in a script, is not enough. What appeared after the yes was not agreed to.
 *
 * Exit: 0 nothing of the task is left; 1 something was kept, and is named, or nobody said yes; 2 somebody could not say.
 */
import fs from 'node:fs';
import path from 'node:path';
import { databaseNow, end, opened, problemOf } from './area.mjs';
import { createGit } from './git.mjs';
import { itemIn } from './ids.mjs';
import { saysYes } from './spend.mjs';
import { folderNow, isSigned, removeFolder } from './task-folder.mjs';
import { whole } from './text.mjs';

/** More names than a person reads before a yes. */
const MOST_NAMES = 100;
const gitIn = (ctx, root) => createGit({ root, kernel: ctx.kernel, env: ctx.env, spawn: ctx.spawn });

/** The worktrees of this clone that are on a branch of the item, beside the first, which is the clone itself. */
function worktreesOf(git, item) {
  const r = git(['worktree', 'list', '--porcelain', '-z']);
  if (!r.ok) return null;
  return r.out.toString('utf8').split('\0\0').slice(1).map((block) => Object.fromEntries(block.split('\0').filter(Boolean).map((l) => { const i = l.indexOf(' '); return i < 0 ? [l, true] : [l.slice(0, i), l.slice(i + 1)]; })))
    .filter((w) => typeof w.branch === 'string' && itemIn(w.branch.replace(/^refs\/heads\//, '')) === item).map((w) => w.worktree);
}

/** The files that git ignores there, a folder that is ignored whole as one name; the folder of the task apart, or null. */
function ignoredIn(git, folder) {
  const list = (more) => { const r = git(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', ...more]); return r.ok ? r.out.toString('utf8').split('\0').filter(Boolean) : null; };
  const names = list(['--directory', '--no-empty-directory']);
  if (!names || !folder) return names;
  const own = `${folder}/`;
  // A folder that holds the one of the task, and maybe something else, is looked into.
  const parts = names.map((n) => (n === own ? [] : own.startsWith(n) && n.endsWith('/') ? list(['--', n])?.filter((f) => !f.startsWith(own)) : [n]));
  return parts.includes(undefined) ? null : parts.flat();
}

/** How many commits of the branch are on no remote, or null. */
function unpushedIn(git) {
  const r = git(['rev-list', '--count', 'HEAD', '--not', '--remotes']);
  return r.ok ? Number(r.out.toString('utf8').trim()) : null;
}

/** One worktree as it is: { path, ignored, unpushed }, and `reason` when it stays. It changes nothing. */
function lookAt(ctx, at, { folder, mark }) {
  const stays = (reason) => ({ path: at, ignored: [], unpushed: 0, reason });
  if (!fs.existsSync(at)) return stays('its folder is not there: it was moved or removed by hand. git worktree repair or git worktree prune puts the list right');
  if (path.resolve(at) === path.resolve(ctx.root)) return stays('this command runs in it: start it from another folder');
  const git = gitIn(ctx, at);
  if (!isSigned({ root: at, git }, mark)) return stays('`area` never ran in it, so nothing says that it was made for this task: remove it by hand');
  if (folder && folderNow({ root: at, kernel: ctx.kernel, git }, folder, mark).status === 'refused') return stays('the folder of the task there was not made by this command');
  // git would start the filter to compare a file, and a filter is a program.
  if (ctx.kernel.namedByProject(at, ctx.kernel.FILTERS)) return stays('its git settings name a program, so nobody looked for work that is not committed');
  const status = git(['status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none']);
  if (!status.ok) return stays('git could not say whether it holds work that is not committed');
  if (status.out.length) return stays('it holds work that is not committed');
  const ignored = ignoredIn(git, folder);
  if (!ignored) return stays('git could not name the files that it ignores there, and they would go with it');
  if (ignored.length > MOST_NAMES || ignored.some((n) => !whole(n))) return stays(`it holds ${ignored.length} files and folders that git ignores, more than can be shown before a yes: look at them, and remove it by hand`);
  const unpushed = unpushedIn(git);
  return unpushed === null ? stays('git could not say whether its commits are on a remote') : { path: at, ignored, unpushed, reason: null };
}

const hasMore = (w) => w.ignored.length > 0 || w.unpushed > 0;

function removeWorktree(ctx, git, seen, own) {
  const answer = (status, reason) => ({ path: seen.path, status, ignored: seen.ignored, unpushed: seen.unpushed, reason });
  const kept = (reason) => answer('kept', reason);
  if (seen.reason) return kept(seen.reason);
  const now = lookAt(ctx, seen.path, own);
  if (now.reason) return kept(now.reason);
  const later = now.ignored.filter((n) => !seen.ignored.includes(n));
  if (later.length) return kept(`git ignores something there that was not shown before the yes: ${later[0]}`);
  if (now.unpushed > seen.unpushed) return kept('it has a commit that was not there before the yes');
  return git(['worktree', 'remove', seen.path]).ok ? answer('removed', null) : kept('git did not remove it');
}

/** { no } when nothing may go, or { read }: whether a person answered after the list was shown. Every name is shown whole. */
async function asked(ctx, { database, folders, trees }, yes) {
  ctx.tell('This removes, and nobody can bring it back:');
  for (const w of trees) {
    ctx.tell(`  the worktree ${whole(w.path) ?? '(a path that is too long)'}${w.ignored.length ? ', and in it these, which git ignores and which are in no commit:' : ', which holds nothing that git ignores'}`);
    for (const name of w.ignored) ctx.tell(`    ${whole(name)}`);
    if (w.unpushed) ctx.tell(`    its branch has ${w.unpushed} commits that are on no remote: the branch stays in this clone, and is their only copy`);
  }
  if (database) ctx.tell(`  the database ${database}`);
  for (const f of folders) ctx.tell(`  the folder ${whole(f) ?? '(a path that is too long)'}, with everything in it`);
  // With --yes a person at a terminal is asked only for what --yes is not enough for.
  if (yes && !(ctx.person.interactive && trees.some(hasMore))) return { no: null, read: false };
  if (!ctx.person.interactive) return { no: 'nothing was removed: nobody is there to say yes. When a person read the list and said it, write --yes' };
  return saysYes(await ctx.person.ask('Remove it? Write yes: ')) ? { no: null, read: true } : { no: 'nothing was removed: the answer was not yes' };
}

function dropDatabase(o, now) {
  if (!now) return null;
  const { name } = o.area.database;
  if (now.status !== 'there') return { name, reason: null, ...now };
  const gone = o.tool.drop(name);
  return gone.ok ? { name, status: 'removed', reason: null } : { name, status: 'could-not-measure', reason: `the database ${name} was not removed: ${gone.reason}` };
}

const folderLine = ({ path: at = null, status, reason = null }) => ({ path: at, status, reason });

export async function clean(ctx, { key: item, yes = false }) {
  const o = opened(ctx, 'clean', item);
  if (o.stop) return o.stop;
  const places = worktreesOf(o.git, item);
  if (!places) return end('clean', { item, worktrees: [] }, 'could-not-measure', 'git could not name the worktrees of this clone');
  const own = { folder: o.area.folder ?? null, mark: o.area.mark };
  const roots = own.folder ? [...new Set([ctx.root, ...places].map((p) => path.resolve(p)))].filter((r) => fs.existsSync(r)) : [];
  const each = (act) => roots.map((root) => act({ root, kernel: ctx.kernel, git: gitIn(ctx, root) }, own.folder, own.mark));
  // It looks at everything before it asks, and changes nothing until then.
  const before = { database: o.area.database ? databaseNow(o) : null, folders: each(folderNow), trees: places.map((at) => lookAt(ctx, at, own)) };
  const goes = { database: before.database?.status === 'there' ? o.area.database.name : null, folders: before.folders.filter((f) => f.status === 'there').map((f) => f.path), trees: before.trees.filter((w) => !w.reason) };
  let read = false;
  if (goes.database || goes.folders.length || goes.trees.length) {
    const said = await asked(ctx, goes, yes);
    read = said.read;
    if (said.no) return end('clean', { item, database: before.database && { name: o.area.database.name, reason: null, ...before.database }, files: before.folders.filter((f) => f.status !== 'absent').map(folderLine), worktrees: before.trees.map((w) => ({ path: w.path, status: 'kept', ignored: w.ignored, unpushed: w.unpushed, reason: w.reason })) }, 'refused', said.no);
  }
  const folders = each(removeFolder);
  const database = dropDatabase(o, before.database);
  const unread = 'it holds files that git ignores, or commits that are on no remote, and --yes is not enough for those: run this at a terminal, read the list and answer';
  const worktrees = before.trees.map((w) => removeWorktree(ctx, o.git, !w.reason && hasMore(w) && !read ? { ...w, reason: unread } : w, own));
  const more = { item, database, files: folders.filter((f) => f.status !== 'absent').map(folderLine), worktrees };
  const bad = problemOf([...folders, database]);
  if (bad) return end('clean', more, bad.status, bad.reason);
  const kept = worktrees.find((w) => w.status === 'kept');
  return kept ? end('clean', more, 'kept', `${kept.path} stays: ${kept.reason}`) : end('clean', more, 'cleaned');
}
