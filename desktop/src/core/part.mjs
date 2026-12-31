/**
 * One part of the app: a folder in src/parts, and one line in src/parts/index.mjs. docs/add-a-part.md says how
 * to write one.
 *
 *   id           the name of the folder
 *   place        where its screen is drawn: a page of its own in the navigation (`main`) or at the foot
 *                (`more`), a page that is reached from another one and has no entry (`page`), a piece of the About page
 *                (`about`), a piece of the settings (`settings`) or of the configuration (`config`), a piece of the foot (`foot`), a panel of the page of a task (`task`), or null
 *   from         only for the place `page`: the part whose entry stays marked while it is shown
 *   screen       () => import('./screen.jsx'), whose default is a component
 *   icon         the path of a line drawing on a grid of 24, for the navigation: every entry has one
 *   panel        { steps, order, cards }, only for the place `task`: the steps of a task that it is drawn at, and how far
 *                down. With `cards` it is made of cards with their own headings: no sheet and no title around them
 *   heading      (state) =>{ title, lead }, each `[key, values]`: the words at the top of its page. Without it the
 *                title is the text `<id>.title`, and there is no lead
 *   count        (state) => how many things wait for this person. The navigation shows it, and more than none lights
 *                the copper light. What the app has not asked about is not a zero: the page has to say so
 *   unsaved      (state) => whether something typed here would be lost: closing the window, opening another project or
 *                restarting asks first, whichever part says so
 *   words        { en, it }; a key begins with the name of the part
 *   commands     the names of what its computer.mjs does, all of them
 *   quiet        those of the commands that the log notes only when they fail
 *   state        what the window knows from it, at the start
 *   perProject   the same, for what goes away when another project is opened
 *   actions      (kit) => what its screen can do
 *   onStart      (kit) => before the first page is drawn     onReady   (kit) => after it
 *   onProject    (kit, project, here) => a project was opened; `here()` is false once it is no longer the one
 *   onShow       (kit, from) => its page is shown, and `from` is the one that was shown before
 *   onNews       { name: (kit) => ask again }: what the computer's side can say has changed
 */
export const PLACES = Object.freeze(['main', 'more', 'page', 'about', 'settings', 'config', 'foot', 'task']);
const NAME = /^[a-z][a-zA-Z]*$/;
const isName = (value) => typeof value === 'string' && NAME.test(value);
const isPanel = (panel) => Array.isArray(panel?.steps) && panel.steps.length > 0 && Number.isInteger(panel.order) && ['undefined', 'boolean'].includes(typeof panel.cards);
const EMPTY = Object.freeze({ place: null, from: null, screen: null, icon: null, panel: null, heading: null, count: () => 0, unsaved: () => false, words: { en: {}, it: {} }, commands: [], quiet: [], state: {}, perProject: {}, actions: () => ({}), onNews: {} });

export function definePart(given) {
  const part = { ...EMPTY, ...given };
  const { id, place, from, screen, icon, panel, commands, quiet } = part;
  const wrong = [
    !isName(id) && 'its name',
    (place === null) !== (screen === null) && 'a screen needs a place, and a place a screen',
    place !== null && !PLACES.includes(place) && `the place ${place}`,
    (icon !== null) !== (place === 'main' || place === 'more') && 'a page of the navigation needs an icon, and nothing else has one',
    (place === 'page' ? !isName(from) || from === id : from !== null) && 'a page without an entry says which part it is reached from, and nothing else does',
    (place === 'task' ? !isPanel(panel) : panel !== null) && 'a panel of a task says its steps and its order, and nothing else does',
    quiet.some((name) => !commands.includes(name)) && 'a quiet command that it does not have',
  ].filter(Boolean);
  if (wrong.length > 0) throw new Error(`the part ${id}: ${wrong.join('; ')}`);
  return Object.freeze({ ...part, heading: part.heading ?? (() => ({ title: [`${id}.title`], lead: null })) });
}

/** One object out of several. The same name twice is a mistake, never a choice: the second would take the place of the first unseen. */
export function joinOnce(what, objects) {
  const all = objects.flatMap(Object.entries);
  const names = all.map(([name]) => name);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) throw new Error(`twice the same ${what}: ${twice}`);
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
