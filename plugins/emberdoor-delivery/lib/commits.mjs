/**
 * What one look asks git about commits: who came from whom, and what differs between them. Node standard library only.
 *
 *   openCommits(git) -> {
 *     settle(wanted, answer)   [answer(x)] for each of `wanted`. `answer` runs more than once: what it asks below and is not
 *                              known is noted, all of it is asked of git together, and it runs again. While `waits()` is
 *                              true an answer is not final, and what it gives is dropped. When git cannot give the
 *                              history of them all, only the first one is answered, and null is for not even that one.
 *                              It asks a few times at most: an answer that is still waited for then is one that git cannot give
 *     waits()                  did this answer ask for something that is not known yet? What the others wait for is not meant
 *     isPartial()              does this clone bring files from the network when they are asked for?
 *     hasMerge(commit), hasCommit(commit)     is it here? A merge is also one that `isIn` and `lineTo` look for
 *     isIn(merge, commit)      is the merge in the history of the commit, or the same one?
 *     parentOf(commit)         the first parent, or null
 *     lineTo(merge, commit)    the commits between them: lib/touched.mjs says which line
 *     changed(from, to)        what differs, names followed (lib/diff.mjs); `null` as `from` is a tree with nothing in it
 *     hunks(from, to)          the hunks between two files
 *   }
 *
 * A process for each question would grow with the tasks, the releases and the commits, and a person waits for each
 * one. Here a look takes the same few, whatever it has to compare: the history with the trees of its commits, all
 * the differences, all the hunks. The answers are git's own, as they were when each was asked for alone.
 *
 * The history is read from the oldest of the merges on, so a long one before it costs nothing. Nothing is kept
 * after the look: a commit never changes, but the clone may get more of them.
 */
import { createHash } from 'node:crypto';
import { HERE, changedInEach, hunksOf, hunksOfEach, text } from './diff.mjs';
import { inBatch, isCommit } from './objects.mjs';

const lines = (r) => text(r).split('\n').filter(Boolean);
const noNeeds = () => ({ merges: new Set(), commits: new Set(), diffs: new Map(), hunks: new Map() });
/** Names as git lists them, one byte to a character, and compared here: a name can hold any byte, and a pattern of git does not match each of them. */
const PARTIAL = /^(?:extensions\.partialclone|remote\..*\.promisor)$/s;
const namesPartial = (r) => !r.ok || text(r).split('\0').some((name) => PARTIAL.test(name));
const keyOf = (from, to) => `${from} ${to}`;
/** The name of a tree with nothing in it, which git knows without having it. */
const emptyTree = (id) => createHash(id.length === 40 ? 'sha1' : 'sha256').update('tree 0\0').digest('hex');

/** Which of these are commits of this clone: Map(name -> id), which differ only for the name of a tag. */
function whichAreHere(git, names) {
  const r = git(['cat-file', '--batch-check'], { ...HERE, input: names.map((c) => `${isCommit(c)}\n`).join('') });
  if (!r.ok) return null;
  const found = lines(r);
  if (found.length !== names.length) return null;
  return new Map(names.flatMap((c, i) => { const [id, type] = found[i].split(' '); return type === 'commit' ? [[c, id]] : []; }));
}

/** So many names fit on one command line: Windows starts no process with a longer one than 32,767 characters. */
const ON_ONE_LINE = 400;
/**
 * A commit from which all the merges come, or null. One of them, when there is only one. `merge-base` reads no names
 * from its input, so they go in parts, each with the commit that was found for the ones before.
 */
function beforeAll(git, merges) {
  let found = merges[0] ?? null;
  for (let i = 1; found && i < merges.length; i += ON_ONE_LINE) {
    const r = git(['merge-base', '--octopus', found, ...merges.slice(i, i + ON_ONE_LINE)], HERE);
    found = r.ok ? lines(r)[0] ?? null : null;
  }
  return found;
}

/** The history of `commits` back to `oldest`: Map(id -> { tree, parents, edge }). `edge`: older than that, and only its tree is known. */
function historyOf(git, commits, oldest) {
  const input = `${[...commits, ...(oldest ? [`^${oldest}^@`] : [])].join('\n')}\n`;
  const r = git(['rev-list', '--parents', '--boundary', '--format=%T', '--stdin'], { ...HERE, input });
  if (!r.ok) return null;
  const found = lines(r);
  const nodes = new Map();
  for (let i = 0; i + 1 < found.length; i += 2) {
    const [, name, ...parents] = found[i].split(' ');
    const edge = name.startsWith('-');
    nodes.set(edge ? name.slice(1) : name, { tree: found[i + 1], parents, edge });
  }
  return nodes;
}

/** Everything reached from `start` with `next`, itself included. */
function reached(start, next) {
  const found = new Set([start]);
  for (const at of found) for (const x of next(at)) found.add(x);
  return found;
}

/** An answer asks for the history, for more of it, for the differences and for the hunks. Four rounds are the most that a story of the tests takes. */
const ROUNDS = 10;

export function openCommits(git) {
  const diffs = new Map();
  const hunks = new Map();
  const before = new Map();
  let nodes = new Map();
  let ids = new Map();
  let need = noNeeds();
  /** Every commit that this round asked about, also the ones that are known. */
  let asked = { merges: new Set(), commits: new Set() };
  /** Of the answer that is being given now. */
  let isWaiting = false;
  let partial = null;

  const idOf = (c) => ids.get(c) ?? c; // another one only for the name of a tag
  const nodeOf = (c) => nodes.get(idOf(c)) ?? null;
  /** The commits in the history of one, as far as it was read. */
  const historyIn = (c) => {
    const id = idOf(c);
    if (!before.has(id)) before.set(id, reached(id, (at) => nodes.get(at)?.parents ?? []));
    return before.get(id);
  };

  /** The ones that are known are read again with the new ones: a history in two parts would have a gap between them. */
  function loadHistory() {
    const merges = [...asked.merges];
    const all = [...new Set([...merges, ...asked.commits])];
    before.clear();
    // Mostly all of them are here, and then the history says it: git refuses to give one from a commit that is not.
    const oldest = beforeAll(git, merges);
    const whole = oldest && historyOf(git, all, oldest);
    if (whole && all.every((c) => whole.has(c))) {
      nodes = whole;
      ids = new Map(all.map((c) => [c, c]));
      return true;
    }
    const here = whichAreHere(git, all);
    const there = (list) => [...new Set(list.filter((c) => here?.has(c)).map((c) => here.get(c)))];
    const found = here?.size ? historyOf(git, there(all), beforeAll(git, there(merges))) : new Map();
    ids = new Map(all.map((c) => [c, here?.get(c) ?? null]));
    nodes = found ?? new Map();
    return Boolean(here && found);
  }

  function loadDifferences() {
    const pairs = [...need.diffs].filter(([key]) => !diffs.has(key));
    const found = pairs.length ? changedInEach(git, pairs.map(([, pair]) => pair)) : [];
    pairs.forEach(([key], i) => diffs.set(key, found[i]));
    const files = [...need.hunks].filter(([key]) => !hunks.has(key));
    const each = files.length ? hunksOfEach(git, files.map(([, pair]) => pair)) : [];
    files.forEach(([key], i) => hunks.set(key, each[i]));
  }

  const known = (c, kind) => {
    asked[kind].add(c);
    // One that the history already has need not be asked for. At its edge, and for what is older, a way to a merge may be missing.
    const node = nodeOf(c);
    if (node && !node.edge) return true;
    if (ids.has(c) && (kind === 'commits' || ids.get(c) === null)) return ids.get(c) !== null;
    need[kind].add(c);
    isWaiting = true;
    return false;
  };

  /** The answers, or null when git could not give the history, or keeps giving one in which the same commits are missing. */
  const answersTo = (wanted, answer) => {
    for (let round = 0; round < ROUNDS; round += 1) {
      need = noNeeds();
      asked = { merges: new Set(), commits: new Set() };
      let isWhole = true;
      const answers = wanted.map((x) => {
        isWaiting = false;
        const given = answer(x);
        isWhole &&= !isWaiting;
        return given;
      });
      if (isWhole) return answers;
      if (!need.merges.size && !need.commits.size) loadDifferences();
      else if (!loadHistory()) break;
    }
    ids = new Map();
    return null;
  };

  /** What is known of a pair, or null while it is not: then it is noted for the next round. */
  const ofPair = (kind, kept, from, to) => {
    const key = keyOf(from, to);
    if (kept.has(key)) return kept.get(key);
    need[kind].set(key, { from, to });
    isWaiting = true;
    return null;
  };

  return {
    waits: () => isWaiting,
    settle: (wanted, answer) => answersTo(wanted, answer) ?? (wanted.length > 1 ? answersTo(wanted.slice(0, 1), answer) : null),
    /** A clone that left files out brings each one from the network when it is asked for, and not every git can be told not to. */
    isPartial() {
      partial ??= namesPartial(git(['config', '--list', '--name-only', '-z'], HERE));
      return partial;
    },
    hasMerge: (c) => known(c, 'merges'),
    hasCommit: (c) => known(c, 'commits'),
    parentOf: (c) => nodeOf(c)?.parents[0] ?? null,
    isIn: (merge, commit) => historyIn(commit).has(idOf(merge)),
    lineTo(merge, commit) {
      const on = historyIn(commit);
      const children = new Map();
      for (const id of on) for (const p of nodes.get(id)?.parents ?? []) children.set(p, [...(children.get(p) ?? []), id]);
      const between = reached(merge, (at) => (children.get(at) ?? []).filter((c) => on.has(c)));
      return new Map([...between].filter((c) => c !== merge).map((c) => [c, nodes.get(c).parents]));
    },
    changed(from, to) {
      const [was, is] = [from === null ? emptyTree(to) : nodeOf(from)?.tree, nodeOf(to)?.tree];
      if (!was || !is) return null;
      return was === is ? [] : ofPair('diffs', diffs, was, is);
    },
    hunks: (from, to) => (from === to ? [] : ofPair('hunks', hunks, from, to)),
  };
}
