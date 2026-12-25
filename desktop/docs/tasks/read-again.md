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

- **Whether a change can be sent is asked of `isGithubChange`**, the rule that the service uses too. An empty title, or a value of null, stays here and says so, and the other fields go without it.
- Two long texts are shown from a little before the first difference, and a sentence says so. "Show all" has the whole of each.
- A look that failed ends no conflict: what was chosen and typed stays. When a conflict ends by itself before the choice is saved, what the person typed is shown until they put it away (`left` in the view). It is only in the window, so closing it asks first.

## The order of a choice

1. The platform is read once more. Without an answer nothing changes, and the choices stay in the window.
2. A field that is no longer as it was seen stops everything. The new value is kept as the reading, and the page shows it before the person can save.
3. What was not chosen goes to the history of the task. **When it cannot be written there, nothing changes.**
4. The record is saved. What is left to send is shown whole, and is sent only after another press and the dialog.

**A difference from the drawing of E-10, decided on 25 December 2026.** The drawing saves the choices and writes them with one press. The app needs two:
one saves here, one sends. The rule of [writes.md](writes.md) comes first: the whole of a write is shown before anything is written.

## A task that is no longer found

`notFoundSince` in the record is the time when the platform first did not show the task. It is there after a restart too, and it is optional: a record without it is as whole as before.

- **Only a reading of that very task writes it**, when the platform answered `notShown: true` (interface 2.1). For GitHub that means: the issue is not there, was deleted, or was moved to another repository, and the repository itself can be read under the same name. An account that sees nothing of the repository, no network, a project with another repository, and an import in which the task does not come prove nothing.
- Any reading that has the task takes it away, an import too: `keptWith` starts from the new record.
- The first time stays. The copy stays too, with what the person wrote.
- The answer for an issue that was moved is another issue, with another number. It never takes the place of this one.

## Without a network

- The page says since when the platform gives no answer, as far as this run of the app has seen, and the time of the copy.
- The app asks again by itself, a minute later, for the task that was read last, and stops at the first answer. **It only reads. Nothing is prepared or sent by itself, also when the network is back.**
- Another project ends the asking.

## What the page does not know, and says

- Who changed a field on the platform, and when: the app does not read that history.
- Why a task is no longer shown. It may have been moved or deleted, or the account may not see it any more. The copy stays, and the list does not mark it.
- The state in a Project: a task is read again by itself, without its board.
- Of a task of Jira only the person and the state can be sent. A title, a text and the labels stay here, and the page says so.

## Tests

`test/tasks/sync-app.mjs` has the computer's side over the real store, history and writes: `net.on` is the network, `minute()` lets a minute go by, `here` and `there` change one
side. `test/unit/task-sync-page.test.mjs` goes through the page with it. Neither was tried on the real GitHub.
