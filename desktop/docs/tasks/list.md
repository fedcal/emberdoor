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
| `folders()` | `[{ folder, tasks, whole }]` of every project with a list that can be read, whichever is open |

- **A damaged record is never "gone".** `read` throws `task-damaged`, and `NewerFormat` for one that a newer app wrote. The list names it and shows all the others.
- Another reading of a task has the same `id`, so it takes the place of the first. A task named twice in one `save` is one task.
- A write that fails stops `save` after its batch of 50. What was written stays and is in the list; what was not, is not in it. Reading again puts the rest there.
- **A task that was never written is not a damaged one.** While new tasks are being written their names are also in `writing`, in the list. One of those without a file was cut by a full disk or by the end of the app: `entries()` leaves it out, `read` answers null, and the next `save` forgets its name. One without a file that is not in `writing` was there once: that is damage, and it is named.
- Each record is on the disk before its file has its real name, so one is whole or not there, and a damaged file is one task. That wait, one for each record, is nearly all the time: on a Mac with an SSD 5,000 new ones took 13 to 15 seconds, and 13 to 15 with no store around the files. One wait for each batch would need the batch in one file, where one damage hides 50 tasks.
- Save a page as it comes: `save` looks at the folder once for each 50, and writes the list twice when there are new names, or never. A page of 100 new ones took 0.3 to 0.6 seconds. A single task created meanwhile waits for the page, not for the import.
- When tasks have changed, call `tell('tasks')` in your `computer.mjs`: the list asks again. `tell('task')` does the same for the list and for the open task.

## Deleting the copy

The part `taskCopy` is a piece of the settings with one button. Its question names, by title, the tasks that are only here and those
with changes that were not sent, and by key those that cannot be read. When they are more than a dialog holds it counts the others,
and the page behind it has them all. After the yes everything is read again: when something would be lost that was not named, nothing is deleted.

- It is the copy of **the project that is open**. The copies of other folders stay.
- The history of each task goes with it, except when a write may still be on its way (`writes.open()`), because without it something could be sent twice, and when another folder has the same task.
- The history is deleted before the records. When the disk stops it halfway, the tasks are still named and the button can be pressed again.
- An import that is going on writes its next pages after the deletion, so their tasks come back. Nothing is lost.

## A row: `src/core/tasks/order.mjs`

The window gets rows, not records: a text can be 256 KiB, and there can be thousands. `rowOf(facts, stepOf(facts))` makes one.

- **`place` is the column, and not always the step.** `stepOf` answers `to-do` also for a state that nobody explained, or nobody read. Here those are `not-recognised` and `not-known`. Use `place` wherever you say where a task is.
- The order: what waits for me, my work that others have in hand, what nobody knows, the rest, what is over. In each, the tasks I have come first, then what stopped, then what is nearest to its end.
- **Those that are only here have the newest first.** The record has no date of its own, so the order is that of the list of names, where a new one is added at the end. After that list was damaged and made again from the files, the order in which they were created is not known any more.
- A task waits for me only when `waitsFor` is `me`. Until a part gives the fact `me`, no task of a platform does, and the page says how many are not known.
- Each row asks every reader of facts for its task, 16 tasks at a time. A reader that starts a program or calls a platform makes the list slow: read once, and answer from memory.

## Coming back from a task

Who comes back from the page of a task lands on that task, where it was opened from: a button above the list, or its name in the
list or in its column. `src/parts/tasks/places.mjs` says the id of each place, and nothing else makes one. When the task is gone, or
the filter hides it, the keyboard is on the title, as on every page. So it is too for who comes from any other page. A list that is
longer than what is drawn is drawn as far as the task.

## A task that is only here

- Its key is `LOCAL-t` and five characters from `crypto.randomInt`. It is drawn again when it is among the project's own tasks or is a folder of `docs/tasks`. Branches are not looked at: nothing in the app lists them yet.
- The record is made in `src/parts/tasks/new-task.mjs`. The first condition and the title are needed.
- At most 30 are created in a minute, so a page that asks without end does not fill the disk.
- What was typed stays until the task is created, also on another page and after a failure. Closing the window and opening another project ask first: the part says so with `unsaved` ([a part](../add-a-part.md)).
- Why it is needed can have more than one line; a line break is refused in the other fields.

## Pages of other parts

The list shows a way to another part only when that part has a page of its own: `taskImport` (Import) and `taskStates` (choose what a state means).
Fill your part with `place: 'page', from: 'tasks'` and the button is there. Nothing in this folder changes.
