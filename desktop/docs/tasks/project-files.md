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
- **What goes without asking a person needs `latest`:** `await mainBranchFile.latest(project, ['tasks.json', 'tracker.json'])` answers `{ [name]: found }`, both fetched now and out of one commit. When the remote does not answer, neither is read, and no older copy takes its place.
- **When `wasRead` is false, nothing is judged and nothing is written.** `not-fetched` means that the remote did not answer, `main-branch-differs` that it names another main branch than this clone, and `sign-in-in-address` that the address of `origin` has a password or a token in it.
- The project is only read, and none of its objects is used for the rules. One commit is fetched into an empty repository in a folder of its own, which is removed, and it has to be the one that the remote named just before. A branch that moved in between gets `not-fetched`: read again.
- The remote is asked to leave out every file longer than 256 KiB. A `tasks.json` that was left out is `size`, never `absent`, and nothing is fetched later. A server that does not know how sends everything, and one that refuses is asked a second time for everything: there a large repository on a slow line may not make it in the 20 seconds of each try, and gets `not-fetched`. So may one with very many small files, which always come.
- The address is `https://`, `ssh://` or `me@host:path`; any other is refused before git is given it. The sign-in is the person's own for git. Settings that are only in the project, such as a credential helper or a proxy, are not used there, and neither are those that the person has for one folder (`includeIf "gitdir:…"`): such a project may get `not-fetched`.
- An address with a password is not used, because git would give it to the person's own store of passwords. The way out is to take it out of the address (`git remote set-url origin …`) and to sign in as usual. Never show the address: git's own programs have it in their arguments, where others on the computer can see it, so a name in it is no secret there.
- What git starts ends with it, after an answer, an error or the time. On Windows only git itself is ended when the time is over. A program that leaves its group by itself, such as the shared connection of ssh (`ControlPersist`), stays: the person asked for it.
- `approvers` has somebody only when `state` is `found`. The others are `empty`, `absent`, `damaged` and `newer`, and with `wasRead` false `no-git`, `no-repository`, `no-main-branch`, `not-fetched`, `main-branch-differs`, `sign-in-in-address`, `link`, `size`, `text` and `unreadable`. Each needs a sentence of its own, and none of them lets anybody approve.
- `members` is null when it is not known. That is not a group of one.
- For `no-main-branch` and `main-branch-differs` the way out is `git remote set-head origin --auto`, which the person runs, after a `git fetch`.
- `tracker.json` has no contract yet: `text` is what is there, and its reader is T3's.

## Read an answer

`approvalIn(text)` of `core/tasks/rules.mjs` gives `{ approval, problems }`. No problem means that the file keeps the rules of `approval.v1`, which is the first of the things that `valid` stands for; T8 adds the others. Give `approval` on as it is, also with problems: `stepOf` lets who said yes take it back.

- An answer from more than five minutes ahead of the clock of the computer has the problem `future`. The framework does not look for it, so `emberdoor validate` lets it pass. Do not order the answers by `at`: whoever writes the file chooses it.
- The size is not looked at here: do not read a file longer than `MAX_BYTES`.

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
- The new text is written beside the file and takes its place in one step. If the computer stops in between, the file is whole and `tasks.json.<id>.part` stays beside it. It is not removed at the next writing, because another window could be writing it: the person deletes it, and does not commit it.
- `confirm` asks in the dialog of the system and writes only the last difference that was shown. While the example is open that dialog refuses, and nothing is written.
- A fourth argument of `confirm`, a function, looks once more after the yes at something outside the folder, such as the main branch. When it answers false nothing is written, and the outcome is `held`.
