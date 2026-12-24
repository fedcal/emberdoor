/**
 * One part of the app: a folder in src/parts, and one line in src/parts/index.mjs. docs/add-a-part.md says how
 * to write one.
 *
 *   id           the name of the folder
 *   place        where its screen is drawn: a page of its own in the navigation (`main`) or at the foot
 *                (`more`), a piece of the About page (`about`), a piece of the foot (`foot`), or null
 *   screen       () => import('./screen.jsx'), whose default is a component
 *   words        { en, it }; a key begins with the name of the part
 *   commands     the names of what its computer.mjs does, all of them
 *   quiet        those of the commands that the log notes only when they fail
 *   state        what the window knows from it, at the start
 *   perProject   the same, for what goes away when another project is opened
 *   actions      (kit) => what its screen can do
 *   onStart      (kit) => before the first page is drawn     onReady   (kit) => after it
 *   onProject    (kit, project, here) => a project was opened; `here()` is false once it is no longer the one
 *   onShow       (kit) => its page is shown
 *   onNews       { name: (kit) => ask again }: what the computer's side can say has changed
 */
export const PLACES = Object.freeze(['main', 'more', 'about', 'foot']);
const NAME = /^[a-z][a-zA-Z]*$/;
const EMPTY = Object.freeze({ place: null, screen: null, words: { en: {}, it: {} }, commands: [], quiet: [], state: {}, perProject: {}, actions: () => ({}), onNews: {} });

export function definePart(given) {
  const part = { ...EMPTY, ...given };
  const { id, place, screen, commands, quiet } = part;
  const wrong = [
    !NAME.test(id ?? '') && 'its name',
    (place === null) !== (screen === null) && 'a screen needs a place, and a place a screen',
    place !== null && !PLACES.includes(place) && `the place ${place}`,
    quiet.some((name) => !commands.includes(name)) && 'a quiet command that it does not have',
  ].filter(Boolean);
  if (wrong.length > 0) throw new Error(`the part ${id}: ${wrong.join('; ')}`);
  return Object.freeze(part);
}

/** One object out of several. Two parts with the same name for something are a mistake, never a choice. */
export function joinOnce(what, objects) {
  const all = objects.flatMap(Object.entries);
  const names = all.map(([name]) => name);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) throw new Error(`two parts have the same ${what}: ${twice}`);
  return Object.fromEntries(all);
}

export const inPlace = (parts, place) => parts.filter((part) => part.place === place).map(({ id }) => id);
export const commandsOf = (parts) => parts.flatMap(({ commands }) => commands);
export const newsOf = (parts) => parts.flatMap(({ onNews }) => Object.keys(onNews));

/** `{ id: component }` for the parts that draw something. */
export async function loadScreens(parts) {
  const drawn = parts.filter(({ screen }) => screen);
  return Object.fromEntries(await Promise.all(drawn.map(async ({ id, screen }) => [id, (await screen()).default])));
}
