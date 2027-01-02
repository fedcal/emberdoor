# Writing on a platform, and what whoever uses it must do

For every slice that changes something on GitHub or Jira. This is slice W1 of [the plan](../../../docs/requirements/app-tasks-plan.md). The types are in
[interface 2.2](../../../docs/requirements/app-tasks-interfaces.md). The service is `tasks.writes`, and no other file calls an adapter that writes.

`prepare` reads and says what would change. `send` asks the person in a dialog, reads again, sends each call once and reads it back.
The dialog is left out only for a change that names a rule in `because`, and only when the group and the person agreed to that rule: [automatic.md](automatic.md).

| Outcome of a call | What is proven |
|---|---|
| `done` | the platform shows the value that was asked for, and the account is the one of the dialog. With `by-anybody`, somebody else may have done it |
| `refused` | the platform said no |
| `not-sent` | nothing left the computer, or nothing arrived |
| `unknown` | nothing. It may be there |

## After `unknown`

A call is saved as `unknown` before its program starts. So a crash, a full disk and an answer that never came leave the same thing.
**While a write is unknown, the app sends nothing else for its task and for its item on the platform.** Everything else goes on. What it holds is worked out in
`src/core/tasks/write-holds.mjs`:

| Held | For |
|---|---|
| the task that `prepare` was told, or that is the target | every kind |
| `place` and `target` | every kind but `create` |
| the branches in `with.base` and `with.source` | `merge` |
| the environment in `with.environment` | `start-deployment`, `answer-deployment` |
| the main branch, which is the target | `move-main` |
| every other new task in that place, unless both are of a local task of their own and have different titles | `create`, until it has a number. Then that number |

A change that does not say these is refused with `bad-change`. A held one is refused with `one-is-unknown`, and `prepare` and `resume` say in `writeId` which write has to be looked at.
**A task of this computer is made once.** When a `create` of it was given a number, by the history of the task or by the open list, every other one is refused with `made-already`, in whichever place and also when all of that write is over. When the history cannot be read it is refused with `made-not-known`. It is looked at for the preview, before the question and right before the call. The rest of the write that made it can go on.

**The limit of that.** It is known only from the files of this computer. When the history of the task was deleted with all that lay beside it, or replaced by an older one that is whole, or when all the data of the app was put back from a copy made before the sending, nothing here can tell that the task was made. If the task is still listed under its key of this computer, the app lets it be made again, after the dialog. So after putting data back, look on the platform before sending a task that is only here.

Two writes that hold the same thing are never under way together. **When the list of the open writes cannot be read, nothing at all is sent**, because nobody knows what is held.

There are three ways out, and no time ends it:

1. `look(writeId)` only reads, with the account that wrote. Of a value for which GitHub says when it was last touched (a state, people, a title, a text, labels, a status) it can
   prove that nothing arrived: five minutes after the attempt, with both clocks in agreement, and with the thing not touched since. **A comment, a new task, a branch, a commit
   and a place in a Project are found, or stay `unknown`**: they may have been there and be gone again. A comment or a task whose number is known is looked for by that number.
   **Without the number nothing is recognised by its words**: those that look the same are in `candidates`, for the person to look at, and the write stays `unknown`. The numbers
   that other open writes, or earlier ones of the same task, have made are left out. One made for another task, and finished, may be among them.
2. `itIsThis(writeId, candidate)`: the person says that one of the `candidates` is what was sent. The app looks again first, so only one that the platform shows at that moment can be chosen, and
   then asks in a dialog. One that another task of this computer has is refused (`taken`), and so is one of which that cannot be read (`taken-not-known`). An imported task that is only a copy of it is no obstacle. Only the tasks of the open project are compared, so whoever calls it first makes sure that the write is of that project. The call becomes `done` with `saidBy: 'person'` and
   without `readBack`: **said, and not proven**, on the page and in the history. Nothing is sent, and what is left of the write can go on. The app never chooses by itself, also when there is only one.
3. `letGo(writeId)`: the person looked on the platform and says so in a dialog. After that the app can write the same thing a second time.

A clock that was ahead does not lock a person out. When the attempt lies more than five minutes in the future, nobody knows when it began: a look answers `time-not-known`, and a person can let go
at once when no program is there any more, with a line in the dialog that says why. Nothing is sent by that.

A line of the history that cannot be read stays in the file. When it is the whole file, or the file is gone and only an older copy lies beside it, an empty line stays in its place, so adding to it never makes it look whole. `history.read` says `damaged` and gives the others, and a look says `historyNotRead`: draw it with `task.write.history-not-read`.

While a program from before a restart is there, `look` and `letGo` answer `still-running`: it may be ours and still sending. When this run of the app is an hour old, its number may be of
another program: a look still says the same, and a person can let go, in a dialog that says that the program is there. The saved date is not looked at, because the clock can have moved.
**That hour is one of this run of the app: it begins again at each start, and may count only while the computer is awake.** So whoever never keeps the app open for an hour waits for as long as some
program has that number. For a write from before this run that has no number, `letGo` answers `too-early` for the first five minutes, and no `look` says `not-sent`: the app may have ended before it could save the number.

## What the next slices must do

- **Draw the whole preview**: every `before`, `after` and `more`, to the last character, and characters that are not seen as `plain.mjs` draws them. The
  dialog has 20 lines. It says how much is missing and sends the person to the page. It also draws several spaces in a row as one.
- Show the writes of `open()`, with a way to look, to go on (`resume`) and to let go. Without it a person can be stuck. Show the `candidates` of a call, each with its link and
  the button of `itIsThis`. A call with `saidBy` is never called proven or read again. A new task that the person let go is not joined to the local one: the person imports it.
- J2 names the call of a comment `comment` and that of a new task `create` or `issue`. By these names the service knows what a look can never prove not to have arrived.
- D1 gives `prepare` the name of the branch that a merge comes from, in `with.source`. `head` is only the commit, and without the name the merge is refused.
- Give `{ task }` to `prepare` for a branch and for a new task. A branch without the key of the task in its name is refused.
- Say each `reason` and `detail` with its text, `task.write.reason.*` and `task.write.detail.*`. A new word needs a new text in `src/parts/task/write-words.mjs`.
- An adapter for other kinds (D1, D2, D4, J2) is a `PlatformWriter`. It adds each new `what`, and each name of `more`, to `src/core/tasks/write-dialog.mjs` and to the texts, and a title
  for each kind. Without them the dialog refuses to open, and nothing is sent.
- Commits that stay on this computer (T7, T8) use `gitObjects.commit`. It is not a write on a platform and has no dialog of its own.
- **A push carries one commit.** Whoever saved several versions on this computer sends them one by one, each with its own `prepare` and its own yes. More than one, or one that joins two
  branches, is refused with `not-one-commit`: the page shows the difference between two states, and what one commit adds and a later one removes would be sent without being seen.
- The first slice that draws the preview tests it with a long text and with characters that are not seen.

## Starting a program that must end

`runProgram` in `src/computer/tasks/program.mjs` is for every program that uses the network, also when it only reads (F4, T6). `src/computer/run.mjs` ends one program, and what that one
started goes on; here the whole group ends.

- `runProgram(file, args, { cwd, env, timeoutMs, input, started, signal })` answers as `run` does, `{ code, stdout, stderr, reason }`, and `program`. So it can take the place of `run`.
- After `timeoutMs`, after 8 MiB of output, or when `signal` is raised, the answer comes at once with `code: null` and the `reason` `timeout`, `too-much` or `stopped`. It does not wait for
  a program that left the group and holds the output open. Such a program is not ended.
- `program: null` means that nothing was started. Every other failure may have sent something.
- `ownWriter(name, given).start(args, options)` also finds the program of the person, and never one of the project.
- Windows has no groups: there only the program itself is ended.

## git

A commit is made in an empty repository of the app's own, over the objects of the project. Hooks, filters, attributes and settings of the project are not read there.
The step that moves a branch or a note is made in the project's own repository, with the question of the plugins first (`src/computer/tasks/git-starts.mjs`): when the project's settings name a program that this step could start, it is not taken, and the answer is `not-allowed`, `git-refused`.
Two steps touch the project's repository, with hooks off: they see whether the branch is open in a folder, and move that one reference from its expected value. When that branch is only
another name of a second one, the second one stays where it is. The project's own list of its commits (`commit-graph`) is never believed.
Under the example both a commit and a write are refused, with the error `example-open`.
The push goes over https to an address written in the code, with the sign-in of the same `gh`, and never moves a branch back.

## What is not proven

- **Nothing was called on the real GitHub.** Paths and fields are from its documentation, and the tests use an invented one. That a new comment or a changed
  label moves `updated_at` of an issue is an assumption, and so is that `gh` refuses to sign in git for an account that is not the active one.
- If GitHub keeps a text in another form, with other line ends or without the last spaces, what is read back differs and the call stays `unknown`.
- **A request that a network holds back for more than five minutes is written when it arrives.** A comment or a task that the person let go and asked for again is then there twice. A
  title, a text, people or labels cover what a colleague wrote in the meantime, and nobody is told: GitHub takes no condition with these changes.
- That the platform has the commit where a new branch starts is asked by its number. Whether it is in this repository or only in a copy of it that somebody made is not known.
- If another account signs in to `gh` between the last check and the call, that account writes. The app sees it afterwards and says `unknown`.
- Commits are not signed: a project that wants signed ones refuses them, with the detail `needs-signature`.
- Not tried: Windows, a repository with part of its history, a proxy that is only in the person's settings of git.
