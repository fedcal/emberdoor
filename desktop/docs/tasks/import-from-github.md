# Import from GitHub

Slice T2 of [the plan](../../../docs/requirements/app-tasks-plan.md): screens E-02 and E-04, the part `taskImport`, a page without an entry in the menu that opens from the list of the tasks. Not published: it is behind the switch `tasks`.

## What it asks, and how

All calls are a GET, made by the person's `gh`; the list is `src/core/tasks/github-paths.mjs`, with the pages of docs.github.com that were read for it. Boards are read through the
REST endpoints of Projects, so GraphQL, which is a POST, is not used. The repository is the one of the delivery file of the project; the boards are all those of its owner, the ones that hold items of this repository first (the first 30 are asked). How many issues each choice has comes from the search; a board has no such number.

| Reading | Limit |
|---|---|
| issues and items of a board | 50 to a page, then 10 or 1 when the answer is larger than the program may print |
| comments | at most 5 pages for a task, and 500 calls for a reading; a task beyond that says `comments` in `unread` |
| one reading | 1,200 calls; what is left is read by going on from where it stopped |

`list()` answers as interface 2.1 says and adds `rest`: the counts, `next` (to give back as `filter.from`) and `until`. `onPage`, `filter.known`, `filter.since` and `count` are as the interface says.

## When a reading says it is finished

Only when nothing can have been missed. Issues are asked with `state=all` also for the usual choice, so that closing one does not move the others up. A reading that was cut goes on from the last page it read, not from the one after; what
comes twice is kept again and counted once. A next page that cannot be followed, and a stop or a limit among the comments of the last page, make it a part.

After each page from the second on, the one issue at the place where the page before ended is asked for. When it is not the last one that was read, the list moved, and the page before is read again, at most 3 times in one reading. A page read again, and the first page
after a pause, is taken only when it holds a number that was already read (`next.read` keeps the last one), or the page before it is asked, within the same 3 times. After these the reading goes on to the end, is `partial` with `unexpected-answer`
and `rest.moved`, and going on starts from a page from which nothing is missing.

A list followed by an `after` cursor, such as a board, is not checked. GitHub documents neither its order nor what a cursor keeps, so it is **not proven** that a card moved during the reading is read; the page of a board says that such cards may
be missing.

## What is kept

- A task from GitHub has the key of its issue number. So from a board only the issues of the repository of the project are taken: another repository's `#70` would be the same folder.
- `state` is the word of the board; without a board `open`, or `closed:` and the reason GitHub gives, so that cancelled is never read as done.
- `kind` is the name of the type that GitHub gives the issue, and is absent when it gives none. A label `bug` is a label. A later reading without a type takes it away.
- `names` are those of who has the task and of who wrote its comments: the name when GitHub gives one, which it seldom does, else the login.
- Each page is kept as it arrives, with the records of slice T1, under the project that was open when the import started.
- A task that is there already keeps what the person wrote: only `read` changes. It is updated also when the choice leaves it out, for example because it was closed.
- A record that cannot be read, is of a newer app, or came in a form that the store refuses, is counted and named, and left as it is.
- Drafts of a board are counted and not imported: interface 1.1 has no key for them. Attached files stay links in the text.

## Not proven

Nothing here was tried with a real account: the fields of the items of a board, whether an issue on a board comes with its type, `repo:` in the `q` of the items, what an item that the account cannot see looks like, and the header that says which scopes a token has are as docs.github.com
describes them.
