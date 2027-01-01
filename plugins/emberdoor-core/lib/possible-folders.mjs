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
 * A `cd` inside `( … )` ends with it. `cd a || exit` leaves no other folder.
 *
 * Not read: the second turn of a loop, whose first lines run where the first turn ended, and a folder that another
 * command changes (`z`, a script read with `.`).
 * Node standard library only; asks the disk only whether a folder is there, through the caller.
 */
import { step } from './judge-budget.mjs';
import { CD, changeDirectory } from './switchboard-write.mjs';

/** Folders that count at once beside `cwd`. */
const MAX_PLACES = 16;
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
 * `been`: every folder before a change. `blocks`: for each open block, the folders where it began. `outer`: the same for
 * each open `(`. `list`: the folders where a list of commands began, for one that ends with `&`. `keep`: the folders of the session and of the project.
 */
export const startFolders = (cwd, { places, many }, keep) => ({ cwd, keep, places: places.filter((p) => p !== cwd), many, waiting: [], been: [], blocks: [], outer: [], list: [cwd, ...places] });

const all = (state) => [state.cwd, ...state.places, ...state.waiting];
/** The folders of some lists, each once. Past the limit some are left out, never those of `state.keep`, and `state.many` says that not all are known. */
function joined(state, ...lists) {
  const folders = [...new Set(lists.flat())].filter((p) => p !== state.cwd);
  if (folders.length <= MAX_PLACES) return folders;
  state.many = true;
  return [...folders.filter((p) => state.keep.includes(p)), ...folders.filter((p) => !state.keep.includes(p))].slice(0, MAX_PLACES);
}
const count = (state, folders) => { state.places = joined(state, state.places, folders); };

/** Keywords and brackets that stand before the command of a part, with the folders that count again because of them. */
function readLead(words, state, pwsh) {
  for (const word of words) {
    if (!LEADS.has(word)) break;
    if (CLOSES.has(word)) count(state, state.blocks.pop() ?? []);
    else if (TURNS.has(word)) count(state, state.blocks.at(-1) ?? []);
    else if (OPENS.has(word)) state.blocks.push(all(state));
    if (['for', 'select', 'case', 'foreach'].includes(word)) return;
    if (word === 'function') break;
  }
  // PowerShell: `ForEach-Object { cd a }`.
  if (pwsh && words.includes('{') && words[0] !== '{') state.blocks.push(all(state));
}

/** Before a part of the command is read. `before`: what ended the part in front of it, undefined for the first. */
export function enterPart(words, { pre }, before, state, { pwsh, branches }) {
  for (const paren of pre) {
    if (paren === '(') state.outer.push({ cwd: state.cwd, places: state.places, waiting: state.waiting, blocks: [...state.blocks] });
    else if (branches) {
      // The `)` behind a pattern of `case` closes no `(`: nothing is forgotten, and the folder before the `case` counts.
      const now = all(state);
      const was = state.outer.pop();
      if (was) state.cwd = was.cwd;
      count(state, [...now, ...(was ? [...was.places, ...was.waiting] : []), ...(state.blocks.at(-1) ?? [])]);
    } else if (state.outer.length) Object.assign(state, state.outer.pop());
  }
  if (before !== undefined && before !== '&&') {
    count(state, state.waiting);
    state.waiting = [];
  }
  if (!['&&', '||', '|'].includes(before)) state.list = all(state);
  readLead(words, state, pwsh);
}

/** A part that changes the folder. `to(folder)`: where it goes from there. `home`: where a `cd` with no folder goes, null when that is not told. `isFolder(null)` is false. */
export function changeFolder(seg, { to: goes, before, after, next, home, isFolder }, state) {
  const from = all(state);
  if (TAKES_BACK.has(seg.name)) { count(state, state.been); return; }
  const to = seg.operands[0];
  const takenBack = /^(?:-|[+-]\d+)$/.test(to ?? '') || (PUSHES.has(seg.name) && (!to || seg.args.includes('-n')));
  const moved = (cwd) => {
    if (!to && home) return home;
    const own = { ...state, cwd };
    changeDirectory(goes(cwd), own);
    state.cdMentionedEmberdoor ||= own.cdMentionedEmberdoor;
    return own.cwd;
  };
  step(state.places.length * ((to ?? '').length + 1));
  const here = [state.cwd, ...state.places];
  const there = here.map(moved);
  const fails = (folder) => !isFolder(folder);
  // `cd -` goes back to a folder of this command, when it has changed folder before. One of the other folders that does not
  // hold `to` is where the shell stays; the first may have got it from this very command, so there both count.
  const stays = takenBack && state.been.length ? [] : fails(there[0]) ? here : here.filter((_, i) => fails(there[i]));
  const mayNotRun = before === '&&' || (after === '||' && !LEAVES.has(next));
  const notHere = before === '||' || before === '|' || after === '|';
  state.cwd = there[0];
  state.places = joined(state, there.slice(1), notHere ? here : [], takenBack ? state.been : []);
  state.waiting = joined(state, state.waiting, stays, mayNotRun ? here : []);
  state.been = [...new Set([...state.been, ...from])].slice(-MAX_PLACES);
}

/** Does a part change the folder? */
export const changesFolder = (name) => CD.has(name) || TAKES_BACK.has(name);

/** After a part of the command was read. */
export function leavePart(words, { end }, state, { pwsh }) {
  if (pwsh && words.length > 1 && words.at(-1) === '}') count(state, state.blocks.pop() ?? []);
  if (end === '&') state.waiting = joined(state, state.waiting, state.list);
}
