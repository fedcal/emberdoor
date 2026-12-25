# The files of the tasks in a project

For whoever builds T3, T8 or D7 of [the plan](../../../docs/requirements/app-tasks-plan.md). Two files, and no other name is accepted: `tasks.json` and
`tracker.json`, in the folder that keeps the state of the project. Reading and writing are two things: **what counts is read from the main
branch, what a person changes is written in the working folder**, and counts only once it is on the main branch.

## Read what counts

```js
const found = await mainBranchFile.read(project, 'tasks.json');   // computer/tasks/main-branch-file.mjs
const { state, approvers, members, automatic, limits } = taskRulesOf(found);   // core/tasks/rules.mjs
```

- The main branch is the default branch of the remote `origin`, as this clone knows it, at the commit fetched last. Nothing is fetched here. Say `branch` and `commit` on the page.
- `approvers` has somebody only when `state` is `found`. The others are `empty`, `absent`, `damaged`, `newer`, `no-git`, `no-repository`, `no-main-branch`, `link`, `size`, `text` and `unreadable`. Each needs a sentence of its own, and none of them lets anybody approve.
- `members` is null when it is not known. That is not a group of one.
- For `no-main-branch` the way out is `git remote set-head origin --auto`, which the person runs.
- `tracker.json` has no contract yet: `text` is what is there, and its reader is T3's.

## Write with a difference

```js
const { text } = await writer.read(project, name);                      // computer/tasks/project-file-writer.mjs
const shown = await writer.propose(project, name, { before: text, next });
const { outcome } = await writer.confirm(project, shown.id, (facts) => ({ title, lines, button }));
```

- Make `next` with `setAt` of `core/json-text.mjs`, so that the rest of the file stays as it is. A new file ends its lines with `\n`, the last one too.
- Show **all** the `lines`, and `other` when it is there: the project then has a second folder with this file.
- The difference is from the file in the working folder, with three lines around each change. What the branch had already changed elsewhere in the file is not in it, so say when that file is not the one of the main branch.
- `wrong` has `problems`, each with a place and a code: those of the contract, and `unseen`, `hidden`, `secret`, `size` and `too-long` for a text that the difference could not show as it is.
- `confirm` asks in the dialog of the system and writes only the last difference that was shown. While the example is open that dialog refuses, and nothing is written.
