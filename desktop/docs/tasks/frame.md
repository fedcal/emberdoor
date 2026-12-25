# The page of a task, and what fills it

For whoever builds a slice of [the plan](../../../docs/requirements/app-tasks-plan.md). The page is the part `task`. It has the
strip of steps, whose turn it is, why, and one main button. All the rest are panels of other parts, which do not know each other.
How a part is made in general is in [Add a part](../add-a-part.md). The sentences that no approved drawing has are in [Sentences without an approved drawing](proposed-words.md).

To see it, write `{ "format": 1, "tasks": true }` in `out/switches.json`, and `"engine": true` for the parts of the engine.

## Fill your part

Your folder in `src/parts` is there already, empty, and on the list. Your services and adapters are there too, and answer null.
**Replace your own files and change no list.**

```js
export default definePart({
  id: 'taskMerge', place: 'task', panel: { steps: ['ready-to-merge'], order: 10 },
  words, screen: () => import('./screen.jsx'), commands: ['taskMerge.prepare', 'taskMerge.send'], …
});
```

- The page puts your screen under a heading of its own, the text `<id>.title`, and gives it `{ taskId }`. The page has read the task already: `state.task` is `{ id, state, task, step, unread }`.
- `steps` are names of `src/core/tasks/steps.mjs`, and a test refuses others. A low `order` is near the top.
- `panel: { …, cards: true }` is for a screen made of cards, each a `Section` with its heading: the page then puts no sheet and no title around them. The main button cannot lead to such a panel, and a test refuses it.
- If your part is an `action` in that file, it also has the text `<id>.next`, the word of the main button. The button brings the person to your panel, and nothing happens before they have read it.
- **No `primary` in a panel.** The main button is the page's, and a test looks for it.
- To open a task: `await session.openTask(id); await session.show('task');`. When something about a task has changed, call `tell('task')` in `computer.mjs`, and the page asks again.
- With no task open, the page has one button, `leave-task`, to the [list of the tasks](list.md).
- With the switches on, also run `test/e2e/window.test.mjs`: it goes through every page with the keyboard, small and at 200%.
- Answers for the drawing tests go in `test/allowed/<id>.mjs`.

## A page that is not in the menu

Only `tasks` and `workspace` have an entry. `task`, `taskImport`, `taskStates` and `engineCheck` are reached from other pages:

```js
export default definePart({ id: 'taskImport', place: 'page', from: 'tasks', words, screen: () => import('./screen.jsx'), … });
```

- `from` is the part whose entry stays marked, as the table of interface 1.3 says. No `icon`, and no text `<id>.view`.
- To open it: `await session.show('taskImport');`. It has a button of its own that leads back.
- The tests that go through every page find it by itself, in `INNER_VIEWS` of `src/parts/index.mjs`. In the real window `goTo(page, 'taskImport')` opens it by its id, so your own test has to press the button that leads there.

## The record of a task

`problemsOf` in `src/core/tasks/task.mjs` says what is wrong in one. Three things in it may be absent:

- `fields.kind`, the platform's own word. Of a task that is only here it is one of `LOCAL_KINDS`, which the app translates. Without it the page says "not known". No approval is about it.
- `names`, `{ [account id]: name }`, only for the ids in `assignees` and in the authors of `comments`. **A name for any other id makes the whole record a damaged one,** so make the names again each time the people change. Say what a person is called with `sayPeople` of `src/core/tasks/people.mjs`: the account where no name is known, and beside a name that two of them have. A name proves nothing, because anybody can choose theirs, and it stays on this computer: never in a file of the project nor in what is sent. Compare, send and approve by id only.
- `notFoundSince`, since when the platform does not show the task ([read-again.md](read-again.md)). Only the part `taskSync` writes it.

## Give a fact to the step

Nobody sets the step: `src/core/tasks/step-of.mjs` works it out from facts (interface 1.3). Whoever knows where a fact is gives its reader, once, when the commands are made:

```js
export const commands = ({ tasks }) => {
  tasks.facts.give('delivery', async (task) => …);
  return { … };
};
```

| Fact | From |
|---|---|
| `mapped` | `taskStates`: **every** word of the framework that the state of the platform stands for, or null |
| `analysis` | `analysis` |
| `delivery` | the first of `taskMerge` and `taskPublish`, from the delivery record. For a task `in_release` it is the state of its release |
| `me` | the part that knows the platform's account |

The record of the task comes from `tasks.store.read(id)`, and the run from the engine. A reader answers null when there is nothing
to know, and **throws** when it could not read: the page then says what was not read. Two readers of one fact stop the app.

**The approvals have no reader to give.** The service `approvals` has `of(task)`: every file, the oldest first, as `{ approval, valid }`.
`valid` is true only when who answered may, by the rules on the main branch; it throws when it could not read those rules, unless a withdrawal waits here. Any other
answer moves nothing, and the page says how many are not valid, broken files too: give those as they were read. Who said yes can
always take it back. Every service is frozen once it is made, so keep what changes inside its functions.

- **A withdrawal that could not be written** is the last one of `of(task)`, as `{ approval, valid, written: false }`, until it is in the repository. While it is there `lapsed` is `withdrawn` and the app starts nothing: before the merge the main button is `analysisApproval`, whatever else is known; from `merged` on there is none, and `missing` has `withdrawal`. When the rules cannot be read it is the only one given: the others were not judged. The panel of `analysisApproval` is there in every step but `to-do`, where there is no analysis to answer.
- **An answer dated ahead of this computer** is judged by `of`, never by the step, which has no clock: a yes comes with `valid: false` until its time has come, a no or a withdrawal with `valid: true`, so that it still stops.

**No action on a fact that is absent or was not read.** `NEEDS` in `src/core/tasks/steps.mjs` says what each main button needs. A new
action that changes something gets a line there. The page names what is missing where the button would be. Merge, publication, trial
and production need the delivery record: the first of those slices to be built gives `delivery`.

**Where nobody knows the step there is no path.** `isPlaced` in `src/core/tasks/page.mjs` says so. When it is the state of the platform that the app does
not know, the main button opens `taskStates`, where a person says which step it is; otherwise there is only "Read again".

## Services and adapters

`src/main/wiring.mjs` makes them only when the switch is on. The parts find the services in `given.tasks`.

- `src/services/tasks/<name>.mjs` exports `create<Name>(ports)`. The ports are all that a part is given, the adapters, and `tasks` with the services made before it, in the order of `MAKERS` in `index.mjs`.
- `src/computer/tasks/<name>.mjs` exports `create<Name>(given)`. It reaches the services under the name it has in `index.mjs` there. What only your part uses needs no line there: import it in your `computer.mjs`.
- **`approvalFiles.write` reaches the service `approvals` and nothing else.** A trial is answered through `tasks.approvals`. Do not hand the function on, at any depth: the app stops at its start. A function of `approvals` that calls it is not seen by that check, so each one asks the dialog itself.
- `askToConfirm` is the only dialog. It is refused while the example is open, and a person sees Cancel as the default. After a yes, read again what you are about to change.

## Test against a platform

- `test/tasks/platform.mjs` is a platform in memory. It can refuse, be late, announce a page twice, and change a value between two readings. `taskFrom({ … })` makes a whole record, also with `kind` and `names`. `onPage` of its `list` gets one object, `{ tasks, read, entries, from }` (interface 2.1), and is waited for; when it fails, `list` rejects. `outside` names tasks that the usual choice does not take, and `count(place)` says how many each choice has.
- `test/e2e/stand-in-gh.mjs` is a `gh`. Its answers are in `test/e2e/gh/<part>.mjs`, one file for each slice. Give the path last and the method with `--method`. `gh.txt` has the arguments of each call, `gh-sent.txt` what was sent.
- `test/e2e/stand-in-git.mjs` is the real `git` with a folder in place of the platform. It can reach no other place, so nothing goes to the network. `git.txt` in the home has what would have gone out.

`npm run test:switches` runs the unit tests with both switches off, with `tasks` alone and with both. It makes `out/switches.json` and
removes it, and does not start while you have one of your own. `npm run package` refuses to run while that file is there, and says
by name which files a switch left out.
