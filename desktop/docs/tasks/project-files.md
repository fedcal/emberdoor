# The files of the tasks in a project

For whoever builds T3, T8 or D7 of [the plan](../../../docs/requirements/app-tasks-plan.md). Two files, and no other name is accepted: `tasks.json` and
`tracker.json`, in the folder that keeps the state of the project. Reading and writing are two things: **what counts is read from the main
branch, what a person changes is written in the working folder**, and counts only once it is on the main branch.

## Read what counts

```js
const found = await mainBranchFile.read(project, 'tasks.json');   // computer/tasks/main-branch-file.mjs
const { state, wasRead, approvers, members, automatic, limits } = taskRulesOf(found);   // core/tasks/rules.mjs
```

A service gets the two adapters as `mainBranchFile` and `projectFileWriter`.

- The main branch is the default branch of the remote `origin`, as this clone knows it. Say `branch` and `commit` on the page.
- **`tasks.json` is fetched at every call**, so call it before an approval is judged and again before one is written. It needs the network and can take some seconds: do not call it while a page is drawn. `tracker.json` is the one that was fetched last.
- **When `wasRead` is false, nothing is judged and nothing is written.** `not-fetched` means that the remote did not answer, `main-branch-differs` that it names another main branch than this clone.
- The project is only read: the fetch goes into a folder of its own, which is removed. It takes the address of `origin` over https or ssh, and the person's own sign-in for git. Settings that are only in the project, such as a credential helper or a proxy, are not used there: such a project gets `not-fetched`.
- `approvers` has somebody only when `state` is `found`. The others are `empty`, `absent`, `damaged` and `newer`, and with `wasRead` false `no-git`, `no-repository`, `no-main-branch`, `not-fetched`, `main-branch-differs`, `link`, `size`, `text` and `unreadable`. Each needs a sentence of its own, and none of them lets anybody approve.
- `members` is null when it is not known. That is not a group of one.
- For `no-main-branch` and `main-branch-differs` the way out is `git remote set-head origin --auto`, which the person runs, after a `git fetch`.
- `tracker.json` has no contract yet: `text` is what is there, and its reader is T3's.

## Read an answer

`approvalIn(text)` of `core/tasks/rules.mjs` gives `{ approval, problems }`. No problem means that the file keeps the rules of `approval.v1`, which is the first of the things that `valid` stands for; T8 adds the others. Give `approval` on as it is, also with problems: `stepOf` lets who said yes take it back.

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
