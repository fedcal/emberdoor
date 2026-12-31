# Plan of the app's task cycle (2026-12-25)

How the desktop app gets from "it shows and approves an example" to "it takes a task from Jira or GitHub to production", cut into slices that one agent or person can finish, and that several can build at the same time.
The reasons are in [ADR-0013](../adr/0013-merge-to-a-development-branch-then-try.md) and [ADR-0014](../adr/0014-drive-the-installed-claude-code.md) (both proposed), and the shared
signatures in [the interfaces](app-tasks-interfaces.md). The screens (E-01 to E-45) were approved on 2026-12-25. **Nothing here is available today.**

## 1. Apart from the preview

The first preview of the app (milestone M175) holds nothing of this that a person can reach, and no file of it. Three separations, each with its proof:

| Separation | How | Proof |
|---|---|---|
| **Preview** | the preview is cut from `wave/app`, where the task work is joined, **with the two switches below off** as they are committed. It was to be kept apart on `work/app-tasks`; decided on 2026-12-31 instead: the repairs the preview needs are made on `wave/app` and would have to be carried to another branch one by one, while a switch is read when the app is built and leaves the files out of the package | on the file that is offered: the list of its archive holds no file of a part named in section 5 and nothing of `tasks/` or `engine/` (`leftOut` in `desktop/scripts/package.mjs` names what was left out; `npm run test:switches` tries both positions) |
| **Task pages**, after the preview | the switch `tasks` in `desktop/src/data/switches.json`, off when committed, read when the app is *built*. A packaged app takes no argument or variable that changes it | with it off: no page, command, news or text of these parts, and none of their files in the package (slice F1) |
| **Engine** | a second switch, `engine`, which needs the first | the same check, and the release check refuses a tag with it on until a file in the repository names Anthropic's answer (slice F1) |

`main` takes the branch with both switches off. Turning `tasks` on is a release decision, after the trial X1.

## 2. Who may do what: the three processes

| Process | May | May not |
|---|---|---|
| **Window** (screens, `*.jsx`, `part.mjs`) | ask by the name of a command, with an id or with what the person typed; keep a draft in memory | read a file, know an address, hold a key, decide, confirm. It never receives a line of Claude Code or the output of a program |
| **Preload** | pass on the commands and news that the built app has, by a fixed list | hold logic. **No slice changes it** |
| **Main** (`src/main`, `src/services`, `src/computer`, `computer.mjs` of a part) | read and write files, start programs by full path, ask in a dialog of the system, call a platform through `gh` or the Jira program | start a program of the project, open a port, keep a credential, answer in the person's place |
| **Outside**: `gh`, `git`, the Jira program, Claude Code, its question tool | each what its row in section 3 says | |

What the window sends is a choice, never an address, a command or a text to run. What would be written is worked out again in the main process.

## 3. The threat of each new write

These rows continue `desktop/docs/threat-model.md`, which ends at T26. Slice F1 copies them there, marked with the slice that makes them true; no other slice edits that file.

| Id | New write or new danger | What is done about it | What stays | Slice |
|---|---|---|---|---|
| T27 | **Reading copy of the tasks** on the computer: texts and names of others | in the app's data folder, outside git; deleted with a button and when the project is removed; never in the log | another program of the same person can read it | T1, T2 |
| T28 | A task's text gives an order to an agent, or hides one from the reader | text is data: drawn as text, sentences that look like orders are marked, hidden characters shown; agents get it marked as outside material | recognition is never complete, and the page says so | T4, C2 |
| T29 | A document draws something it should not, or calls out | the reader builds a tree of a few known elements; no HTML, no script, no image from the network; a link opens only after its address was shown | a text can still say something false | T5, T6 |
| T30 | **Files of the project** (`tracker.json`, `tasks.json`, a document) written wrongly or behind the person | a closed list of names; the difference is shown, asked in a dialog, compared again just before; a link is refused | between the comparison and the write another program can write, as in T22 | F4 |
| T31 | **Commits and branches**: git runs a program of the project, the wrong branch is written, or somebody's work is lost | no working folder: objects written directly, hooks and filters off, one reference with its expected old value, never forced, only names made from the task's key | who may push can change the file afterwards | W1, T7 |
| T32 | **Something on a platform**: not seen, sent twice, in another account's name, "done" when it is not | the one path of interface 2, with the account in the dialog; after an unclear answer that task and that thing on the platform can only be read | the platform's own delay in showing a change | W1 |
| T33 | **The Jira key** gets into the app, an argument, a file, an error, or goes to another site | a separate program is given its *name*; site taken from the committed file, https only, no redirect followed; what it prints is parsed and an unknown field dropped | another program of the same person can read the same store | J1, J2 |
| T34 | **An approval** without a person, of own work, or of another version | the function that writes it is given to one service; dialog of the system; facts compared before and after it; lists read from the main branch; missing list means nobody | a program of the same person can write the file: it is `stated` | T8, D3 |
| T35 | **A merge** of something else than what was read | the platform is given the exact commit; the main branch and protected ones without a right are not offered | a merge is undone only with another change | D1 |
| T36 | **A deployment** started for the wrong place | only the project's own workflow, on an environment that is not production; the running one and the new one are both named in the dialog | what the workflow does is the project's | D2 |
| T37 | **Notes and pictures** of a trial show data of customers | they stay on the computer; each one is ticked to be sent, pictures unticked at first; deleted 30 days after the end | what the person decides to send | D3 |
| T38 | **The yes to production**, or **moving the main branch**, for another commit than the one tried | digests compared before and after the dialog; the move is checked first, is only a fast-forward, and names the commit; without a rule on the platform it is "only written" | an agent with a shell and the person's `gh` can approve: a second person and the platform's rule against self-approval are the protection | D4 |
| T39 | **An automatic step** does more than was agreed | four names only, none of them an approval; the stricter of group and person wins; one failure sets it back to "ask me"; nothing while the app is closed | | D7 |
| T40 | **The question tool** of the engine is answered by another program | a socket only this person can open, a mark for one run, answers made in the main process only | a program of the same person can read the file that holds the mark | C3 |
| T41 | **A run** starts hooks and servers that the project brought, or without Emberdoor's gates | every run leaves out what the project brings; the run ends if `emberdoor-core` did not load or the mode is another | what the person agreed to run | C3 |
| T42 | **Work of an agent** outside its task | a worktree of its own; the main branch is not pushed from there; files changed outside the analysis are shown (E-21) | an agent with a shell can do what the person can; the gates of the plugins judge it | C5, R1 |
| T43 | **The exported history** carries names and texts away | a file chosen in the system's own window, shown before, without comments unless ticked | where the person puts it | D5 |

## 4. Order

The drawing has the main lines only; *After* in each slice is what counts.

```mermaid
flowchart LR
  F1 --> F2 --> T1 & T2 & T4 & T6 & W1
  F1 --> F4
  F1 --> F5 --> T1 & T2 & T4 & T6
  F2 --> F6 --> T1 & T2 & T4 & T8 & C0
  T1 --> T2
  F3 --> K4 --> K5 --> C3
  F3 --> F4
  T5 --> T6 --> T7 --> T8
  F4 --> T3 & T8 & D7
  T2 --> T3
  W1 --> W2 & W3 & W4 & T7
  J1 --> J2
  W1 --> J2
  DB[[delivery branch merged]] --> K1 --> R1 & D1 --> D2 --> D3 --> D4 --> D5
  C1 --> F2
  C1 --> C3
  T8 --> C3
  F3 --> K2 --> C2
```

| Wave | Slices | What a person can do after it |
|---|---|---|
| **0, can start now** | F1, F3, T5, C1, J1, G1, K3 | nothing yet; no two of them touch a file in common |
| **1** | F2, F4, F5, F6, K4 | see an empty task page in a build of a developer |
| **2** | T1, T2, T4, T6, W1, C0, K5 | **make a task on this computer, import from GitHub, read a task and the project's documents** |
| **3** | T3, T7, T8, A1, W2, W3, W4 | **match the states, write and approve an analysis, take a task, create it on GitHub**. Useful without Claude and without Jira |
| **4** | J2, D7, K1, K2 | the same with Jira |
| **5** | K6, R1, D1, D2, D3, D4, D5, D6 | from the merge to production |
| **6** | C2 to C12 | the work of the agents, seen in the app. Not published |

Slices of one wave can go side by side as soon as the ones named under *After* are merged into `work/app-tasks`. Each has a branch and a worktree of its own, and is reviewed by somebody who did not write it.

**Shared files.** What everybody would otherwise edit is prepared once by F1 and F2: the list of parts, the lists of allowed writers and of answers in the tests, the threat model, the wiring of the services, the dialog, the stand-in for `gh`. F2 leaves each part of section 5 as an empty folder that is already on the list, with a stub for its
service. A slice replaces its own stub, and adds its page to `desktop/docs/tasks/<slice>.md`. A slice that needs a shared file changed asks the owner of that file.
The same holds for how things look: F5 makes the pieces, and a screen uses them.

**What only the engine uses is named `engine`.** The parts of the slices C are on the list `engine-parts.mjs`, and their other files are in folders with that name, so that they leave the package with the switch. Such a file may import `core/tasks/`; nothing in `core/tasks/` may import `core/engine/`, and a test of F1 refuses it. The two meet in `src/main/engine.mjs` and `src/services/engine/runs.mjs` (C3),
and the tasks get plain data only (interface 3). The one file for the engine that is always in the package is `src/core/no-engine.mjs` (C1).

**Shared files of the plugins.** A new contract or skill also changes the list in the skill `contracts`, `contracts.test.mjs` with its file of hashes, the server's list, the counts in the README files, the changelog and the generated pages of the site. So F3, K4, K5, K1 and K2 go **one at a time** in that part, in the order in which they are ready.
F3 adds all the contracts of the first waves at once. J1 and K3 add no contract, agent, skill or command.

## 5. Slices

**Size** is the number of turns of one agent, and a guess: S up to 25, M up to 40, L up to 60. No slice of this kind was measured before; the first wave tells whether the guess holds, and a slice that passes 60 is cut.
**Needs** names what is not simply code: Claude, Jira, new graphics, or the delivery branch (`tenant.v2` and `delivery-step.v1` as read there at `5d139178`, still changing). Requirement numbers are those of section 6. Paths without a first folder are in `desktop/`.
**Every slice** starts with its failing tests, keeps `npm --prefix desktop test` green with both switches on and off, has its texts in English and Italian, and passes the checks for keyboard and contrast that the app has.

### Foundations

#### F1. Two switches, and lists that nobody has to share
- **Outcome:** a package built with the switches off is the same app as before; the shared lists of the tests are split by part.
- **Covers:** none by itself
- **Owns:** `src/data/switches.json`, `src/core/switches.mjs`, `src/parts/index.mjs`, `src/parts/task-parts.mjs`, `src/parts/engine-parts.mjs`, `scripts/package.mjs`, `scripts/check-package.mjs`, `scripts/window.mjs`, `scripts/release/guard.mjs`, `test/unit/switches.test.mjs`, `test/unit/boundaries.test.mjs`, `test/unit/native.test.mjs`, `test/allowed/`, `docs/threat-model.md`
- **Contracts:** adds the format of `switches.json`; a developer's own choice is a file that git ignores and that packaging refuses. The two lists of parts are left empty: F2 adds the lines together with the folders, which a test compares
- **Proof:** with both off, no command, news, text or file of these parts in the package; with `engine` on and no answer recorded, the release check fails; a variable or an argument changes nothing in a packaged app
- **After:** nothing · **Needs:** nothing · **Size:** M

#### F2. The task page's frame and the step
- **Outcome:** a page with the strip of steps and one main button, filled by parts that do not know each other.
- **Covers:** 192
- **Owns:** `src/core/part.mjs`, `src/core/tasks/task.mjs`, `src/core/tasks/step-of.mjs`, `src/core/tasks/steps.mjs`, `src/main/main.mjs`, `src/main/wiring.mjs`, `src/main/commands.mjs`, `src/main/confirm.mjs`, `src/services/tasks/index.mjs`, `src/parts/task/`, `docs/add-a-part.md`, `test/tasks/platform.mjs`, `test/e2e/stand-in-gh.mjs`, `test/unit/step-of.test.mjs`, and the empty folder of every part below with its line in the lists of F1
- **Contracts:** interface 1 (1.1 and 1.3) as code; the names of interface 2; **one** dialog that takes a title, lines and the word of its button, so that no later slice edits `confirm.mjs`; a stand-in for `gh` that reads its answers from one file for each slice, `test/e2e/gh/<part>.mjs`; `wiring.mjs` takes `no-engine.mjs` or `main/engine.mjs` by the switch (interface 3)
- **Proof:** a table with one row for each step and for each pair of facts that disagree; no state of the framework without a step; one action or none; the function that writes an approval reaches one service only; the app starts with both switches off, with `tasks` alone and with both, and in the first two every part of the engine answers as switched off
- **After:** F1, C1 (only for `no-engine.mjs`: the rest can begin before) · **Needs:** nothing · **Size:** L

#### F3. The contracts
- **Outcome:** `approval.v1`, `task-rules.v1` and `handoff.v3` exist, marked as incubating.
- **Covers:** none by itself
- **Owns:** `/plugins/emberdoor-core/schemas/approval.v1.schema.json`, `/plugins/emberdoor-core/schemas/task-rules.v1.schema.json`, `/plugins/emberdoor-core/schemas/handoff.v3.schema.json`, `/plugins/emberdoor-core/test/task-contracts.test.mjs`
- **Contracts:** adds the first two from interface 1.2, and `handoff.v3`, which is v2 with an optional `task` (the key) and `round` (a number from 1). v1 and v2 stay valid. No published schema is edited
- **Proof:** the examples pass, each forbidden thing fails: an unknown field, a name for a person, an `automatic.production`
- **After:** nothing · **Needs:** the pages that the site generates from the schemas, renewed in the same commit · **Size:** S

#### F5. The pieces of the screens
- **Outcome:** every piece that the approved screens use more than once exists, so that no screen adds a style.
- **Covers:** none by itself
- **Owns:** `src/ui/kit.jsx`, `src/ui/controls.jsx`, `src/ui/surfaces.jsx`, `src/ui/difference.jsx`, `src/ui/theme-styles.mjs`, `src/ui/layout.mjs`, `src/ui/task-pieces.jsx`, `src/ui/theme/index.mjs`, `test/unit/task-pieces.test.mjs`
- **Contracts:** the strip of steps, the before and after of a write, the row of a task, the mark "agent", "not known" and "not enforced", a list to tick. A slice with a drawing of its own (a document, the room) has one style file of its own in `src/ui/theme/`
- **Proof:** each piece in light and dark, with contrast measured, by keyboard, at the largest letter size, in both languages; the rule that screens hold no style still passes
- **After:** F1 · **Needs:** nothing · **Size:** M

#### F6. What the first screens found missing in the frame
- **Outcome:** a page can be there without an entry in the menu, and the record of a task has its kind and the names of its people.
- **Covers:** none by itself
- **Owns:** `src/ui/navigation.jsx`, `test/unit/inner-pages.test.mjs`
- **Contracts:** 1.1 and 1.3 as settled on 2026-12-25, in the files of F2, which nobody else has open: `task.mjs` accepts `kind` and `names`; `part.mjs` has the place `page` with `from`; the part `task` takes it; `step-of.mjs` knows a withdrawal with `written: false`. In `src/parts/index.mjs` a list of these pages, which the tests that go through every page use too (`native`, `name`, `window`, `app`). The platform in memory, `test/tasks/platform.mjs`, gives `onPage` the tasks and waits for it (2.1). `desktop/docs/tasks/frame.md` and `docs/add-a-part.md` say it
- **Proof:** with both switches on `task`, `taskImport`, `taskStates` and `engineCheck` have no entry; every `from` names a part on the lists, and its entry is the marked one when it has a page; a name for an id that the record does not have is refused; a withdrawal that is not written leaves no action but that of T8, in every step
- **After:** F2, F5 · **Needs:** nothing · **Size:** M

#### F4. Files of the project, read from the main branch and written with a difference
- **Outcome:** one reader and one writer for `.emberdoor/tasks.json` and `.emberdoor/tracker.json`.
- **Covers:** part of 184, 217 and 249
- **Owns:** `src/core/tasks/rules.mjs`, `src/computer/tasks/main-branch-file.mjs`, `src/computer/tasks/project-file-writer.mjs`, `test/unit/task-files.test.mjs`
- **Contracts:** reads `task-rules.v1`; copies the way of `src/computer/delivery-writer.mjs`; `approvalIn(text, now)` finds an answer that is dated more than 5 minutes ahead (1.2)
- **Proof:** a rule that is only in the working folder does not count; a file changed during the dialog is not written; a link is refused; missing, damaged and empty are three different answers, and all of them mean "nobody may approve"
- **After:** F1, F3 · **Needs:** nothing · **Size:** M

### Without Claude: tasks, documents, approvals

#### T1. The list, and tasks on this computer
- **Outcome:** I make a task that is only here, and see all tasks with mine first.
- **Covers:** 180, part of 187, part of 199, 270 · screens E-01, E-05
- **Owns:** `src/parts/tasks/`, `src/services/tasks/store.mjs`, `src/core/tasks/order.mjs`, `test/unit/tasks-list.test.mjs`, `test/e2e/tasks-list.test.mjs`
- **Contracts:** the record of 1.1, with `kind` in the form of E-05; its store is the one that every slice uses (2.1). Leads to E-02 and E-03, which are no entries of the menu (1.3)
- **Proof:** a local task carries its mark and the sentence that the group does not see it; the order holds with 5,000 tasks; a damaged record hides only itself and is named; without `me` no task of a platform is "mine", and the list says for how many it is not known
- **After:** F2, F5, F6 · **Needs:** nothing · **Size:** M

#### T2. Import from GitHub
- **Outcome:** I choose a Project or the issues of a repository, see what will come, and import without writing anything there.
- **Covers:** 181, 182, 183, 185 · screens E-02, E-04
- **Owns:** `src/parts/taskImport/`, `src/core/tasks/github-paths.mjs`, `src/core/tasks/github-task.mjs`, `src/computer/tasks/github-read.mjs`, `test/unit/github-import.test.mjs`, `test/e2e/github-import.test.mjs`
- **Contracts:** `TaskPlatform` of interface 2.1, for GitHub, with `count`, `rest`, `from`, `known`, `since`, the `entries` of a page and the kind of a place; fills `kind` and `names`; keeps what it reads in the store of T1, page by page. Reached from E-01 only
- **Proof:** every call is a `GET` from a closed list; a read cut in the middle says how far it got and goes on from there; all the counts add up to what was received; a stop after the second page leaves the first two in the list; an issue deleted between two pages: the reading is never finished, and going on brings the one that moved; what the person changed in a task stays; a damaged record does not stop the import; the usual filter is open items touched in the last 90 days
- **After:** F2, F5, F6, T1 · **Needs:** nothing · **Size:** L

#### T3. Match the steps to the platform's states
- **Outcome:** I say once which state of the platform each step is.
- **Covers:** 184 · screen E-03
- **Owns:** `src/parts/taskStates/`, `src/core/tasks/state-map.mjs`, `test/unit/state-map.test.mjs`
- **Contracts:** `.emberdoor/tracker.json`, the only place. The map in the delivery file is read as a fallback until K1 has joined them
- **Proof:** a state that matches nothing is listed and never guessed; no state is created on the platform; the file is written with F4 only
- **After:** T2, F4 · **Needs:** nothing · **Size:** M

#### T4. One task on one page
- **Outcome:** I understand a task in ten seconds and find everything about it in one place.
- **Covers:** 191, 193, 194 · screen E-08
- **Owns:** `src/parts/taskFacts/`, `src/core/tasks/suspect-text.mjs`, `test/unit/task-facts.test.mjs`, `test/unit/suspect-text.test.mjs`
- **Contracts:** 1.1, read only: people by `names`, and by id where there is none; `kind` among the facts
- **Proof:** what is not known says so; the published cases for hidden orders are marked, and a list of honest sentences is not; hidden characters are visible. The ten seconds are measured with people in X1, not claimed before
- **After:** F2, F5, F6 · **Needs:** nothing · **Size:** M

#### T5. The reader, as pure logic
- **Outcome:** a Markdown or HTML text becomes a safe tree with a table of contents.
- **Covers:** part of 208
- **Owns:** `src/core/tasks/document/`, `test/unit/document-reader.test.mjs`
- **Contracts:** adds the tree of a document: headings, paragraphs, lists, tables, code, links, and nothing else
- **Proof:** scripts, styles, frames, forms and remote images never come out; what was left out is counted; 1 MiB is read in a time that grows with its length and not faster
- **After:** nothing · **Needs:** nothing · **Size:** M

#### T6. Documents of the project, read in the app
- **Outcome:** I open the project's documents, and see which are old or have to be brought up to date.
- **Covers:** 208, 219, part of 203 · screen E-18
- **Owns:** `src/parts/documents/`, `src/ui/document.jsx`, `src/ui/theme/document.mjs`, `src/computer/tasks/document-files.mjs`, `test/unit/documents-part.test.mjs`, `test/e2e/documents.test.mjs`
- **Contracts:** the tree of T5
- **Proof:** no request leaves the app while a hostile document is open; only files that git knows, inside the project, up to a size; a link shows its address first
- **After:** F2, F5, T5 · **Needs:** nothing · **Size:** M

#### T7. The analysis as a document, written by hand
- **Outcome:** I write or correct the analysis of a task, and each save is a version on its own branch.
- **Covers:** 207, 209, 210, 212, 213, part of 203 and 272 · screens E-13, E-14
- **Owns:** `src/parts/analysis/`, `src/core/tasks/analysis.mjs`, `src/services/tasks/drafts.mjs`, `src/computer/tasks/analysis-branch.mjs`, `test/unit/analysis.test.mjs`, `test/e2e/analysis.test.mjs`, `/plugins/emberdoor-core/test/fixtures/task-touches.json`
- **Contracts:** adds the sections of the document, the table of what the task touches (interface 1.4) and the numbers of the conditions (`C1`, `C2`…), which never change; writes through `commit` of interface 2
- **Proof:** every row of the table begins as not known, and each way of being not known in 1.4 is read as that; a missing part and a condition without two proofs are named; the working folder and its branch are untouched; the branch of a local task is never pushed; a draft survives a crash; two languages of the same document are an error
- **After:** T6, W1 · **Needs:** nothing · **Size:** L

#### T8. Approve a version, and see it lapse
- **Outcome:** I approve exactly the version I read, if I may.
- **Covers:** 216, 217, 218, part of 272 · screens E-16, E-17
- **Owns:** `src/parts/analysisApproval/`, `src/core/tasks/may-approve.mjs`, `src/services/tasks/approvals.mjs`, `src/computer/tasks/approval-files.mjs`, `test/unit/may-approve.test.mjs`, `test/unit/analysis-approval.test.mjs`, `test/e2e/analysis-approval.test.mjs`
- **Contracts:** writes `approval.v1`; the order of the answers, the date ahead and a withdrawal that is not written yet as in 1.2 and 1.3
- **Proof:** every combination of one or more people, own work or not, on the list or not, list missing; a list with one name and a second person who worked is a group of two; in a group, or when that is not known, a local task answers `send-first` and nothing is written; one changed letter of the analysis or of the task lapses it; a blocking question stops it; before the yes the page names each `no` of the analysis that lets the tests or the security check go; no command approves without the dialog; a clock that is an hour ahead: its yes does not count, its withdrawal does; 10 comes after 9; without a network a withdrawal holds every step of the app for that task, also after a restart, and the page says that the others do not see it
- **After:** T7, F4, F6 · **Needs:** nothing · **Size:** L

#### A1. An analysis from nothing, in fields
- **Outcome:** I write a whole analysis by hand, without AI and without Markdown, and I am told what is missing.
- **Covers:** 276 to 281 · screens E-40 to E-45
- **Owns:** `src/parts/analysisWrite/`, `src/parts/analysis/` (`forms.mjs`, `joining.mjs`, `writing.mjs`, `by-hand.jsx`, `writing-words.mjs`), `src/core/tasks/analysis-phrases.mjs`, `test/unit/analysis-forms.test.mjs`, `test/unit/analysis-joining.test.mjs`, `test/unit/analysis-writing.test.mjs`, `test/unit/analysis-write-page.test.mjs`, `test/e2e/analysis-write.test.mjs`
- **Contracts:** the document, the draft and the branch are those of T7. Adds `held` to the draft, and the commands `analysis.form` and `analysis.fill`
- **Proof:** a field that is written changes nothing else of the document; words that it cannot take are kept, also after a restart, and no version is made; the conditions of the platform come in only when asked for, as they were shown; two people who add a condition at once keep both, and a number of a version is not given again; an incomplete analysis is saved and cannot be approved; a version that arrived meanwhile is not written over
- **After:** T7, T8 · **Needs:** nothing · **Size:** L

#### W1. The one path for writing on a platform
- **Outcome:** a change is seen before, sent once, read back, and written in the history.
- **Covers:** 197
- **Owns:** `src/services/tasks/writes.mjs`, `src/services/tasks/history.mjs`, `src/core/tasks/write-rules.mjs`, `src/core/tasks/github-write-paths.mjs`, `src/computer/tasks/github-write.mjs`, `src/computer/tasks/git-objects.mjs`, `test/unit/writes.test.mjs`, `test/unit/git-objects.test.mjs`
- **Contracts:** interface 2.2 as code, with the kinds for issues, Projects, branches and commits
- **Proof:** no answer, a late answer, a double answer, a refusal in the middle; nothing sent twice; a hook and a filter put in a test repository never run; the account in the dialog is the one that wrote; an `unknown` write holds its task and its item, and a write for another task goes out meanwhile; two tasks that share a branch or an environment, and a second `create` in one place that is not of another local task, are held
- **After:** F2 · **Needs:** nothing · **Size:** L

#### W2. Take a task
- **Outcome:** I choose a task, and its state and person change on GitHub too.
- **Covers:** 195, 196, part of 272 · screen E-09
- **Owns:** `src/parts/taskTake/`, `src/core/tasks/take.mjs`, `test/unit/task-take.test.mjs`, `test/e2e/task-take.test.mjs`
- **Contracts:** kinds `state` and `assignee`; `limits.openTasksEach`; gives the fact `me`, for every platform (1.3)
- **Proof:** taken by another between the preview and the yes: nothing is sent; one call of two fails: only that one is repeated; the limit warns and does not forbid; taking a local task counts in the limit, sends nothing and says so
- **After:** W1, T3 · **Needs:** nothing · **Size:** M

#### W3. Create on GitHub, split by hand, bring a local task there
- **Outcome:** a task born here gets its place on the platform.
- **Covers:** 187, parts of 189 and 190, 271 · screens E-05, E-07
- **Owns:** `src/parts/taskCreate/`, `src/core/tasks/create.mjs`, `src/core/tasks/split.mjs`, `test/unit/task-create.test.mjs`, `test/e2e/task-create.test.mjs`
- **Contracts:** kind `create`, then the Project, then the state. The kind of a task goes with it where the platform has kinds: W3 finds out how and adds it to `with`
- **Proof:** a local task that is sent takes the platform's key, its analysis moves to that folder and only then is pushed, and an approval under the old key does not count; each of the three calls failing alone; after "not known" the button searches and does not create; the original of a split stays open
- **After:** W1, T1, T2 · **Needs:** nothing · **Size:** M

#### W4. Read again, conflicts, no network
- **Outcome:** a second import makes no copies, and where both sides changed I choose.
- **Covers:** 186, 198, 199 · screen E-10
- **Owns:** `src/parts/taskSync/`, `src/core/tasks/merge-fields.mjs`, `test/unit/merge-fields.test.mjs`, `test/e2e/task-sync.test.mjs`
- **Contracts:** `base` and `mine` of 1.1
- **Proof:** every pair of changed and unchanged for each kind of field; the text not chosen stays in the history; when the network comes back nothing is sent by itself
- **After:** W1, T2 · **Needs:** nothing · **Size:** M

#### D7. What happens by itself
- **Outcome:** the group decides which steps are automatic; I can only be stricter.
- **Covers:** 249 · screen E-30
- **Owns:** `src/parts/taskRules/`, `src/core/tasks/automatic.mjs`, `src/services/tasks/automatic.mjs`, `test/unit/automatic.test.mjs`
- **Contracts:** writes `task-rules.v1` with F4
- **Proof:** no file can switch on an approval, a trial's answer or production; first time asked; one failure goes back to asking
- **After:** F4, W2 · **Needs:** nothing · **Size:** M

### With Jira

#### J1. A program that holds the key, so the app does not
- **Outcome:** a small program reads and writes Jira, given only the *name* of a key.
- **Covers:** none by itself
- **Owns:** `/plugins/emberdoor-pmo/scripts/jira-task.mjs`, `/plugins/emberdoor-pmo/scripts/lib/jira-key.mjs`, `/plugins/emberdoor-pmo/scripts/lib/jira-calls.mjs`, `/plugins/emberdoor-pmo/test/jira-task.test.mjs`
- **Contracts:** adds its input and output, described in its file: one JSON object in, one out, with the reasons of interface 2.1. `jira-read.mjs` is not changed
- **Proof:** against a stand-in server: the key is in no argument, output, error or file; another host, http or a redirect is refused; the transitions offered come from Jira and none is made up
- **After:** nothing · **Needs:** Jira only for X1; on Windows the way to read the system's store is an open point, and until then `env:` is the only kind there · **Size:** L

#### J2. Jira in the app
- **Outcome:** the pages of T2, T3, W2 and W3 work with Jira.
- **Covers:** parts of 181, 183, 187, 195, 197 and 271
- **Owns:** `src/parts/jira/`, `src/core/tasks/jira-task.mjs`, `src/computer/tasks/jira-program.mjs`, `src/parts/connect/`, `test/unit/jira.test.mjs`, `test/e2e/jira.test.mjs`
- **Contracts:** `TaskPlatform` and the writing kinds, for Jira, with what 2.3 says it must offer when it reads a list; corrects the page of the connections (B-08), which says that the app cannot read Jira
- **Proof:** the same tests as GitHub, run on this adapter; the program missing, the name of the key missing, and a key that is refused are three sentences
- **After:** J1, W1, W2, W3 · **Needs:** Jira for X1 · **Size:** L

### From the result to production

#### K1. The framework knows the new order
- **Outcome:** the delivery engine has the two analysis states, a development branch, and reads an answer given in the app.
- **Covers:** part of 220, 234, 242 and 244
- **Owns:** `/plugins/emberdoor-delivery/`, `/plugins/emberdoor-core/schemas/tenant.v3.schema.json`
- **Contracts:** adds `tenant.v3` (development branch, branches a person may merge into, one environment only); or changes `tenant.v2` if it is still unpublished then. Reads `approval.v1`. Joins the two maps of states: `tracker.json` counts, and a different one in the delivery file is an error
- **Proof:** the branch of an analysis does not start development; a project without a development branch behaves as before, on the recorded cases; a stated answer never opens production
- **After:** F3 · **Needs:** the delivery branch merged · **Size:** L

#### R1. The result, condition by condition
- **Outcome:** I see what was asked, its two proofs, and what changed outside the analysis.
- **Covers:** 228, 229, 230, 231, 233 · screens E-21, E-22
- **Owns:** `src/parts/result/`, `src/core/tasks/result.mjs`, `src/computer/tasks/delivery-program.mjs`, `test/unit/result.test.mjs`
- **Contracts:** reads the output of the delivery program, the conditions of T7 and the proofs of K6 (1.5)
- **Proof:** code written by somebody who stood in says so, with who chose; zero tests is not a pass; code, functional and checks never add up into one number; a file outside the analysis is named; no proof for a condition is "not proven"
- **After:** T7, K1, K6 · **Needs:** the delivery branch · **Size:** L

#### D1. Merge
- **Outcome:** I merge the exact commit I saw into a branch that is allowed.
- **Covers:** 234, 235, 236, 237 · screen E-23
- **Owns:** `src/parts/taskMerge/`, `src/core/tasks/merge.mjs`, `src/computer/tasks/github-merge.mjs`, `test/unit/task-merge.test.mjs`, `test/e2e/task-merge.test.mjs`
- **Contracts:** kinds `pull-request`, `review-request`, `merge`, `delete-branch`; offers the notes of the phase `prepare-release`, when there are any, as text of the pull request
- **Proof:** a commit that arrives during the dialog stops it; a conflict is named with its files before the button; the branch stays unless chosen
- **After:** R1, W1 · **Needs:** the delivery branch · **Size:** L

#### D2. Publish for the trial
- **Outcome:** I publish the development branch in the trial environment and know what is online, also when it fails.
- **Covers:** 238, 239, part of 244 · screen E-24
- **Owns:** `src/parts/taskPublish/`, `src/core/tasks/publish.mjs`, `src/computer/tasks/github-deploy.mjs`, `test/unit/task-publish.test.mjs`, `test/e2e/task-publish.test.mjs`
- **Contracts:** kind `start-deployment`
- **Proof:** production cannot be chosen; after a failure the page says what still runs, from what was observed; a second start is refused while one is going
- **After:** D1 · **Needs:** the delivery branch · **Size:** M

#### D3. Try
- **Outcome:** I go through the points of the analysis, and my yes or no is for that version.
- **Covers:** 240, 241, 242, 243 · screens E-25, E-26
- **Owns:** `src/parts/trial/`, `src/core/tasks/trial.mjs`, `src/services/tasks/trial.mjs`, `src/computer/tasks/record-branch.mjs`, `test/unit/trial.test.mjs`, `test/e2e/trial.test.mjs`
- **Contracts:** writes `approval.v1` with `kind: "trial"` on the branch of the record; notes and pictures stay in the app
- **Proof:** an empty point is never a yes; a new version ends the trial; nothing written beside the code; other tasks in the same version are named before a no; pictures are gone after 30 days
- **After:** D2, T8 · **Needs:** the delivery branch · **Size:** L

#### D4. Production
- **Outcome:** a person decides, the same artefact goes out, and the main branch moves to the commit that was tried.
- **Covers:** 245, 244 · screen E-27
- **Owns:** `src/parts/production/`, `src/core/tasks/production.mjs`, `src/services/tasks/production.mjs`, `src/computer/tasks/github-production.mjs`, `test/unit/production.test.mjs`, `test/e2e/production.test.mjs`
- **Contracts:** kinds `answer-deployment` and `move-main`; shows the way back written in the phase `prepare-release`, or that there is none
- **Proof:** other digests: no button; a hotfix on the main branch: refused with its reason; approved but not moved: said, and only the move is offered; no rule on the platform: "only written"; one environment: publishing asks for this yes
- **After:** D3 · **Needs:** the delivery branch · **Size:** L

#### D5. Done, and the whole history
- **Outcome:** the task closes on its platform, and I can export what happened.
- **Covers:** 246, 247 · screen E-28
- **Owns:** `src/parts/taskHistory/`, `src/core/tasks/history-page.mjs`, `src/computer/tasks/export.mjs`, `test/unit/task-history.test.mjs`
- **Contracts:** kind `close`; reads the history of W1 and the record
- **Proof:** not done while the new version is not observed; a document out of date needs a written reason; the export shows its content first
- **After:** D4 · **Needs:** the delivery branch · **Size:** M

#### D6. Go back, pause, cancel, reopen
- **Outcome:** each way back says what it undoes and what it does not.
- **Covers:** 248 · screen E-29
- **Owns:** `src/parts/taskBack/`, `src/core/tasks/back.mjs`, `test/unit/task-back.test.mjs`
- **Contracts:** kinds `state` and `comment`
- **Proof:** a table of each step and each way; after the merge nothing pretends to undo it; a finished task is reopened as a new, linked one
- **After:** W2, K1 · **Needs:** the delivery branch · **Size:** M

### With Claude: built, switched off, not published

#### C1. The engine's interface and its stand-in
- **Outcome:** interface 3 as code, and a stand-in that replays whole runs, so that no slice below needs a model.
- **Covers:** none by itself
- **Owns:** `src/core/engine/port.mjs`, `src/core/engine/events.mjs`, `src/core/engine/room.mjs`, `src/core/engine/starts.mjs`, `src/core/engine/run.mjs`, `src/core/no-engine.mjs`, `test/engine/`, `test/unit/engine-events.test.mjs`
- **Contracts:** interface 3. Takes the ideas of the branch `work/desktop-agents`, and its code only where it fits; names there are from before the rename
- **Proof:** no event has a text, a path outside or an input; 60 seconds of silence is "not known"; 40 workers and 5,000 events; one case for each row of the end of a phase, among them work that goes on after a first result and a branch changed after it; a late end of an earlier run changes nothing; an answer that fails after a long silence reads "not known";
  each call that never returns is answered within its limit, and no timer stays; an agent outside the team has no name; a question that was cut takes only a no; `no-engine.mjs` has every part of the port and imports nothing.
  **One program in a folder (3.9):** two tasks with one folder, and one task with two folders: the second is refused; a start that comes after its stop is stopped again and holds the folder until then; each row of the table, one day later too: nothing is freed by time; a held `run-ended` frees; each answer of `release`, and the wrong run frees nothing; a bad row of `left` keeps the others and can be released; a run id that repeats replaces no hold; `holds-changed` for each change that no event says.
  **Results (3.5):** what was there before the start is `missing`; a refused `phase-ended` or a lost worker never gives `completed`. **A yes (3.7):** refused for a question never read, for lines that are empty, of spaces or of blank braille, for another tool than in the event, and for another `shown`; after each of them a no is still taken
- **After:** nothing · **Needs:** nothing · **Size:** M

#### C0. Is the engine ready
- **Outcome:** six checks, the one thing to do, and what works without it.
- **Covers:** 267, 268 · screen E-37
- **Owns:** `src/parts/engineCheck/`, `src/core/engine/readiness.mjs`, `src/computer/engine/check.mjs`, `test/unit/engine-check.test.mjs`
- **Contracts:** `check` of interface 3. `too-old` is what is below the last floor of the protections (3.1), or below the first version with the run of a worker (`run_id`, ADR-0014); until X2 has found it, the version reads "not known" and never "fine", and a start is allowed (3.1). The page is given the one check of the app and makes none; it is reached from the pages in 1.3, not from the menu
- **Proof:** no model is started; of `claude auth status` only the exit code is used; each piece missing alone; tasks, documents and approvals are said to work without it
- **After:** F2, F5, F6, C1 · **Needs:** Claude Code installed, no model · **Size:** M

#### C3. The adapter for Claude Code
- **Outcome:** the real program behind interface 3, first without questions, then with the question tool.
- **Covers:** 223, 252, part of 226, 227 and 275
- **Owns:** `src/computer/engine/claude/`, `src/main/engine.mjs`, `src/services/engine/runs.mjs`, `test/unit/claude-adapter.test.mjs`, `test/unit/engine-release.test.mjs`, `docs/engine.md`
- **Contracts:** interface 3 as `EngineProgram`, `EngineLooks` and `EngineSide`; the options and pages named in ADR-0014. Of 3.9 it builds the adapter's side: an id that is spent, `left` and `forget`; and in `main/engine.mjs` the dialog before a release and its line in the history, or in the list of releases when the hold has no task. Of 3.5 it builds `resultsNow` and `delivered`, which read the program of K5, and gives the order to the run in its variable (3.12). In `main/engine.mjs` it makes the one `createEngineCheck` and gives it to the page of C0 and to `EngineProgram.check`. `runs.mjs` tells `seat-taken` and `seat-freed` (3.2), and `no-engine.mjs` gets `seats`
- **Proof:** `seat-taken` once for an agent that a person brought into the team, and never for a team that nobody changed; `seat-freed` once for a task that is done or cancelled and for an agent taken off, after the run that holds the task; never for a phase that ended, a task that stopped, a step that was not read or a write that is unknown. `too-old` and a missing piece refuse the start, `not-known` does not; the page and a start that ask together start one `claude auth status`. Against a stand-in program: wrong mode, plugin not loaded, stop in time, an answer with a used mark; the real program only in X2.
  **Ends:** a process that is killed, that crashes, that closes its output and stays, or that never says a first word: each time `run-ended` is said once, after the process is gone, and the task can be started again; a stop settles within 9 seconds also when the program ignores both signals. **Runs:** two runs of one worker with a late end; commands and `ambient` tasks are not workers. **Names:** tools and ids come only from the program's own fields for them, never from a description; a tool's name that is too long is left out.
  **Links:** a handoff is `valid: true` only when its real path, with every link followed, is in the folder of the handoffs of that task; a link that leads out of the project, for the file or for a folder above it, is refused.
  **Questions:** a permission for a tool without an input has one line; a command of several lines arrives with all of them, in order. the text in the dialog and the `shown` of the yes come from one reading of the question. **A program that does not leave:** a stop asked before, during and just after the launch: no process gets work; a no, a closed dialog and a history that cannot be written release nothing; after a crash of the app a process that is still there holds its folder, and none is ended by its number; once released it is not named again.
  **Results:** the same handoff before and after is `missing`; a second check with the same outcome is new; a new handoff that names another run, or none, is `missing`, for each phase (3.5). The id of the run is given to the program with the order (3.12); a project that sets that variable does not start. **A spent id:** never works again, proven as 3.9 says, because the port cannot see it
- **After:** C0, C1, K5, T8 · **Needs:** Claude, for X2 only · **Size:** L

#### K2. The framework analyses one task, and develops from an approved analysis
- **Outcome:** two playbooks that can be started for one phase, with a chosen team, and end with a file that can be checked.
- **Covers:** part of 200, 201, 220 and 222
- **Owns:** `/plugins/emberdoor-core/playbooks/task-analysis.yaml`, `/plugins/emberdoor-core/playbooks/task-development.yaml`, `/plugins/emberdoor-core/skills/analyse-task/`, `/plugins/emberdoor-core/skills/develop-task/`, `/plugins/emberdoor-core/lib/task-analysis.mjs`, `/plugins/emberdoor-core/data/task-analysis-team.json`, `/plugins/emberdoor-core/schemas/task-team.v1.schema.json`, `/plugins/emberdoor-core/test/task-playbooks.test.mjs`
- **Contracts:** reads `approval.v1`; writes the sections of T7 with the table of 1.4; adds `task-team.v1` and the team of an analysis for each depth; one step for each phase of interface 3. Each phase ends, after all its agents, with one new handoff that has in `artifacts` what the phase delivers (3.5); the tool puts the task and the run there (3.12)
- **Proof:** no step asks an agent to type the task or the run; no approval, or one that lapsed: the development playbook stops at its first step, and the same when the team worked out again from the facts is not ready; a gap without a person's choice does not start; the table is read as in the cases of T7; the document it writes passes the check of T7
- **After:** F3, K3, K5, T7 · **Needs:** Claude to measure it, not to write it · **Size:** L

#### K3. Who is needed for a task, and which department they are from
- **Outcome:** a rule that proposes the team with a reason for each, also for who was not called.
- **Covers:** part of 254, 259, 260, 262 and 274
- **Owns:** `/plugins/emberdoor-core/lib/task-team.mjs`, `/plugins/emberdoor-core/data/task-team.json`, `/plugins/emberdoor-core/scripts/task-team.mjs`, `/plugins/emberdoor-core/test/task-team.test.mjs`
- **Contracts:** takes the facts and gives the answers of interface 1.4; its stages are phases of interface 3; reads `/plugins/emberdoor-core/data/departments.json`
- **Proof:** every agent has one department; who writes the code cannot be removed, nor security where customers' data is touched; a missing agent is named and never replaced by a generic one; code without a shipped writer starts only with a shipped agent that a person chose, on record as not the specialist; each sentence has the id of its rule beside it
- **After:** nothing · **Needs:** nothing · **Size:** M

#### K4. A handoff says which task it belongs to
- **Outcome:** documents between agents carry the task, are kept with it, and a rejected one is on record.
- **Covers:** part of 251, 257, 258 and 269
- **Owns:** `/plugins/emberdoor-core/lib/task-trace.mjs`, `/plugins/emberdoor-core/test/task-trace.test.mjs`
- **Contracts:** writes `handoff.v3`, and adds its optional field `run`; v1 and v2 stay readable (3.12)
- **Proof:** two worktrees of one task end up in one place; each round is kept; which gate stopped what is counted by task; a handoff that names another task is not valid; a project with both state folders is read in both and written in one
- **After:** F3 · **Needs:** nothing · **Size:** M

#### K5. The handoffs and the gates write to the task
- **Outcome:** what K4 can keep is really kept, for a run that the app ordered and for no other.
- **Covers:** part of 251, 257, 258 and 269
- **Owns:** `/plugins/emberdoor-core/lib/task-order.mjs`, `/plugins/emberdoor-core/scripts/task-trace.mjs`, `/plugins/emberdoor-core/test/task-wiring.test.mjs`
- **Contracts:** interface 3.12. Changes shared files: `mcp/server.mjs`, `.mcp.json`, the four gates with `hooks/integrity.json`, and the skill `handoff`
- **Proof:** without an order, every answer and every file of the server and the gates is the same as before, byte for byte but for the times; each row of the three tables of 3.12; a record that fails leaves the `deny` as it was; a refused handoff is counted once; an order for one repository writes nothing in another that the agent has entered; the time of a gate stays in its limit
- **After:** K4 · **Needs:** nothing · **Size:** M

#### K6. Where the proofs of each condition are
- **Outcome:** the development of a task leaves a file that says, for each condition of the analysis, which test or which step by hand proves it, or why nothing does.
- **Covers:** part of 228 and 229
- **Owns:** `/plugins/emberdoor-core/schemas/task-proofs.v1.schema.json`, `/plugins/emberdoor-core/skills/develop-task/scripts/proofs.mjs`, `/plugins/emberdoor-core/skills/develop-task/scripts/stored.mjs`, `/plugins/emberdoor-core/test/task-proofs.test.mjs`
- **Contracts:** interface 1.5: adds `task-proofs.v1`, and the program that compares the file with a commit. Changes `skills/develop-task/`, which is of K2
- **Proof:** the file has no field for a result; a condition without a proof for the code and one for the product is named; a file or a test that is not in the commit is named; proofs of another version of the analysis do not count; a file that nobody could read is not a yes
- **After:** K2, T7 · **Needs:** nothing · **Size:** S

#### C2. Ask for the analysis and follow it
- **Outcome:** I start the analysis with a depth, see what it will read, answer its questions, and can stop it.
- **Covers:** 200, 201, 202, 203, 204, 205, 206, 275 · screens E-11, E-12, E-39
- **Owns:** `src/parts/analysisRun/`, `src/parts/runHeld/`, `src/core/engine/analysis-run.mjs`, `src/computer/engine/worktree.mjs`, `test/unit/analysis-run.test.mjs`, `test/unit/worktree.test.mjs`
- **Contracts:** interface 3, phase `analysis`; asks the program of K3 for the team of the chosen depth (1.4); makes the worktree of a task and gives its real path, which C5 and C8 use too. `runHeld` is the panel of a folder that `may-still-run`, in every step, with `holds`, `stop`, `release` and `holds-changed` (3.9), also for a hold without a folder, a task, a phase or a time; its screen is E-39, approved on 2026-12-25, reached from the development (E-20)
- **Proof:** a held folder says which run may still be there and since when, offers the stop again and the release, and starts nothing before it is free; one folder reached by a link or with other capitals gives one path; a question that is not whole offers only a no; an existing branch or folder is never overwritten, and the person's working folder is untouched; the security check is in every depth; a repository that cannot be read: no start; a marked sentence left out is written in the document; questions that block are told from those that do not; stopped: what exists is kept as a draft
- **After:** C1, C3, K2, T7 · **Needs:** Claude · **Size:** L

#### C4. Remarks, and the new version
- **Outcome:** I say point by point what is wrong, and see what was done about each.
- **Covers:** 211, 214, 215 · screens E-14, E-15
- **Owns:** `src/parts/analysisRemarks/`, `src/core/engine/remarks.mjs`, `test/unit/remarks.test.mjs`
- **Contracts:** adds the file of remarks beside the analysis; phase `analysis-changes`
- **Proof:** each remark has an answer or is shown as unanswered; a paragraph nobody marked stays "not marked"; what the person insisted on is in the next version, and an objection to it only among the risks
- **After:** C2 · **Needs:** Claude · **Size:** M

#### C5. Start the development
- **Outcome:** from an approved analysis I see the branch, the brief and the team, and start.
- **Covers:** 220, 221, 222, part of 261 · screen E-19
- **Owns:** `src/parts/devStart/`, `src/core/engine/dev-order.mjs`, `test/unit/dev-start.test.mjs`
- **Contracts:** makes a `PhaseOrder` from plain data of the tasks: the approved analysis, its approval, and the team of each phase worked out again from both and `team.json` (1.4). The worktree is that of C2
- **Proof:** a lapsed or unreadable approval: no start, asked twice (page and port); a gap that no person covered: no start, and the brief names who stands in; a branch or a folder that is there already is said, and used only when it is that of the task
- **After:** C2, C11, T8, K2, K3 · **Needs:** Claude · **Size:** M

#### C6. Follow, answer, stop, resume
- **Outcome:** I know how far it is, how old the news is, and what is left when it stops.
- **Covers:** 224, 225, 226, 227, part of 266 · screen E-20
- **Owns:** `src/parts/devRun/`, `src/core/engine/dev-run.mjs`, `test/unit/dev-run.test.mjs`
- **Contracts:** events, `question`, `answer` and `stop` of interface 3; its command that reads a question is noted in no log
- **Proof:** each way a run can end and each `cause`, with its sentence; a stop that is "not known" says so and offers to ask again; a question is shown whole before a yes, and one that was cut offers only a no; progress only from phases and commits, never a percentage of time; an approval that lapses stops it after the phase
- **After:** C5 · **Needs:** Claude · **Size:** L

#### C7. Ask for changes, and the way back after a no
- **Outcome:** notes on precise points become work again.
- **Covers:** 232, part of 233 and 243 · screens E-22, E-26
- **Owns:** `src/parts/devChanges/`, `src/core/engine/changes.mjs`, `test/unit/changes.test.mjs`
- **Contracts:** phase `changes`
- **Proof:** a request outside the analysis goes to the analysis, after the person chose; the notes that go to the agents are those that were ticked
- **After:** C6, R1 · **Needs:** Claude; the delivery branch · **Size:** M

#### C8. Create and split with help
- **Outcome:** a sentence becomes a draft that I correct field by field.
- **Covers:** 188, 189, 190 · screens E-06, E-07
- **Owns:** `src/parts/taskDraft/`, `src/core/engine/draft.mjs`, `test/unit/task-draft.test.mjs`
- **Contracts:** phase `draft`, in a worktree of C2 that may not change; creates with W3
- **Proof:** what the person said and what was proposed are told apart in each field; at most five questions, and one that is not whole offers only a no; nothing on the platform before the person's yes; a draft that changed a file fails and is not offered; worktree and key are given up when it is not kept
- **After:** C2, C3, W3 · **Needs:** Claude · **Size:** M

#### C9. The workspace
- **Outcome:** I see who works on my task, as figures or as a list, and every movement comes from an event.
- **Covers:** 250, 251, 252, 253, 273 · screen E-31
- **Owns:** `src/parts/workspace/`, `src/ui/room.jsx`, `src/ui/figures.jsx`, `src/ui/theme/room.mjs`, `src/core/engine/places.mjs`, `test/unit/workspace.test.mjs`, `test/e2e/workspace.test.mjs`
- **Contracts:** events of interface 3, `seat-taken` and `seat-freed`; the figures of G1. A desk belongs to an agent of the task and stays from one run to the next
- **Proof:** who has ended is seated after `phase-ended`, after `run-ended` and in the next phase, and leaves only with `seat-freed`; an agent added to the team sits at rest before any run, and its `worker-started` does not make it arrive again; opened again, the app shows the same desks without a movement; no event, no movement, and "works" ends after 60 seconds without news; a button stops all movements, and it and the computer's setting for less motion both give the still version; the list says the same as the picture; 6 and 40 workers, by keyboard; security in a room of its own; each figure has the word "agent"
- **After:** C1, F2, F5, G1, K3, K4 · **Needs:** new graphics (G1); Claude for X2 · **Size:** L

#### C10. One worker, and the path of a document
- **Outcome:** I open a worker or follow a document from desk to desk.
- **Covers:** 255, 256, 257, 258 · screens E-32, E-33
- **Owns:** `src/parts/worker/`, `src/parts/handoffs/`, `src/core/engine/handoffs.mjs`, `src/computer/engine/handoff-files.mjs`, `test/unit/handoffs.test.mjs`
- **Contracts:** reads `handoff.v3`
- **Proof:** a document is drawn as passed only when its file is valid; it is looked at again when it is opened, and a link that by then leads out of the folder of the handoffs opens nothing and says so; a rejected one says why and what is next; what was read is shown only as far as it is recorded
- **After:** C9, K5 · **Needs:** Claude for X2 · **Size:** L

#### C11. The team and the departments
- **Outcome:** I see the proposed team with its reasons, change it, and know what I lose.
- **Covers:** 254, 259, 260, 261, 262, 263, 274 · screens E-34, E-35
- **Owns:** `src/parts/team/`, `src/parts/departments/`, `src/core/engine/team.mjs`, `src/computer/engine/team-program.mjs`, `test/unit/team.test.mjs`
- **Contracts:** asks the program of K3; writes `task-team.v1` with W1; has the Italian and English texts for the ids of the rules, areas, gaps and departments (1.4)
- **Proof:** the two that cannot be removed; every id of `task-team.json` has both texts, and an unknown one shows the plugin's own; nobody is suggested to stand in, and the record says who chose and that it is not the specialist; more workers use more, without an invented number; a department is switched on only with the official command, as on the page of the plugins
- **After:** K2, K3, T8, W1 · **Needs:** nothing · **Size:** L

#### C12. Talk to the team, and what the framework did
- **Outcome:** I write to the team, answer a raised hand, stop one or all where it is possible, and see which rules and gates worked.
- **Covers:** 264, 265, 266, 269 · screens E-36, E-38
- **Owns:** `src/parts/talk/`, `src/parts/trace/`, `src/core/engine/trace.mjs`, `test/unit/talk.test.mjs`, `test/unit/trace.test.mjs`
- **Contracts:** `tell`, `answer` and `stop` of interface 3; the trace of K4
- **Proof:** a message that changes what was approved says so before it is sent; one request at a time, and one that is not whole offers only a no; "stop this one" is not offered while it is not documented; the number of stops always reads "at least", because a gate that crashed, a deny given after the limit and a record that could not be written are not counted (3.12); the trace is saved only after being shown
- **After:** C6, C9, K5 · **Needs:** Claude · **Size:** L

#### G1. The figures
- **Outcome:** drawn human figures for the trades and their states, which move, in the colours of the app. The figures were approved on 2026-12-25, on condition that they move.
- **Covers:** part of 250 and 273
- **Owns:** `/brand/source/figures/`
- **Contracts:** adds a name for each figure and state, which C9 draws: working, waiting, raised hand, ended (seated, at rest), not known. Each movement has the name of the event of interface 3 that it stands for, and there is no other movement:
  `seat-taken` arrives and sits, at rest, `worker-started` starts working, and arrives and sits first when the figure is not seated yet, `worker-busy` works, `question` raises the hand, `question-closed` lowers it, `handoff` carries the document to another desk, `waiting-for-service` waits, `worker-ended` puts the work down and stays seated, at rest, `seat-freed` gets up and leaves, `quiet` stops and fades. So who has delivered keeps the desk until the task ends or a person takes them off the team (3.2; decided on 2026-12-25). Each figure has a still pose for each state
- **Proof:** a movement without an event in the list, or a state without a still pose, fails the test; every state is told apart in the still version too; readable in light and dark and without colour; no likeness of a real person; no photograph; the size of all of them has a limit
- **After:** nothing · **Needs:** new graphics · **Size:** M

### Two trials that a person starts

| Trial | When | What it settles | Who |
|---|---|---|---|
| **X1, real accounts** | after wave 3 for GitHub, after J2 for Jira, after D5 for the whole way | the points "not proven" of ADR-0013; ten seconds with real people; each write read back | a person, with test projects |
| **X2, real program** | after C3 | the open points of ADR-0014, section 6; one call allowed and one refused | a person, with their account and at their cost |

Neither is run by an agent by itself. Until X2 the engine asks nobody and refuses what would need a yes.

## 6. Requirements

The ids are those of the approved screens. This table is their only public copy, one sentence each. A slice may cover a part; the last one named completes it.
The drawing of E-40 to E-45 has no ids: 276 to 281 were numbered here on 2026-12-25, and their sentences wait for the maintainer.

| REQ-DESK | In one sentence | Slices |
|---|---|---|
| 180 | I see every task, mine first | T1 |
| 181 | I choose where to import from | T2, J2 |
| 182 | I know what arrives, what stays there, and who rules each field | T2 |
| 183 | Importing writes nothing on the platform, even with thousands of tasks | T2, J2 |
| 184 | I match the steps to the platform's states | F4, T3 |
| 185 | I read the outcome: new, already present, duplicates, not read | T2 |
| 186 | I import again without copies and without losing work | W4 |
| 187 | I create a task by hand, on the platform or only here | T1, W3, J2 |
| 188 | I create a task with help, from a sentence | C8 |
| 189 | I correct the draft field by field | W3, C8 |
| 190 | I split a task that is too large | W3, C8 |
| 191 | I understand a task in ten seconds | T4 |
| 192 | There is one main button, the next step | F2 |
| 193 | Everything about the task is on one page | T4 |
| 194 | A hidden order in the text can be seen | T4 |
| 195 | I choose a task and its state changes here and there | W2, J2 |
| 196 | I know if somebody took it, or if I have too many open | W2 |
| 197 | Every write is seen before, read back after, never repeated by itself | W1, J2 |
| 198 | If both sides changed, I decide field by field | W4 |
| 199 | Without a network I go on reading, and nothing leaves by itself afterwards | T1, W4 |
| 200 | I ask for the analysis and know first what it will read | K2, C2 |
| 201 | I choose how deep the analysis goes | K2, C2 |
| 202 | A hidden order in a task does not command | C2 |
| 203 | I know which materials could not be read | T6, T7, C2 |
| 204 | If the repository cannot be read, the analysis does not start | C2 |
| 205 | I follow the analysis and can stop it | C2 |
| 206 | I answer its questions and know which ones block | C2 |
| 207 | The analysis is a document of the repository, with versions | T7 |
| 208 | I read it laid out in the app, safely | T5, T6 |
| 209 | It says all that is needed to decide | T7 |
| 210 | Each condition has two proofs written before the code | T7 |
| 211 | I say point by point what is right, wrong or missing | C4 |
| 212 | I correct the text by hand too | T7 |
| 213 | I lose nothing if I close the window | T7 |
| 214 | In the new version I see what changed and the answer to each remark | C4 |
| 215 | If a remark is not accepted I can insist, and I decide | C4 |
| 216 | I approve one precise version | T8 |
| 217 | I know who may approve, and a blocking question prevents it | F4, T8 |
| 218 | If the analysis or the task changes, the approval lapses and I know why | T8 |
| 219 | I see the project's documents and read them | T6 |
| 220 | Development starts only from an approved analysis | K1, K2, C5 |
| 221 | I see the branch before it is made | C5 |
| 222 | I read the brief before it starts | K2, C5 |
| 223 | My own Claude Code works, with Emberdoor's plugins, inside the app | C3 |
| 224 | I see how far it is, who works, and how old the news is | C6 |
| 225 | A question waits for me and I answer in the page | C6 |
| 226 | I stop and resume when I want | C3, C6 |
| 227 | If it breaks off, I know why and what is left | C3, C6 |
| 228 | The result is read condition by condition | K6, R1 |
| 229 | Tests of the code, functional tests and checks stay apart | K6, R1 |
| 230 | A file changed outside the analysis is noticed at once | R1 |
| 231 | Documents, procedures and memory are brought up to date with the task | R1 |
| 232 | I ask for changes on precise points | C7 |
| 233 | A request outside the analysis goes back to the analysis | R1, C7 |
| 234 | I merge with one button into a branch that is allowed | K1, D1 |
| 235 | I know what the platform asks before merging | D1 |
| 236 | A conflict is seen first, and solved without losing anything | D1 |
| 237 | After the merge I know what became of the branch | D1 |
| 238 | I publish in an environment knowing what changes | D2 |
| 239 | If publishing fails, I know what is still online | D2 |
| 240 | I try the version with a list taken from the analysis | D3 |
| 241 | I add notes and pictures and know where they go | D3 |
| 242 | My yes is for that version and has my name | K1, D3 |
| 243 | A no brings it back to development, with the notes | D3, C7 |
| 244 | The way follows the project's real environments | K1, D2, D4 |
| 245 | I ask for production, and a person decides | D4 |
| 246 | Done closes the task on Jira or GitHub too | D5 |
| 247 | The whole history is on one page that I can export | D5 |
| 248 | I go back, reopen, pause or cancel knowing what happens | D6 |
| 249 | I decide what happens by itself, and three things are always mine | F4, D7 |
| 250 | I enter the workspace and see who works on my task | G1, C9 |
| 251 | Every movement comes from a fact | K4, K5, C9 |
| 252 | What is not known says so, and what is old says how old | C3, C9 |
| 253 | I read the same facts in a list, by keyboard, from six to forty | C9 |
| 254 | I know why a department was not called | K3, C11 |
| 255 | I open a worker: trade, what it is doing, for which task | C10 |
| 256 | I see what it read, wrote and delivered, and with which proof | C10 |
| 257 | I follow a document from desk to desk and open it | K4, K5, C10 |
| 258 | If a handoff fails, I know why and what happens next | K4, K5, C10 |
| 259 | The framework proposes the team and says why | K3, C11 |
| 260 | I add or remove somebody first, knowing what I lose | K3, C11 |
| 261 | I know that more workers use more, without invented numbers | C5, C11 |
| 262 | I see the departments, which are on, and what they can do | K3, C11 |
| 263 | I switch on a department knowing what happens | C11 |
| 264 | I talk to the team from the page | C12 |
| 265 | I answer a raised hand, one request at a time | C12 |
| 266 | I stop a worker or the team, and know what is left | C6, C12 |
| 267 | I check the engine: program, sign-in, plugins | C0 |
| 268 | If a piece is missing, I know what still works and the one thing to do | C0 |
| 269 | I see what the framework did for this task | K4, K5, C12 |
| 270 | I keep a task only on this computer, and know that the group does not see it | T1 |
| 271 | I send to Jira or GitHub a task that was only mine | W3, J2 |
| 272 | I work on a task that is only mine without telling anybody; before another person can approve it, it is sent to the group | T7, T8, W2 |
| 273 | I recognise an agent by its figure, and always know that it is not a person | G1, C9 |
| 274 | If the specialist for a language is missing I read it, and decide myself whether to use another | K3, C11 |
| 275 | When nobody knows whether a program still works, the folder stays held until it stops or I free it, with my name and the time in the history | C3, C2 |
| 276 | I write a whole analysis by hand in three tabs, in the language of the app, without AI and without knowing its file | A1 |
| 277 | What I type in an analysis is never lost: it is there when I come back, after a restart, and when a save was refused | A1 |
| 278 | The conditions already written on Jira or GitHub are shown to me first, and come into the analysis only if I ask | A1 |
| 279 | I say what the task touches with sixteen answers, and the app writes the table | A1 |
| 280 | I can save an analysis that is not finished: nobody can approve it, and the page says what is missing and leads me there | A1 |
| 281 | If another version arrived while I was writing I am told, nothing is written over, and the conditions of both of us stay | A1 |

**Two of them cannot be met as written today.** 267 asks for the sign-in to be "not known until it starts", while the documentation has a command that answers it without starting a model: C0 follows the command and says so.
266 asks to stop one worker: no documented way exists for another program, so C12 offers the team only until X2 has found one.

## 7. What is not decided here

| Point | Who | Blocks |
|---|---|---|
| ADR-0013 and ADR-0014 go from proposed to accepted | maintainer | the merge of `work/app-tasks` into `main`, not the building |
| The answer of Anthropic | Anthropic, asked by the maintainer | publishing the engine, not building it |
| The size limit of the app's own files (940 KiB today, with little left) | the reviewer of F1, not who needs the space | a package with `tasks` on |
| How the Jira program reads the store of Windows | J1 | a stored key on Windows; a variable works |
