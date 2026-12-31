/**
 * What each git command does to the configuration files of a repository, one command after the other, without running
 * any. A "world" is the state of those files alone: their content (object ids, null for absent) in the working tree,
 * in the index and in HEAD, the stashes this command line made, and what is no longer known.
 *
 * `git stash && git stash pop` on a configuration nobody touched changes nothing, and this shows it: the first command
 * puts nothing of it away, so the second brings nothing back. Where a step makes content that cannot be known before it
 * runs (a pull, a merge), the files get an id of their own that equals no other: what was equal stays equal.
 *
 * A step that is not known here gives no world at all, and the caller asks a person.
 * Node standard library only.
 */
import { VALUED, coveredBy, options, treeWrite } from './git-tree-writes.mjs';
import { NoAnswer } from './git-layer-facts.mjs';
import { optionValues } from './shell-tokens.mjs';

/** Subcommands that leave the working tree, the index, HEAD, the branches and the stashes as they are. */
const CHANGE_NOTHING = new Set(['status', 'diff', 'log', 'show', 'blame', 'annotate', 'grep', 'ls-files', 'ls-tree', 'ls-remote', 'cat-file', 'rev-parse', 'rev-list',
  'check-ignore', 'check-attr', 'describe', 'shortlog', 'whatchanged', 'diff-tree', 'diff-index', 'diff-files', 'name-rev', 'merge-base', 'cherry', 'range-diff',
  'for-each-ref', 'push', 'help', 'version', 'gc', 'fsck', 'count-objects', 'archive', 'format-patch', 'notes', 'submodule', 'var', 'prune']);
/** Does this subcommand leave all of that alone? */
export const changesNothing = (sub, rest) => CHANGE_NOTHING.has(sub)
  || (sub === 'reflog' && !['expire', 'delete', 'drop'].includes(rest[0]))
  || (sub === 'config' && (/^(?:get|list|--get.*|--list|-l)$/.test(rest[0] ?? '') || rest.some((a) => /^(?:user|author|committer|color|advice)\./.test(a))))
  || (sub === 'worktree' && !rest.some((a) => /^-[a-z]*B/.test(a)))
  || (sub === 'remote' && !/^(?:update|add|rename|rm|remove|set-branches|prune)$/.test(rest[0] ?? ''));
/** A refspec with a colon, or an option for it, lets a fetch move the branches that are here. */
const movesRefs = (rest) => rest.some((a) => (/^[^-].*:/.test(a) && !/:\/\/|^[\w.-]+@/.test(a)) || /^--(?:update-head-ok|refmap|mirror)/.test(a) || /^-[a-z]*u/.test(a));
/** `git -c KEY=VALUE`: only settings that say who commits or how the output looks. */
const harmlessGlobals = (words) => optionValues(words, ['-c']).every((v) => /^(?:user|author|committer|color|advice|commit\.gpgsign)\b/i.test(v));
let made = 0;
/** Content that nothing here can know. */
const fresh = () => { made += 1; return `new:${made}`; };
const all = (n, value) => Array.from({ length: n }, () => (typeof value === 'function' ? value() : value));

/** The state before the first command, as git has it now. */
export const firstWorld = (facts) => ({
  work: facts.work(), index: facts.index(), head: facts.exists('HEAD') ? facts.inCommit('HEAD') : all(facts.mine().length, null),
  at: 'HEAD', parent: null, previous: null, branch: undefined, refs: {}, stashes: [], dropped: 0, moved: false, fetched: false, stale: false,
});

/** The files of the commit `rev` names in this world; null when the commit is not there, undefined when it cannot be told. */
function commit(w, rev, facts) {
  const inRepository = (name) => (facts.exists(name) ? facts.inCommit(name) : null);
  if (typeof rev !== 'string' || /[\s\0]/.test(rev) || FILLED_IN.test(rev)) return undefined;
  const fromHead = /^(?:HEAD|@)((?:~\d*|\^)*)$/.exec(rev);
  if (fromHead) {
    let back = [...fromHead[1].matchAll(/~(\d*)|\^/g)].reduce((n, m) => n + (m[1] ? Number(m[1]) : 1) * (m[0] === '~0' ? 0 : 1), 0);
    let node = w;
    while (back > 0 && node.parent) { node = node.parent; back -= 1; }
    if (back === 0) return node.head;
    return node.at === null ? undefined : inRepository(`${node.at}~${back}`);
  }
  if (rev === '-' || rev === '@{-1}') return w.previous ? w.previous.head : inRepository('@{-1}');
  if (/^[0-9a-f]{40}$/.test(rev)) return inRepository(rev);
  if (w.stale || ((w.moved || w.fetched) && (/[@:]|^stash/.test(rev) || /^[A-Z_]*HEAD/.test(rev)))) return undefined;
  const base = rev.replace(/^(?:refs\/)?heads\//, '').split(/[~^]/)[0];
  if (Object.hasOwn(w.refs, base)) return base === rev.replace(/^(?:refs\/)?heads\//, '') && w.refs[base] ? w.refs[base] : undefined;
  // A fetch moves the remote's branches, not the ones here nor a tag that is already here.
  if (w.fetched) { const local = [`refs/heads/${rev}`, `refs/tags/${rev}`].find(facts.exists); return local ? facts.inCommit(local) : undefined; }
  return inRepository(rev);
}

/** The world after HEAD moved to `head`: the branch it is on moved with it. */
function withHead(w, head, more, facts) {
  const branch = w.branch === undefined ? facts.branch() : w.branch;
  return { ...w, moved: true, head, ...more, branch, refs: branch ? { ...w.refs, [branch]: w.refs[branch] && more.known ? head : null } : w.refs, known: undefined };
}

/** A pull, a merge, a rebase: new content where the file was as committed; an edit nobody committed is kept by git, and so is a file it does not track. */
function merged(w, facts, { commits = true } = {}) {
  const next = all(w.head.length, fresh).map((id, i) => (w.head[i] === null && w.index[i] === null ? null : id));
  const clean = w.head.map((h, i) => w.work[i] === h && w.index[i] === h);
  const pick = (from) => from.map((v, i) => (clean[i] ? next[i] : v));
  return withHead(w, commits ? next : w.head, { work: pick(w.work), index: pick(w.index), at: commits ? null : w.at, parent: null }, facts);
}

/** What a switch without force does; null when git would refuse it. */
function switched(w, target, more, facts) {
  if (!target.every((t, i) => t === w.head[i] || t === w.index[i] || (w.work[i] === w.head[i] && w.index[i] === w.head[i]))) return null;
  const move = (from) => from.map((v, i) => (w.head[i] === target[i] || w.index[i] === target[i] ? v : target[i]));
  const previous = { head: w.head, branch: w.branch === undefined ? facts.branch() : w.branch };
  return { ...w, moved: true, head: target, work: move(w.work), index: move(w.index), parent: null, previous, ...more };
}

/** A word with a variable or a substitution in it. */
const FILLED_IN = /[$`\uFFFC-\uFFFF]/;
const NOTHING = (w) => ({ ok: [w], fail: [w] });

/** Which files a list of paths covers: one answer, or both when a word of it is filled in later. */
function covers(specs, facts, cwd) {
  const mine = facts.mine();
  const one = (list) => { const hit = coveredBy(list, mine, cwd, facts.top); if (hit === null) throw new NoAnswer('no answer'); return mine.map((f) => hit.includes(f)); };
  const sure = specs?.filter((s) => !FILLED_IN.test(s));
  if (sure?.length === specs?.length) return [one(specs)];
  return [all(mine.length, true), sure.length ? one(sure) : all(mine.length, false)];
}

function add(w, rest, facts, cwd) {
  const o = options(rest, VALUED.add);
  if (o.has('n', 'dry-run')) return NOTHING(w);
  const paths = [...o.positional, ...o.after];
  const chosen = o.has('p', 'patch', 'i', 'interactive', 'e', 'edit', 'N', 'intent-to-add', 'refresh', 'renormalize') || o.value('--pathspec-from-file', '--chmod') !== undefined;
  if (!paths.length && !chosen && !o.has('A', 'all', 'u', 'update')) return NOTHING(w);
  const leftOut = facts.ignored();
  const next = covers(chosen || !paths.length ? null : paths, facts, cwd).map((mask) => ({ ...w,
    index: w.index.map((id, i) => {
      if (!mask[i] || id === w.work[i] || (id === null && (o.has('u', 'update') || (leftOut[i] && !o.has('f', 'force'))))) return id;
      return chosen ? fresh() : w.work[i];
    }) }));
  return { ok: next, fail: [w, ...next] };
}

function commits(w, rest, facts, cwd) {
  const o = options(rest, VALUED.commit);
  if (o.has('dry-run', 'porcelain', 'short', 'long')) return NOTHING(w);
  const paths = [...o.positional, ...o.after];
  const chosen = o.has('p', 'patch', 'interactive') || o.value('--pathspec-from-file') !== undefined;
  const everything = o.has('a', 'all');
  const next = covers(paths.length ? paths : null, facts, cwd).map((mask) => {
    const taken = w.index.map((id, i) => (id !== w.work[i] && (chosen || ((everything || paths.length) && mask[i] && id !== null)) ? (chosen ? fresh() : w.work[i]) : id));
    const only = paths.length > 0 && !o.has('i', 'include');
    const head = taken.map((id, i) => (only && !mask[i] ? w.head[i] : id));
    const parent = o.has('amend') ? w.parent : { head: w.head, at: w.at, parent: w.parent };
    return withHead(w, head, { index: taken, at: null, parent, known: true }, facts);
  });
  return { ok: next, fail: [w] };
}

function resets(w, rest, facts, cwd) {
  const o = options(rest, VALUED.reset);
  if (o.has('p', 'patch') || o.value('--pathspec-from-file') !== undefined) return { ok: [{ ...w, index: all(w.index.length, fresh) }], fail: [w] };
  let [rev = 'HEAD', ...paths] = o.positional;
  let target = commit(w, rev, facts);
  if (target === null && !o.has('hard', 'soft', 'merge', 'keep', 'mixed')) { paths = o.positional; rev = 'HEAD'; target = w.head; } // a path, not a commit
  if (target === undefined) target = all(w.head.length, fresh);
  if (target === null) return { ok: [], fail: [w] };
  paths = [...paths, ...o.after];
  if (paths.length) {
    const next = covers(paths, facts, cwd).map((mask) => ({ ...w, index: w.index.map((id, i) => (mask[i] ? target[i] : id)) }));
    return { ok: next, fail: [w] };
  }
  const index = o.has('soft') ? w.index : target;
  return { ok: [withHead(w, target, { index, at: null, parent: null }, facts)], fail: [w] };
}

/** `git checkout BRANCH`, `git switch BRANCH`, with or without a new branch, and never with force. */
function switches(w, sub, rest, facts) {
  const o = options(rest, VALUED[sub]);
  if (o.has('p', 'patch', 'm', 'merge', 'ours', 'theirs')) return null;
  const name = o.value('-b', '-B', '-c', '-C', '--create', '--force-create');
  if (o.value('--orphan') !== undefined) return { ok: [{ ...w, moved: true, head: all(w.head.length, null), at: null, parent: null, branch: o.value('--orphan'), refs: { ...w.refs, [o.value('--orphan')]: null } }], fail: [w] };
  const [word] = o.positional;
  if (name === undefined && word === undefined) return NOTHING(w);
  const target = commit(w, word ?? 'HEAD', facts);
  const detached = o.has('d', 'detach');
  const branch = name ?? (detached || word === undefined ? null : word === '-' || word === '@{-1}' ? w.previous?.branch ?? null : word);
  const place = { branch, at: null, refs: name === undefined ? w.refs : { ...w.refs, [name]: target ?? null } };
  if (word === undefined) return { ok: [{ ...w, ...place, at: w.at, parent: w.parent, moved: true, previous: { head: w.head, branch: w.branch === undefined ? facts.branch() : w.branch } }], fail: [w] };
  // Not here yet: git makes the branch from the remote's one of the same name, or stops.
  const next = target ? switched(w, target, place, facts) : { ...merged(w, facts), ...place, stale: true };
  return { ok: next ? [next] : [], fail: [w] };
}

/** The stash a word means: `{ own }` one of this command line, `{ rev }` one that was there, null when there is none. */
function stashOf(w, word, facts) {
  const m = /^(?:(?:refs\/)?stash(?:@\{(\d+)\})?|(\d+))$/.exec(word ?? 'stash');
  if (!m) return { rev: word };
  const n = Number(m[1] ?? m[2] ?? 0);
  if (n < w.stashes.length) return { own: n };
  if (w.dropped === null) return { rev: '' };
  const rev = `stash@{${n - w.stashes.length + w.dropped}}`;
  // Only the last stash is kept under its name when the list of the others is gone.
  return facts.exists(rev) || facts.exists(`refs/${rev}`) ? { rev } : null;
}

/** The world without the stash `which`; without knowing the others once a stash in the middle was taken away. */
const without = (w, which) => {
  if (which.own !== undefined) return { ...w, moved: true, stashes: w.stashes.filter((_, i) => i !== which.own) };
  return { ...w, moved: true, dropped: which.rev === `stash@{${w.dropped}}` ? w.dropped + 1 : null };
};

/** Would bringing this stash back change a file? Throws when that cannot be known. */
function brings(w, which, plan, facts) {
  if (which.own !== undefined) {
    const s = w.stashes[which.own];
    return s.tree.some((t, i) => t !== s.base[i] || s.untracked[i] !== null || (plan.index && s.staged[i] !== s.base[i]) || (plan.branch && w.work[i] !== s.base[i]));
  }
  if (!facts.exists(which.rev)) throw new NoAnswer('no such stash');
  const [base, staged, untracked] = ['^1', '^2', '^3'].map((p) => (facts.exists(which.rev + p) ? facts.inCommit(which.rev + p) : all(w.work.length, null)));
  return facts.inCommit(which.rev).some((t, i) => t !== base[i] || untracked[i] !== null || (plan.index && staged[i] !== base[i]) || (plan.branch && w.work[i] !== base[i]));
}

function stashes(w, plan, facts, cwd) {
  const { work, index, head } = w;
  if (plan.source === 'stash') {
    const which = stashOf(w, plan.ref, facts);
    if (which === null) return { ok: [], fail: [w] }; // there is none: git says so and writes nothing
    if (brings(w, which, plan, facts)) return { changes: true };
    const next = plan.drop || plan.branch ? without(w, which) : w;
    return { ok: [plan.branch ? { ...next, head: all(work.length, fresh), at: null, parent: null, stale: true } : next], fail: [w] };
  }
  const [mask] = covers(plan.specs, facts, cwd);
  const leftOut = facts.ignored();
  const loose = work.map((id, i) => index[i] === null && head[i] === null && id !== null && (plan.all || (plan.untracked && !leftOut[i])));
  const changes = work.some((id, i) => {
    if (!mask[i]) return false;
    if (plan.staged) return index[i] !== head[i];
    if (index[i] !== null || head[i] !== null) return plan.keep ? id !== index[i] : id !== head[i];
    return loose[i];
  });
  if (changes) return { changes: true };
  const put = { base: head, tree: work.map((id, i) => (index[i] === null && head[i] === null ? null : mask[i] ? id : index[i])), staged: index, untracked: all(work.length, null) };
  const after = { ...w, moved: true, index: plan.keep ? index : index.map((id, i) => (mask[i] ? head[i] : id)), stashes: [put, ...w.stashes] };
  // With nothing else to put away git makes no stash, and says so without failing.
  return { ok: [after, w], fail: [w] };
}

/** A command that writes files of the working tree: `{ changes: true }` when a configuration file would not stay as it is. */
function writes(w, plan, facts, cwd) {
  const { work, index, head } = w;
  if (plan.source === 'push' || plan.source === 'stash') return stashes(w, plan, facts, cwd);
  if (plan.source === 'unknown') return { changes: true };
  let { rev, specs } = plan;
  let target = null;
  if (plan.source === 'rev-or-index') { target = commit(w, rev, facts); if (target === null) rev = undefined; else specs = specs.slice(1); }
  else if (rev !== undefined) { target = commit(w, rev, facts); if (target === null) throw new NoAnswer('no such commit'); }
  if (rev !== undefined && target === undefined) return { changes: true };
  const [mask] = covers(specs, facts, cwd);
  const on = (test) => work.some((id, i) => mask[i] && test(id, i));
  if (plan.source === 'clean') {
    const leftOut = facts.ignored();
    return on((id, i) => index[i] === null && id !== null && (plan.onlyIgnored ? leftOut[i] : plan.ignored || !leftOut[i])) ? { changes: true } : NOTHING(w);
  }
  if (plan.source === 'rm') return on((id, i) => index[i] !== null && id !== null) ? { changes: true } : NOTHING(w);
  if (rev === undefined) return on((id, i) => index[i] !== null && index[i] !== id) ? { changes: true } : NOTHING(w);
  const overlay = plan.overlay || plan.source === 'rev-or-index';
  if (on((id, i) => (target[i] !== null ? target[i] !== id : !overlay && index[i] !== null && id !== null))) return { changes: true };
  // Moved by force: which branch it is on now is not followed, so no name of a branch is trusted after it.
  if (plan.moves) return { ok: [{ ...withHead(w, target, { index: target, at: null, parent: null }, facts), stale: w.stale || plan.leaves }], fail: [w] };
  return { ok: [{ ...w, index: index.map((id, i) => (mask[i] && target[i] !== null ? target[i] : id)) }], fail: [w] };
}

/** `git checkout WORD`: a path when WORD covers a configuration file, else a branch, taken by force or not. */
function branchOrPath(plan, facts, cwd) {
  if (plan.source !== 'branch-or-path') return plan;
  if (covers(plan.specs, facts, cwd)[0].includes(true)) return { source: 'index', specs: plan.specs };
  return plan.force ? { source: 'rev', rev: plan.word, specs: null, overlay: false } : null;
}

/**
 * One git command in one world: `{ ok, fail }`, the worlds after it when it works and when it does not;
 * `{ changes: true }` when it would write a configuration file; null when it is not known what it does.
 */
export function after(w, { git: { sub, rest }, args }, facts, cwd) {
  if (!harmlessGlobals(args.slice(0, args.length - rest.length - 1))) return null;
  const typed = treeWrite(sub, rest);
  const plan = typed && branchOrPath(typed, facts, cwd);
  if (plan) {
    const moves = plan.source === 'rev' && plan.specs === null;
    return writes(w, { ...plan, moves, leaves: moves && sub !== 'reset', drop: rest[0] === 'pop' }, facts, cwd);
  }
  switch (sub) {
    case 'add': case 'stage': return add(w, rest, facts, cwd);
    case 'commit': return commits(w, rest, facts, cwd);
    case 'reset': return resets(w, rest, facts, cwd);
    case 'checkout': case 'switch': return switches(w, sub, rest, facts);
    case 'fetch': return movesRefs(rest) ? null : { ok: [{ ...w, fetched: true }], fail: [{ ...w, fetched: true }] };
    case 'restore': { // --staged alone
      const o = options(rest, VALUED.restore);
      const target = commit(w, o.value('-s', '--source') ?? 'HEAD', facts) ?? all(w.head.length, fresh);
      return { ok: covers([...o.positional, ...o.after], facts, cwd).map((mask) => ({ ...w, index: w.index.map((id, i) => (mask[i] ? target[i] : id)) })), fail: [w] };
    }
    case 'rm': { // --cached
      const o = options(rest, VALUED.rm);
      if (o.has('n', 'dry-run')) return NOTHING(w);
      return { ok: covers([...o.positional, ...o.after], facts, cwd).map((mask) => ({ ...w, index: w.index.map((id, i) => (mask[i] ? null : id)) })), fail: [w] };
    }
    case 'pull': case 'merge': case 'rebase': case 'cherry-pick': case 'revert': {
      const o = options(rest, ['-m', '-s', '-X', '--strategy', '--strategy-option', '--onto', '--mainline', '-F']);
      if (movesRefs(rest) && sub === 'pull') return null;
      if (o.has('exec') || rest.some((a) => /^-[a-z]*x/.test(a) && sub === 'rebase')) return null;
      const next = merged(w, facts, { commits: !o.has('squash', 'no-commit') && !(o.has('n') && sub !== 'pull' && sub !== 'merge' && sub !== 'rebase') });
      const seen = sub === 'pull' ? { ...next, fetched: true } : next;
      return { ok: [seen, sub === 'pull' ? { ...w, fetched: true } : w], fail: [w, seen] };
    }
    case 'stash': {
      const [verb] = rest;
      if (verb === 'list' || verb === 'show' || verb === 'create') return NOTHING(w);
      if (verb === 'clear') return { ok: [{ ...w, moved: true, stashes: [], dropped: Infinity }], fail: [w] };
      if (verb !== 'drop') return null;
      const which = stashOf(w, rest.slice(1).find((a) => !a.startsWith('-')), facts);
      return which === null ? { ok: [], fail: [w] } : { ok: [without(w, which)], fail: [w] };
    }
    case 'branch': case 'tag': {
      const o = options(rest, ['-m', '-F', '-u', '--set-upstream-to', '--contains', '--no-contains', '--merged', '--no-merged', '--points-at', '--sort', '--format', '--message']);
      if (sub === 'branch' && rest.some((a) => /^-[a-zA-Z]*[mMcC]|^--(?:move|copy)/.test(a))) return { ok: [{ ...w, stale: true }], fail: [w] };
      if (!o.positional.length || o.has('l', 'list')) return NOTHING(w);
      const [name, start = 'HEAD'] = o.positional;
      const gone = o.has('d', 'D', 'delete');
      const refs = { ...w.refs, ...(gone ? Object.fromEntries(o.positional.map((n) => [n, null])) : { [name]: commit(w, start, facts) ?? null }) };
      return { ok: [{ ...w, refs }], fail: [w] };
    }
    case 'mv': return covers(options(rest).positional, facts, cwd).some((mask) => mask.includes(true)) ? null : NOTHING(w);
    default: return changesNothing(sub, rest) ? NOTHING(w) : null;
  }
}
