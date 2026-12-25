# Import from GitHub

Slice T2 of [the plan](../../../docs/requirements/app-tasks-plan.md): screens E-02 and E-04, the part `taskImport`. Not published: it is behind the switch `tasks`.

## What it asks, and how

All calls are a GET, made by the person's `gh`; the list is `src/core/tasks/github-paths.mjs`, with the pages of docs.github.com that were read for it. Boards are read through the
REST endpoints of Projects, so GraphQL, which is a POST, is not used. The repository is the one of the delivery file of the project; the boards are those of its owner.

| Reading | Limit |
|---|---|
| issues and items of a board | 50 to a page, then 10 or 1 when the answer is larger than the program may print |
| comments | at most 5 pages for a task, and 500 calls for a reading; a task beyond that says `comments` in `unread` |
| one reading | 1,200 calls; what is left is read by going on from where it stopped |

`list()` answers as interface 2.1 says and adds `rest`: the counts, `next` (to give back as `filter.from`) and `until`.

## What is kept

- A task from GitHub has the key of its issue number. So from a board only the issues of the repository of the project are taken: another repository's `#70` would be the same folder.
- `state` is the word of the board; without a board `open`, or `closed:` and the reason GitHub gives, so that cancelled is never read as done.
- A task that is there already keeps what the person wrote: only `read` changes.
- Drafts of a board are counted and not imported: interface 1.1 has no key for them.

## What it needs from the records of the tasks (slice T1)

`tasks.store.list()` answers every record that can be read, and `tasks.store.save(task)` writes one. Without them the page says that the app cannot keep tasks, and asks nothing.

## Not proven

Nothing here was tried with a real account: the fields of the items of a board, what an item that the account cannot see looks like, and the header that says which scopes a token has
are as docs.github.com describes them.
