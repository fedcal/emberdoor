/**
 * The folders a command can be in at each of its parts (lib/shell-writes.mjs judges a name in every one of them).
 *
 * `state.cwd` is the folder after every `cd` before it. `state.places` holds the others that count now, and
 * `state.waiting` those that count once a chain of `&&` ends, because what follows `cd a &&` runs only in `a`.
 * Another folder counts where the command does not say for certain that a `cd` took effect:
 *  - the folder is not there, or is not told: the `cd` may fail and the shell stay where it was;
 *  - the `cd` may not run: behind `&&` or `||`, or in an `if`, a loop, a `case`, a function or a block;
 *  - the `cd` may be another shell's: in a pipe, or in a list that ends with `&`;
 *  - it is taken back: `popd`, `pushd` with no folder, `cd -`.
 * A `cd` inside `( … )` ends with it. `cd a || exit` leaves no other folder. `popd` and `cd -` go back to the folders
 * before the change they undo.
 *
 * A script that goes through many packages must not count more folders with each one. From a folder that does not hold
 * `packages/b`, `cd packages/b` fails when another of the folders holds it. When none does, the command may make it, and
 * it counts from the folders that are on the disk. `state.cwd` counts always, as the plain reading of every `cd`, which
 * does not follow `popd` and can lead to a folder that is not there when another one is. `state.unreal` says so, and then
 * nothing goes on from it.
 *
 * Not read: the second turn of a loop, whose first lines run where the first turn ended, and a folder that another
 * command changes (`z`, a script read with `.`), makes inside one it has made, or takes away before the `cd`.
 * A value with `$PWD` in it keeps the folders it was made in: madeIn() and noteMade().
 * Node standard library only; asks the disk only whether a folder is there, through the caller.
 */
import { step } from './judge-budget.mjs';
import { CD, changeDirectory } from './switchboard-write.mjs';

/** Folders that count at once beside `cwd`. */
const MAX_PLACES = 128;
/** What a part takes for each folder it can run in, beside the letters that are counted where they are read. */
const FOLDER_STEPS = 10;
/** Folders that a `pushd` keeps for its `popd`. */
const MAX_PUSHED = 64;
const OPENS = new Set(['if', 'while', 'until', 'for', 'select', 'case', '{', 'function', 'foreach']);
const CLOSES = new Set(['fi', 'done', 'esac', '}']);
const TURNS = new Set(['else', 'elif']);
/** Words before a command that are no part of it. */
const LEADS = new Set([...OPENS, ...CLOSES, ...TURNS, 'then', 'do', 'time', '!', 'coproc']);
const TAKES_BACK = new Set(['popd', 'pop-location']);
const PUSHES = new Set(['pushd', 'push-location']);
const LEAVES = new Set(['exit', 'return', 'break', 'continue', 'throw']);

/**
 * What collect() keeps of the folders, as a part of its state. `others`: `places` and `many` where the text begins.
 * `been`: every folder before a change. `blocks`: for each open block, the folders where it began and where its branches ended. `outer`: the same for
 * each open `(`. `list`: the folders where a list of commands began, for one that ends with `&`. `keep`: the folders of the session and of the project.
 * `old`: the folders `cd -` can go to. `pushed`: for each `pushd`, the folders before it, and whether it ran for `sure`.
 */
export const startFolders = (cwd, { places, many }, keep) => ({ cwd, keep, places: places.filter((p) => p !== cwd), many, waiting: [], been: [], old: [], pushed: [], unreal: false, blocks: [], outer: [], list: [cwd, ...places] });

/** The folders the command can be in now. */
const now = (state) => (state.unreal ? state.places : [state.cwd, ...state.places]);
const all = (state) => [...now(state), ...state.waiting];
/** The folders of some lists, each once. Past the limit some are left out, never those of `state.keep`, and `state.many` says that not all are known. */
function joined(state, ...lists) {
  const folders = [...new Set(lists.flat())];
  if (folders.length <= MAX_PLACES) return folders;
  state.many = true;
  return [...folders.filter((p) => state.keep.includes(p)), ...folders.filter((p) => !state.keep.includes(p))].slice(0, MAX_PLACES);
}
/** The folders beside `state.cwd`, which is one of them only where it is unreal. */
const setPlaces = (state, ...lists) => { state.places = joined(state, lists.flat().filter((p) => state.unreal || p !== state.cwd)); };
const count = (state, folders) => setPlaces(state, state.places, folders);
const open = (state) => state.blocks.push({ from: all(state), ends: [] });
/** Another branch of a block: it begins where the block began, and the block can end where the branch before it ended. */
function turn(state) {
  const block = state.blocks.pop();
  if (!block) return;
  state.blocks.push({ from: block.from, ends: joined(state, block.ends, all(state)) });
  count(state, block.from);
}
function close(state) {
  const { from, ends } = state.blocks.pop() ?? { from: [], ends: [] };
  count(state, [...from, ...ends]);
}

/** Keywords and brackets that stand before the command of a part, with the folders that count again because of them. */
function readLead(words, state, pwsh) {
  for (const word of words) {
    if (!LEADS.has(word)) break;
    if (CLOSES.has(word)) close(state);
    else if (TURNS.has(word)) turn(state);
    else if (OPENS.has(word)) open(state);
    if (['for', 'select', 'case', 'foreach'].includes(word)) return;
    if (word === 'function') break;
  }
  // PowerShell: `ForEach-Object { cd a }`.
  if (pwsh && words.includes('{') && words[0] !== '{') open(state);
}

/** Before a part of the command is read. `before`: what ended the part in front of it, undefined for the first. */
export function enterPart(words, { pre }, before, state, { pwsh, branches }) {
  for (const paren of pre) {
    if (paren === '(') state.outer.push({ cwd: state.cwd, places: state.places, waiting: state.waiting, blocks: [...state.blocks], old: state.old, pushed: state.pushed, unreal: state.unreal });
    else if (branches) {
      // The `)` behind a pattern of `case` closes no `(`: nothing is forgotten, and the folder before the `case` counts.
      const before = all(state);
      const was = state.outer.pop();
      if (was) Object.assign(state, { cwd: was.cwd, unreal: was.unreal });
      count(state, [...before, ...(was ? [...was.places, ...was.waiting] : [])]);
      turn(state);
    } else if (state.outer.length) Object.assign(state, state.outer.pop());
  }
  if (before !== undefined && before !== '&&') {
    count(state, state.waiting);
    state.waiting = [];
  }
  if (!['&&', '||', '|'].includes(before)) state.list = all(state);
  readLead(words, state, pwsh);
  step((state.places.length + 1) * FOLDER_STEPS);
}

const unique = (folders) => [...new Set(folders)];
const NOWHERE = [];
/**
 * The folders after a `popd`: those before the last `pushd`, and before the one in front of it when the last may not have
 * run. When none ran for sure, `popd` may have nothing to go back to, and the command stays `here`.
 */
function takeBack(state, here) {
  const folders = [];
  while (state.pushed.length) {
    const { from, sure } = state.pushed.at(-1);
    state.pushed = state.pushed.slice(0, -1);
    folders.push(...from);
    if (sure) return unique(folders);
  }
  return unique([...folders, ...here]);
}

/**
 * A part that changes the folder. `to(folder)`: where it goes from there. `told(folder)`: the `folders` a `to` with names in it
 * can be, and whether it is for `sure` one of them, or null. `home`: where a `cd` with no folder goes, null when that is not told. `isFolder(null)` is false.
 */
export function changeFolder(seg, { to: goes, told, before, after, next, home, isFolder }, state) {
  const from = all(state);
  const here = now(state);
  const mayNotRun = before === '&&' || (after === '||' && !LEAVES.has(next));
  const notHere = before === '||' || before === '|' || after === '|';
  const certain = !mayNotRun && !notHere && !state.blocks.length;
  if (TAKES_BACK.has(seg.name)) {
    const back = seg.operands.length || seg.args.length || !state.pushed.length ? null : state.pushed;
    const folders = back && takeBack(state, here);
    if (!folders) { state.pushed = []; count(state, state.been); return; }
    if (!certain) state.pushed = back.map((p) => ({ ...p, sure: false }));
    state.unreal = true;
    if (mayNotRun) state.waiting = joined(state, state.waiting, here);
    setPlaces(state, folders, notHere ? here : []);
    state.old = unique([...here, ...(certain ? [] : state.old)]).slice(-MAX_PLACES);
    return;
  }
  const to = seg.operands[0];
  const lastOne = /^(?:-|\$OLDPWD|\$\{OLDPWD\})$/.test(to ?? '') && !PUSHES.has(seg.name);
  const takenBack = lastOne || /^[+-]\d*$/.test(to ?? '') || (PUSHES.has(seg.name) && (!to || seg.args.includes('-n')));
  const moved = (cwd, word = goes(cwd)) => {
    if (!to && home) return home;
    const own = { ...state, cwd };
    changeDirectory(word, own);
    state.cdMentionedEmberdoor ||= own.cdMentionedEmberdoor;
    return own.cwd;
  };
  step((state.places.length + 1) * ((to ?? '').length + 1));
  const plain = moved(state.cwd);
  const known = here.map((cwd) => (takenBack ? null : told(cwd)));
  // Below a folder that is not there nothing is: `to` need not be worked out from it.
  const below = /^(?![-~/])[^$`\\:\ufffe]+$/.test(to ?? '') && !to.includes('..');
  const lists = new Map();
  const goesFrom = (cwd, i) => {
    if (!known[i]) return below && cwd !== null && cwd !== state.cwd && !isFolder(cwd) ? NOWHERE : [moved(cwd)];
    if (!lists.has(known[i])) lists.set(known[i], known[i].folders.map((word) => moved(cwd, word)));
    return lists.get(known[i]);
  };
  const there = here.map(goesFrom);
  const isThere = there.map((folders, i) => folders !== NOWHERE && folders.every(isFolder) && (known[i]?.sure ?? true));
  const someThere = there.some((folders) => folders.some(isFolder));
  const back = lastOne && state.old.length ? state.old : state.been;
  // A folder that is nowhere may be made by this very command: then the first folder and the others count both.
  const nowhere = !state.unreal && plain !== null && !isFolder(plain);
  const stays = takenBack && state.been.length ? [] : nowhere ? here : here.filter((_, i) => !isThere[i]);
  const reached = there.flatMap((folders, i) => (known[i] && there.indexOf(folders) < i ? [] : folders.filter((folder) => isFolder(folder) || !someThere)));
  state.cwd = plain;
  // `cd src; cd src`: a second `src` inside the first is nowhere, and one beside it is there.
  state.unreal = plain !== null && !isFolder(plain) && (state.unreal || someThere);
  setPlaces(state, takenBack ? back : reached, notHere ? here : []);
  state.waiting = joined(state, state.waiting, stays, mayNotRun ? here : []);
  state.been = unique([...state.been, ...from]).slice(-MAX_PLACES);
  const sure = certain && !stays.length;
  state.old = unique([...from, ...(sure ? [] : state.old)]).slice(-MAX_PLACES);
  if (PUSHES.has(seg.name)) state.pushed = takenBack ? [] : [...state.pushed, { from, sure }].slice(-MAX_PUSHED);
}

/** Does a part change the folder? */
export const changesFolder = (name) => CD.has(name) || TAKES_BACK.has(name);

/** After a part of the command was read. */
export function leavePart(words, { end }, state, { pwsh }) {
  if (pwsh && words.length > 1 && words.at(-1) === '}') close(state);
  if (end === '&') state.waiting = joined(state, state.waiting, state.list);
}

/** The names of variables in `word`. */
export const namesIn = (word) => [...word.matchAll(/\$\{?([A-Za-z_]\w*)/g)].map((m) => m[1]);
/** The folders in which the values of `word` with `$PWD` in them were made; null when that is not known of each. */
export function madeIn(word, state, seen = new Set()) {
  const folders = [];
  for (const name of namesIn(word)) {
    step(name.length);
    if (seen.has(name) || name === 'PWD') continue;
    seen.add(name);
    if (state.madeIn.has(name)) { folders.push(...state.madeIn.get(name)); continue; }
    for (const value of state.values.get(name) ?? []) {
      const more = /\$\{?PWD\b/.test(value) ? null : madeIn(value, state, seen);
      if (more === null) return null;
      folders.push(...more);
    }
  }
  return [...new Set(folders)];
}
const GIVES = /^\$?([A-Za-z_]\w*)\+?=(.*)$/s;
const DECLARES = new Set(['export', 'readonly', 'local', 'declare', 'typeset']);
/**
 * Notes for each name that a part gives a value with `$PWD` in it the folders it was made in: `OLD=$PWD; cd a; rm "$OLD/b"`.
 * A part that surely runs, and in this shell, makes the value anew; another one adds to what was there. `state.given`: the
 * names that surely have a value from here on, one that a `cd` can go by.
 */
export function noteMade(words, { before, after }, state) {
  const here = now(state);
  const given = words.flatMap((w, i) => (GIVES.test(w) ? [GIVES.exec(w).slice(1)] : words[i - 1] === 'for' && words[i + 1] === 'in' ? [[w, words.slice(i + 2).join(' ')]] : []));
  if (words[1] === '=' && /^\$\w+$/.test(words[0])) given.push([words[0].slice(1), words.slice(2).join(' ')]);
  step(words.length);
  const own = words[1] === '=' || words.every((w, i) => GIVES.test(w) || (i === 0 && DECLARES.has(w)));
  const anew = own && !['&&', '||', '|'].includes(before) && !['|', '&'].includes(after) && !state.blocks.length && !state.outer.length;
  for (const [name, value] of given) {
    if (anew && namesIn(value).every((n) => n === 'PWD' || state.given.has(n))) state.given.add(name);
    const others = state.here ? madeIn(value, state) : [];
    const folders = others === null ? null : [...(state.here && /\$\{?PWD\b/.test(value) ? here : []), ...others];
    if (folders === null) state.madeIn.delete(name);
    else if (folders.length) state.madeIn.set(name, [...new Set([...(anew ? [] : state.madeIn.get(name) ?? []), ...folders])]);
  }
}
