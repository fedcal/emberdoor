# The analysis of a task

For slice T7 of [the plan](../../../docs/requirements/app-tasks-plan.md), and for whoever writes or reads an analysis after it: T8, K2, C3 and C4.
The only file of the app that knows the form is `src/core/tasks/analysis.mjs`.

## The document

One file for each task: `docs/tasks/<key>/analysis.md` or `analisi.md`, on the branch `analysis/<key>`. The file that is there says the language.
**Both files together are an error**, and so is one of the two names with other capital letters: nobody could say which one was approved.

It has twelve parts. Each is a heading of the second level with exactly this name; capital letters and spaces do not matter.

| Id | `analysis.md` | `analisi.md` |
|---|---|---|
| `goal` | Goal | Obiettivo |
| `outcome` | What a person will be able to do | Che cosa potrà fare la persona |
| `changes` | What changes | Che cosa cambia |
| `files` | Files that change | File toccati |
| `discarded` | Alternatives set aside | Alternative scartate |
| `risks` | Risks | Rischi |
| `outside` | Outside this task | Fuori da questa attività |
| `proofs` | Planned proofs | Prove previste |
| `documents` | Documents to update | Documenti da aggiornare |
| `estimate` | Estimate | Stima |
| `questions` | Questions | Domande |
| `unknown` | What is not known | Che cosa non so |

- A part with no words is empty, and so is one with only a comment, headings, the names of columns, or "to do". What is empty on purpose is written: "No risk was found".
- Other headings of the first or second level are allowed. They end the part before them.
- Everything is read from the tree of the [reader of documents](document-reader.md), so a heading in a quote, a list or a block of code is not a part.

## The conditions

**Every row of every table in `proofs` is a condition**, with three columns: `**C1.** what has to be true`, the proof of the code, and the proof in the product.

- A number is `C1` to `C999` and never changes. `nextCondition(texts)` gives a new one, above every number of every version and of the draft, so the number of a condition that was taken away is not used again. `movedNumbers` finds a number that now stands for another condition.
- A proof that is not needed says why: "None: the proof of the code is enough". "None" alone is a proof that is missing.
- That one condition is about what goes wrong and one about a limit (REQ-DESK-210) cannot be read from the words. Nothing checks it: the person who approves has to.

## The questions

In `questions`, `- [ ] …` is a question without an answer, and `- [x] … the answer` has one. Any other sentence of that part with a question mark is open as well.
**An open question stops the approval.** Its number is `blocking` in the fact of the step.

## What the task touches

The table of [interface 1.4](../../../docs/requirements/app-tasks-interfaces.md) can be in any part, and the app writes it in `changes`. `touchesIn(text)` answers `{ problem, touches, doubts, bare }`, always with the
sixteen areas. K2 writes a second reader in the plugin, and `plugins/emberdoor-core/test/fixtures/task-touches.json` holds the two together. The rules that a reader without a tree can follow too:

- The words `emberdoor:touches` are in the whole document once, in `<!-- emberdoor:touches -->`. Twice is two tables, also in a sentence.
- The mark is alone on its line, from the first column, outside a block of code. The table begins on the next line and has four columns. Every line under it, up to an empty one, is a row.
- Names, answers and kinds are read as they are written, with one pair of backticks taken away. A name that only looks like one of ours when it is drawn is a name that is not understood.
- *Where* counts when it has a letter or a digit, no character that is not seen, and at most 1,000 characters.

A row that is not known does not stop the approval: it is shown, and lets nobody go.

## Versions, on the branch of the task

`src/computer/tasks/analysis-branch.mjs` reads and saves, without the working folder and without the branch that is open.

- **A version is a commit that changed the file**, and its number is a count. So one that somebody made by hand is a version too, with their name. The file has no number in it: the approval has the digest of its bytes, which is what counts.
- A new branch begins at the main one, as this clone knows it (`refs/remotes/origin/HEAD`), or at what is open here when the project has no platform. It never begins at the branch that somebody is working on while there is a platform.
- `save` is refused when the last version is not the one that the person had before them (`other-version`), when the branch is open in a folder (`branch-in-use`), when the two branches have parted (`apart`), and when a number stands for another condition (`number-moved`).
- **A branch that somebody has open is never moved**, because the files in that folder would look changed. The page names the `folder` and says how to go on: `git switch --detach` there, which changes no file, or `git worktree prune` when the folder is gone. The draft stays. A folder with no branch of its own (detached) is in nobody's way. Limit: git does not name a folder in the middle of a rebase of the branch.
- **The app does not fetch the branch to show it.** What a colleague sent is seen after a `git fetch` of the person, or after `latest`, which asks the platform before a phase that needs a yes and before a withdrawal is written ([the approval](approval.md#where-an-answer-is)). So the page says when that was, in every state of a task that can be on a platform, and with no analysis it says that none is known *on this computer*.
  The time is that of `FETCH_HEAD`, and only when all the branches of `origin` were asked for (`src/computer/tasks/last-fetch.mjs`). After a clone, a fetch of one branch, a fetch from another repository or one that failed it is "not known". It is also not known when the only branch of the platform is the one that is open: git writes the same then as for a fetch of that branch alone. When the platform's branch is further on, that one is read, and the next version goes on from it.
- When a part of the history is missing, as in a clone with `--depth`, the version is not known: `history-not-read`.
- **A file can begin with a byte order mark** (U+FEFF), as some editors write it. The mark stays in the file as it is: a correction, a part that goes back and a new version neither add it nor take it away. It is part of the bytes, so of the digest, and an approval lapses when it comes or goes.
  It is no part of the text: no page and no dialog draws it, and where a whole file or its difference is shown one sentence says that it is there, that it came or that it went. When two versions are joined it is no choice: the change of whoever added it or took it away stays.
  Anywhere else the same character is one that nobody sees, and it is refused. The rule is in `src/core/tasks/byte-order-mark.mjs`.
- The message of the commit has `Task-Text:`, the digest of the text of the task that was read when it was saved.

**A save sends nothing.** Sending is `tasks.writes` with the kind `commit`, one version at a time. A task that is only on this computer is refused before anything is prepared.
After `done` the clone notes where the platform's branch is, as `git push` does, also when git does not say who the person is. When it cannot be noted the version is sent all the same, and until the next `git fetch` the page says that the others do not see it yet.

The fact `analysis` of the step is null with no analysis and in a folder that is no repository. It throws when there is one that cannot be read, two languages included, and when git did not say:
`no-git`, `git-silent` (no answer in time) and `git-refused`. `no-repository` is only what git itself said. `author` throws in the same three cases, and is null only when git has no name. Many tasks ask together: they share one look at the branches for two seconds, and
the answer about one task is kept as long as its branches do not move.

## The draft

`tasks.drafts` keeps one for each task of each folder, in the app's own data: `read`, `save`, `remove`. When the folder was renamed or moved, the drafts come to the new one before the tasks (`bring`), and one that is there already is never replaced: the other stays in the old folder. A draft has the version it began from, with its text, so a version that arrived meanwhile can be told from what the person changed.

## The pages

`src/parts/analysis` is a panel of the page of the task: `reading.jsx` (E-13), `sending.jsx`, and `correcting.jsx` (E-14). The panel reads when it is shown, and again when something about the task changes.

- The page says what is missing first, by name, then who else can see the analysis, the summary, the version, and the text. What the document does not say is "not said", never a guess.
- **A link leads only to a title of the same document.** Any other address is written out and cannot be pressed.
- The text is corrected one paragraph or list at a time, as it is written in the file. Code, titles and other tables are corrected in the file. The conditions and what the task touches have a page of their own, below.
- The window sends the words of one piece, with a `stamp` of the text that it saw. When the text is another one by then, the answer is `analysis-changed`, and nothing is written.
- A piece cannot change another part: a title of a part, a block that is not closed or a character that nobody sees is refused, and the words stay in the field.
- What is typed is saved half a second after the first letter that is not saved yet. While that fails, the page says so, the words stay in the field, and `unsaved` is true. Another task can be opened meanwhile: the words are there again when the first one is.
- **While a paragraph is kept, a part goes back, versions are joined or one is saved, no paragraph opens and no letter gets in** (`error.busy`): the page that comes back closes the field.
- A version that arrived meanwhile is joined part by part, and the conditions one by one. Only when both changed the same part the person chooses, with both texts whole in sight.
  The choices are about one version, whose commit goes back with them (`seen`). When another one is there by then, nothing is joined: the page shows the two texts of now, and nothing is chosen.
- The computer's side keeps the text that was opened until there is a draft. So the first letter is saved also when a version arrived, or the analysis went away or cannot be read, after the page was opened.

## Written in fields

`src/parts/analysisWrite` is a page of its own (E-41, E-42, E-43, E-45), with three tabs: the text, the conditions, what the task touches. The way to it and what happens after a save are in the panel (E-40, E-44).

- **The document stays the only thing that is kept.** `forms.mjs` reads the fields from it and writes one field in its place, and reads back what it wrote. There is no second reader and no second draft: `analysis.form` and `analysis.fill` work on the draft of the paragraphs, in the same queue.
- An analysis that begins from nothing has the language of the app. Until something is written nothing is kept, and its `stamp` is `new:<language>`.
- **Words that the document cannot take are kept beside it**, in `held` of the draft, by field: the title of another part, a block or a comment that is not closed, a character that nobody sees. The field shows them with the reason. While there are any, `analysis.save` answers `analysis-held`.
- **What is typed while a version is being saved is not in it.** It goes into a new draft, the page stays open, and it says that the version was saved without those words. What is typed in a condition while it is being taken away goes with the condition.
- A part whose last version has titles, code or other tables is shown as it is written, and is corrected in the file or by the paragraph.
- A new condition has the next number after every version. When the versions cannot be read, no number is given.
- **The conditions of the platform are text from outside.** They are shown as they would come in, on one line, with the characters that nobody sees written out and what is suspect marked. They come in only at a press, with no proof, and only when they are still those that were shown.
- When a version arrived meanwhile, conditions are joined one by one. If both sides gave the same number to a new one, the one of the draft takes the next number, and the page says so.
- Taking away a condition that no version has as it is now asks first. A number that was taken away is not used again.

## What is missing

`readAnalysis(text, { language })` says in `missing` what stops the approval, as `what:which`:

| Code | Means |
|---|---|
| `section:<id>` | the part is not there, or is empty |
| `section-twice:<id>` | the part is there twice |
| `no-conditions:` | no condition |
| `no-number:<row>` | a row of a condition without a number |
| `number-twice:<C1>` | two conditions with the same number |
| `code-proof:<C1>`, `product-proof:<C1>` | the proof that lacks |
| `left-open:<line>:<sign>` | the line opens a comment, or an element such as `<pre>`, `<script>` or `<details>`, and nothing closes it |
| `shown-otherwise:` | the reader has a warning about a link: another program could show the text in another way |

**What is not understood counts as missing.** A text that is not an analysis lacks all twelve parts.
**Who approves looks at `missing`, and not at `approvable`**: the step, the approval and the check of the engine. So whatever makes `approvable` false is in this list too.

`left-open` is worked out by `src/core/tasks/document/unclosed.mjs`. The app shows such a sign as a word, while a platform hides what follows it, or shows it as something else. What opens counts also when it is in doubt, and what closes
only when it is not: an end in a block of code, between backticks, in a comment, in a value between quotes or in the cell of a table closes nothing outside it. A sign that is only text goes between backticks, or in a block of code after an empty line.

The pages add one of their own (`saidGaps` in `page.mjs`): `no-words:<C1>`, a numbered condition that says nothing.
