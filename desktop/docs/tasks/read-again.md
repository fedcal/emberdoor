# Reading a task again, and what both sides changed

For whoever builds a slice of [the plan](../../../docs/requirements/app-tasks-plan.md) that lets a person change a task here (W2, W3), or reads a platform.
This is the panel `taskSync`, slice W4, screen E-10. Records are in [list.md](list.md), writes in [writes.md](writes.md).

## The two sides of a field

`src/core/tasks/merge-fields.mjs` has no window and no disk. A field has `read`, and when the person changed it here also `base` and `mine` (interface 1.1).

| `sideOf(field)` | When | What happens |
|---|---|---|
| null | nothing was changed here, or both sides have the same value | a new reading takes its place |
| `to-send` | only the person changed it | it waits for a press |
| `conflict` | the platform changed it too | the person chooses |
| `not-known` | `read` is null | nothing: nobody can say what the platform has |

- **To write a value of the person into a record, use `written(task, name, value)`**, then `store.save` and look at `refused`. Nothing in the app does that yet for a task of a platform.
- `chosen(task, choices)` takes all the choices or none. Each one has `seen`, the field as the person saw it. When it is another one now, the answer is `changed` and nothing is kept.
- When a reading finds that both sides have the same value, `base` and `mine` go. Otherwise the next change of a colleague would look like a conflict.
- People and labels in another order are the same value. The order of conditions counts.
- Only a title and a text can be written anew while choosing. A text can have 30,000 characters there, because one request of the window has a limit.

## The order of a choice

1. The platform is read once more. Without an answer nothing changes, and the choices stay in the window.
2. A field that is no longer as it was seen stops everything. The new value is kept as the reading, and the page shows it before the person can save.
3. What was not chosen goes to the history of the task. **When it cannot be written there, nothing changes.**
4. The record is saved. What is left to send is shown whole, and is sent only after another press and the dialog.

The approved drawing saves and writes with one press. Here there are two, because a write has to be shown to its last character before it is sent.

## Without a network

- The page says since when the platform gives no answer, as far as this run of the app has seen, and the time of the copy.
- The app asks again by itself, a minute later, for the task that was read last, and stops at the first answer. **It only reads. Nothing is prepared or sent by itself, also when the network is back.**
- Another project ends the asking.

## What the page does not know, and says

- Who changed a field on the platform, and when: the app does not read that history.
- Why a task is no longer shown. It may have been moved or deleted, or the account may not see it any more. The copy stays, and nothing marks it in the list.
- The state in a Project: a task is read again by itself, without its board.
- Jira is not read yet (J2). The page says so.

## Tests

`test/tasks/sync-app.mjs` has the computer's side over the real store, history and writes: `net.on` is the network, `minute()` lets a minute go by, `here` and `there` change one
side. `test/unit/task-sync-page.test.mjs` goes through the page with it. Neither was tried on the real GitHub.
