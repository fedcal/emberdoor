# Writing on a platform, and what whoever uses it must do

For every slice that changes something on GitHub or Jira. This is slice W1 of [the plan](../../../docs/requirements/app-tasks-plan.md). The types are in
[interface 2.2](../../../docs/requirements/app-tasks-interfaces.md). The service is `tasks.writes`, and no other file calls an adapter that writes.

`prepare` reads and says what would change. `send` asks the person in a dialog, reads again, sends each call once and reads it back.

| Outcome of a call | What is proven |
|---|---|
| `done` | the platform shows the value that was asked for, and the account is the one of the dialog. With `by-anybody`, somebody else may have done it |
| `refused` | the platform said no |
| `not-sent` | nothing left the computer, or nothing arrived |
| `unknown` | nothing. It may be there |

## After `unknown`

A call is saved as `unknown` before its program starts. So a crash, a full disk and an answer that never came leave the same thing.
**While one write is unknown, the app sends nothing else, for any task and any platform.** There are two ways out:

1. `look(writeId)` only reads. For a value that is set, such as a state or a title, it can prove that nothing arrived: five minutes after the attempt, with
   both clocks in agreement, and with the thing not touched since. For a new task it never can.
2. `letGo(writeId)`: the person looked on the platform and says so in a dialog. After that the app can write the same thing a second time.

## What the next slices must do

- **Draw the whole preview**: every `before`, `after` and `more`, to the last character, and characters that are not seen as `plain.mjs` draws them. The
  dialog has 20 lines. It says how much is missing and sends the person to the page. It also draws several spaces in a row as one.
- Show the writes of `open()`, with a way to look, to go on (`resume`) and to let go. Without it a person can be stuck.
- Give `{ task }` to `prepare` for a branch and for a new task. A branch without the key of the task in its name is refused.
- Say each `reason` and `detail` with its text, `task.write.reason.*` and `task.write.detail.*`. A new word needs a new text in `src/parts/task/write-words.mjs`.
- An adapter for other kinds (D1, D2, D4, J2) is a `PlatformWriter`. It adds each new `what`, and each name of `more`, to `src/core/tasks/write-dialog.mjs` and to the texts, and a title
  for each kind. Without them the dialog refuses to open, and nothing is sent.
- Commits that stay on this computer (T7, T8) use `gitObjects.commit`. It is not a write on a platform and has no dialog of its own.

## git

A commit is made in an empty repository of the app's own, over the objects of the project. Hooks, filters, attributes and settings of the project are not read there.
Two steps touch the project's repository, with hooks off: they see whether the branch is open in a folder, and move that one reference from its expected value.
Under the example both a commit and a write are refused, with the error `example-open`.
The push goes over https to an address written in the code, with the sign-in of the same `gh`, and never moves a branch back.

## What is not proven

- **Nothing was called on the real GitHub.** Paths and fields are from its documentation, and the tests use an invented one. That a new comment or a changed
  label moves `updated_at` of an issue is an assumption, and so is that `gh` refuses to sign in git for an account that is not the active one.
- If GitHub keeps a text in another form, with other line ends or without the last spaces, what is read back differs and the call stays `unknown`.
- A request that a network holds for more than five minutes, and that was asked for again, is written twice.
- A comment that somebody deleted after it arrived is not found, and counts as not arrived.
- If another account signs in to `gh` between the last check and the call, that account writes. The app sees it afterwards and says `unknown`.
- Commits are not signed: a project that wants signed ones refuses them, with the detail `needs-signature`.
- Not tried: Windows, a repository with part of its history, a proxy that is only in the person's settings of git.
