# The list of the tasks, and where their records are

For whoever builds a slice of [the plan](../../../docs/requirements/app-tasks-plan.md) that writes records (T2), changes them, or shows more than one task.
The list is the part `tasks`, slice T1: screens E-01 and E-05.

## The records: `tasks.store`

`src/services/tasks/store.mjs` keeps the records of interface 1.1 of the project that is open. They are in the app's own data, outside git.

| Call | What it does |
|---|---|
| `entries()` | `{ tasks: [{ id, key }], whole }`. `whole: false` means that the list of names was damaged once, so a task may be missing |
| `read(id)` | the task, or null for one that is not here |
| `save(tasks)` | a list of whole records, new ones and new readings. One that is not whole refuses all of them |
| `forget()` | deletes every task of the project that has a name in the list, with the copies left beside it |

- **A damaged record is never "gone".** `read` throws `task-damaged`, and `NewerFormat` for one that a newer app wrote. The list names it and shows all the others.
- Another reading of a task has the same `id`, so it takes the place of the first. A task named twice in one `save` is one task.
- A write that fails stops `save` after its batch of 50. What was written stays and is in the list; what was not, is not in it. Reading again puts the rest there.
- Each record is on the disk before `save` answers. 5,000 records took 22 seconds on a Mac with an SSD; reading them for the list took less than half a second. An import should save page by page and say how far it is.
- When tasks have changed, call `tell('tasks')` in your `computer.mjs`: the list asks again. `tell('task')` does the same for the list and for the open task.
- Nothing calls `forget()` yet: no approved screen has a button for it.

## A row: `src/core/tasks/order.mjs`

The window gets rows, not records: a text can be 256 KiB, and there can be thousands. `rowOf(facts, stepOf(facts))` makes one.

- **`place` is the column, and not always the step.** `stepOf` answers `to-do` also for a state that nobody explained, or nobody read. Here those are `not-recognised` and `not-known`. Use `place` wherever you say where a task is.
- The order: what waits for me, my work that others have in hand, what nobody knows, the rest, what is over. In each, the tasks I have come first, then what stopped, then what is nearest to its end.
- A task waits for me only when `waitsFor` is `me`. Until a part gives the fact `me`, no task of a platform does, and the page says how many are not known.
- Each row asks every reader of facts for its task, 16 tasks at a time. A reader that starts a program or calls a platform makes the list slow: read once, and answer from memory.

## A task that is only here

- Its key is `LOCAL-t` and five characters from `crypto.randomInt`. It is drawn again when it is among the project's own tasks or is a folder of `docs/tasks`. Branches are not looked at: nothing in the app lists them yet.
- The record is made in `src/parts/tasks/new-task.mjs`. The first condition and the title are needed.
- At most 30 are created in a minute, so a page that asks without end does not fill the disk.
- What was typed stays until the task is created, also on another page and after a failure. Opening another project loses it.

## Pages of other parts

The list shows a way to another part only when that part has a page of its own: `taskImport` (Import) and `taskStates` (choose what a state means).
Fill your part with `place: 'page', from: 'tasks'` and the button is there. Nothing in this folder changes.
