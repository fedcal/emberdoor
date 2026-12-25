/**
 * Two switches for the parts that are not published: `tasks`, the task pages, and `engine`, the work of the agents,
 * which needs the first. They are read when the app is built. src/data/switches.json is the committed choice:
 *
 *   { "format": 1, "tasks": false, "engine": false }
 *
 * A developer's own choice is out/switches.json, which git ignores, with the same `format` and only the switches to
 * change. A finished app has no way to read it, and packaging refuses to run while it is there.
 *
 * What a switch holds: the parts of its list (src/parts/task-parts.mjs, engine-parts.mjs), every folder and file of
 * src with its name (core/tasks, computer/engine, main/engine.mjs), and the single files of HELD_FILES. With the
 * switch off none of it is in the package.
 */
export const SWITCHES = Object.freeze(['tasks', 'engine']);
export const LIST_FILES = Object.freeze({ tasks: 'parts/task-parts.mjs', engine: 'parts/engine-parts.mjs' });
/** Screens and styles of one switch whose names do not say so. A new one of their kind is added here. */
export const HELD_FILES = Object.freeze({
  tasks: Object.freeze(['ui/task-pieces.jsx', 'ui/document.jsx', 'ui/theme/document.mjs']),
  engine: Object.freeze(['ui/question.jsx', 'ui/room.jsx', 'ui/figures.jsx', 'ui/theme/room.mjs']),
});
/** What a list file says in a build that leaves its parts out. */
export const EMPTY_LIST = 'export default Object.freeze([]);\n';

function checked(where, given, complete) {
  const wrong = () => { throw new Error(`${where}: it takes "format": 1 and ${SWITCHES.join(', ')}, each true or false`); };
  if (given === null || typeof given !== 'object' || given.format !== 1) wrong();
  for (const [name, value] of Object.entries(given)) if (name !== 'format' && (!SWITCHES.includes(name) || typeof value !== 'boolean')) wrong();
  if (complete && SWITCHES.some((name) => !(name in given))) wrong();
  return given;
}

/** The switches that hold, from the committed file and, when there is one, the developer's own. */
export function readSwitches(committed, own = null) {
  const base = checked('switches.json', committed, true);
  const mine = own === null ? {} : checked('the own switches', own, false);
  const on = Object.freeze(Object.fromEntries(SWITCHES.map((name) => [name, mine[name] ?? base[name]])));
  if (on.engine && !on.tasks) throw new Error('the switch engine needs the switch tasks');
  return on;
}

/** Whether this run is one of the sources, by a developer or a test. `runtime` is Node.js's `process`, absent in the window. */
export const mayChoose = (runtime) => typeof runtime?.getBuiltinModule === 'function' && (!runtime.versions.electron || runtime.defaultApp === true);

/** The parts of the app: those that are always there, and those of the switches that are on. */
export const partsOf = (base, lists, on) => Object.freeze([...base, ...SWITCHES.flatMap((name) => (on[name] ? lists[name] : []))]);

/** The switches that hold a file, as `/src/core/tasks/order.mjs`. `ids` are the names of the parts of each list. */
export const holdersOf = (file, ids) => SWITCHES.filter((name) => new RegExp(`^/src/(?:[^/]+/)*${name}(?:/|\\.[a-z]+$|$)`).test(file)
  || HELD_FILES[name].some((held) => file === `/src/${held}`)
  || ids[name].some((id) => file === `/src/parts/${id}` || file.startsWith(`/src/parts/${id}/`)));

export const isLeftOut = (file, on, ids) => holdersOf(file, ids).some((name) => !on[name]);

/** Whether `from` may import `to`: never something that a build can leave out while `from` stays. */
export function mayReach(from, to, ids) {
  const mine = holdersOf(from, ids);
  return holdersOf(to, ids).every((name) => mine.includes(name) || (name === 'tasks' && mine.includes('engine')));
}

/** The names of the parts of each list. */
export const idsOf = (lists) => Object.fromEntries(SWITCHES.map((name) => [name, lists[name].map(({ id }) => id)]));
