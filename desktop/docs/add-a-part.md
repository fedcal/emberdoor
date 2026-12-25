# Add a part to the app

A part is a folder in `src/parts` and one line in `src/parts/index.mjs`, or in the list of its switch (`task-parts.mjs`, `engine-parts.mjs`). The page, the texts, the commands,
the state and the tests that look at every page are put together from that list. No other file changes.

```
src/parts/updates/
  part.mjs       what the part is, and what the window does with it
  words.mjs      its texts, in both languages
  screen.jsx     what it draws
  computer.mjs   what it does on the computer
```

A long screen may be cut into more `.jsx` files in the same folder.

This is the part that looks for newer versions, shortened; the whole one is in the folder.

## 1. `part.mjs`

```js
import { definePart } from '../../core/part.mjs';
import words from './words.mjs';

async function load(kit) {
  const reply = await kit.request('updates.read');
  if (reply.ok) kit.change({ updates: reply.data });
}

export default definePart({
  id: 'updates', place: 'about', words, screen: () => import('./screen.jsx'),
  commands: ['updates.read', 'updates.check'],
  state: { updates: null },
  onStart: load,
  onNews: { updates: load },
  actions: (kit) => ({ checkForUpdates: () => kit.act('updates.check') }),
});
```

- **`place`**: `main` is a page in the navigation, `more` a page in the second group, about the app, `about` a piece of the About page, `settings` a piece of the page of the settings, in a `Panel as="half"` of its own, `foot` a piece of the foot. A part that draws nothing has neither `place` nor `screen`.
- **`place: 'task'`** is a panel on the page of a task, with `panel: { steps: ['to-try'], order: 10 }` in place of the icon: [the page of a task](tasks/frame.md).
- **`place: 'page'`** is a page that is reached from another one and has no entry in the navigation: no icon, and no text `<id>.view`. **`from`** is the part whose entry stays marked while it is shown, such as `from: 'tasks'`; when that part has no page yet, nothing is marked. `session.show('<id>')` brings the person there, and the page has a way back of its own.
- **`icon`** is the path of a line drawing on a grid of 24. Every page of the navigation has one, `main` and `more`, and nothing else.
- **`heading`** is `(state) => ({ title: [key, values], lead: [key, values] })`, for a page whose title or first sentence depends on what is open. Without it the title is the text `<id>.title`.
- **`count`** is `(state) => number`: how many things wait for this person. The navigation shows it, and more than none lights the copper light behind the page. Never return 0 for what the app has not asked about without saying so on the page.
- **`state`** and **`actions`** join those of the other parts. Two parts with the same name for something stop the app at its start, and the tests. Begin with one key named after the part.
- **`perProject`** is the state that goes away when another project is opened. `onProject(kit, project, here)` loads it; after each wait, ask `here()` before you use the answer.
- **`unsaved`** is `(state) => boolean`: whether something typed in your part would be lost. Closing the window, opening another project and restarting for an update then ask first. When the person types again, also change `leaving` to false, so that the question is asked again.
- **`quiet`** lists commands that would fill the log, such as a move or a key. They are noted only when they fail. What is only read is quiet by its name: `.read`, `.load`, `.state`.

`kit` has `get()`, `change(state)`, `say(key, values)`, `moveTo(id)`, and three ways to ask:

| Call | For |
|---|---|
| `kit.request(command, input)` | reading, with no word to the person. Always answers `{ ok, data }` or `{ ok, error }` |
| `kit.act(command, input, use, working)` | what a person starts. It says that it is working, then calls `use` or says what went wrong |
| `kit.settled(command)` | waiting for one that may be going on |

Different commands go on side by side; the same one twice does not, and the person is told. If a part has
`perProject`, the answers to its commands are dropped when that project is no longer open; the answers to all others always reach `use`.
`request` waits for the last answer to the same command, so news is never refused and never overwritten by an older answer. Give `starts="updates.check"` to the button, and it shows that it is working.

## 2. `words.mjs`

`export default { en: {…}, it: {…} }`, with the same keys. A key begins with the name of the part, or with `confirm.` and that name when a dialog says it. Each
command needs `log.<command>`, because "What the app did" shows it.

The names of the app and of the product may still change. Write `{app}`, `{product}`, `{plugin}`, `{command}`, `{folder}` and
`{author}`: `t` fills them from `src/core/identity.mjs`, and code imports them from there. A test refuses them written by hand.
In the tests a key without a text, or a `{place}` that nobody filled, is an error.

## 3. `screen.jsx`

A default export, made only of `src/ui/kit.jsx`, `useInterface()` and `Pieces`. It has no size, no colour, no address and nothing of a
browser: a test refuses them. A page is named `<id>.title` and its button `<id>.view`.

Sheets: `Section` is a sheet with a heading, or without the sheet when it is `bare`; `Frame` is a sheet, and with `well` what lies
inside one. `Panels` with `Panel as="main"`, `side`, `third` or `half` are the columns: a narrow window puts them one under the other.
`calls` gives the copper edge to the one sheet that waits for the person. At most one button of a page is `primary`.

## 4. `computer.mjs`

```js
export const commands = async ({ dataStore, tell, onQuit, project, electron }) => ({
  'updates.read': async () => …,
  'updates.check': async () => …,
});
```

It returns exactly the commands that `part.mjs` declares, or the app does not start. It does not import Electron: it is given it.

| Given | What it is |
|---|---|
| `project` | `folder()`, or null; `need()`, which answers "open a project first"; `describe()` |
| `delivery` | `read(folder)`: what the project's own delivery file says. In the window it is `state.delivery` |
| `appWindow` | the one place that changes the window. Screens use `platform.useWindowState()` and `platform.changeWindow()` |
| `dataStore` | where the app keeps data. Use it through `createRecords` in `src/services/records.mjs`, with a format number |
| `tell(name)` | the window is told that `name` has changed, and asks |
| `onQuit(finish)` | the app waits for `finish()` before it leaves |
| `isWorking(except)` | whether another command is going on |
| `askToConfirm({ title, lines, button })` | a dialog of the system, true for a yes. Each of the three is `[key, values]`, and `lines` a list of them. The keys begin with `confirm.`, such as `confirm.taskMerge.title`: the package keeps only those texts for the main process |
| `env` | the variables the app was started with, for a program that is started with `workbench.describe` |
| `tasks`, `engine`, `runs` | the services of the tasks and the engine, only with their switches: [the page of a task](tasks/frame.md) |
| `openListed(page)` | opens an address of a list of ours; nothing means a refusal |
| `electron`, `window()`, `translate()`, `source`, `checking` | the system, the window or null, the texts, the folder of the code, and whether this is `--self-check` |

`throw new CommandError('code')` (`src/core/command-error.mjs`) is a problem the window explains with
`error.code`. Any other error is logged and said as "something went wrong".

- **Never answer the window in another way.** `wiring.mjs` checks who asks, runs a command once at a time and keeps the log. A test refuses a second place.
- **Never keep a question open to wait for news.** Call `tell`. It carries a name and a number, never what changed, so data has one way in and is checked there. News that comes in a storm is asked for once more, not once for each.
- **A decision that needs a person** is a dialog of the system opened here. The window never sends the answer.
- Longer logic goes where it was: rules in `src/core/<part>`, programs and files in `src/computer/<part>`, with their own tests.

## 5. Check it

`npm test`, then `npm run test:e2e`. The pages are taken from the list, so a new one is drawn without a browser, in both
languages, and looked at for accessibility and for 320 pixels without adding it anywhere.

`computer.mjs` is made in the tests too, with `testHost()` of `test/host.mjs`, where `electron` is empty: use the
system when a command runs, not when the commands are made. That drawing test answers `undefined` to a
command it does not know, so a screen has to stand before its data arrive; give it an answer in
`test/unit/native.test.mjs` to see it full.

## Bring in work that was made before the parts

- `src/core/<part>` and `src/computer/<part>` stay as they are. A file of `src/main` that imports only those two and `node:` moves to `src/computer/<part>`, and is given `electron` by `computer.mjs`.
- A table of `ipc` handlers becomes the object that `commands` returns, and its names go in `part.mjs`. `CommandError` comes from `src/core/command-error.mjs`.
- Texts of their own (`src/locales/<part>.mjs`) become `words.mjs`.
- Asking every two seconds, or holding a question open, becomes `tell('<part>')` on one side and `onNews` on the other.
- A file of their own in the app's folder becomes a collection of `dataStore`, through `createRecords`.
- Counting what is going on before a restart becomes `isWorking('<own command>')`. Stopping programs before leaving becomes `onQuit`.
- A piece added by hand to About, or to the foot, becomes `place: 'about'` or `place: 'foot'`.

## What pages share

`src/ui/project-pieces.jsx` has what more than one page shows of a project: `NotRead` (what the app does not know, and where it is),
`ExampleOffer` and `ExampleNote` (invented data, only when a person asks for it) and `ReleaseWay` (the line of a release). A page
that depends on the example reads `state.example`, of the part `cycle`, and never shows it together with facts of the project.
While it is open nothing changes a project: `createCommands` wraps what can (`project.changing`). A new service that writes in a
project, or starts something there, is wrapped there too, not in the page.
A page that shows the delivery file has `onShow: readDeliveryOnShow`, so that a change made by another program is seen.
