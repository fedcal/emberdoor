# Where the code of a task is: the fact `delivery`

A design note of 31 December 2026, before any code. **Nothing here is built.** It stops at three decisions, at the end, because two rules that
already exist cannot both be kept. For whoever builds the reader, and for D1 (merge) and D6 (going back and cancelling).

The fact answers one question of interface 1.3 in [the interfaces](../../../docs/requirements/app-tasks-interfaces.md): is the code of this task merged, in
a test environment, live, or rejected? Until it is known, D6 cancels nothing and D1 shows no merge button. That has to stay so.

## What exists already

| Piece | What it gives | What it does not give |
|---|---|---|
| The record of the delivery plugin, `delivery-step.v1`, on the branch `emberdoor/delivery` of the project's repository ([ADR-0009](../../../docs/adr/0009-record-and-check-delivery-on-the-users-platforms.md), section 11, still *proposed*) | the state of each task and release, and since when | proof. "Anyone who can write to the branch can add a well-formed step" |
| `emberdoor delivery status --json` | that record, checked and turned into states | with a key, the release of the task: only the whole list has it |
| `emberdoor delivery read <key> --json` | what GitHub shows now: the change is merged, open, none or not known; the deployments of a release | `mergeable`, who approved, and what is really running. It says "not known" for them |
| `src/computer/tasks/delivery-program.mjs` | `status` for one key, offline | the difference between "not in the record" and "damaged"; the age; the release |

**No version writes the record on a real project yet.** `ADAPTERS.facts` of the plugin is empty, and the branch that fills it, `work/delivery-facts-github`, was
reviewed as not ready. So even with a perfect reader the answer on a real project stays "no record", and the merge button stays away.

## What a trial showed

The plugin's own program was run on 31 December 2026 against its fake platform, in temporary folders. No network and no account.

| Case | What `status` answers | So the reader |
|---|---|---|
| The branch was never made | `unknown`, exit 1, `record.tip` null, no problems | may say "no record" |
| The steps of this task are damaged | **also `unknown`, exit 1**, with `problems` | must look at `problems` before it says that there is none |
| The branch was removed or rewritten after this clone had seen it | the old steps, or `unknown`, with a problem | says "damaged", and never uses the old steps |
| The local reference of the record was moved by hand, and never pushed | offline: believed, without a word. With `--fetch`: a problem | never asks offline when something depends on it |
| Asked offline after somebody else recorded steps | the old answer, as if it were the present one | shows the time, or asks again |
| The delivery file was changed in the working folder only | every step "belongs to another tenant" | does not use the file of the working folder |
| Run in an empty folder with the delivery file of the main branch and the address of the remote | the whole record, right | can work without touching the project |

## What is read, and from where

This is the way if the first decision is A. All of it only reads.

1. **The delivery file, from the main branch**, fetched now, as `main-branch-file.mjs` does for `tasks.json`. That module accepts two names today and needs a third.
2. **The whole record, once for all the tasks of the project.** The app makes an empty folder, puts that file and the address of the remote in it, runs `emberdoor delivery status --fetch --json`
   there, and removes it. Nothing is written in the project: `--fetch` in the project itself would move a reference and write a file in `.git`.
   What is lost: a new folder never saw the branch before, so it cannot tell that the branch was rewritten. To keep that, the app remembers the last commit of the record that it saw.
3. **What GitHub shows of this one task,** with `emberdoor delivery read <key> --json`, through the person's `gh`, only for a task that is an issue of the repository in the file.

The two answers are kept beside each other, each with its time. One never fills a hole of the other.

A task counts only when the tracker of the file is its own platform and place: issue 70 of another repository is another task.
For a task `in_release` the state is that of its release: the one that the last step of the task names. When that release is not in the record, `in_release` stays, and the page says that its state is not known.

## How old it may be

- **To draw a page:** one reading for all the tasks, shared for ten seconds, as for the rules of the approvals. The list of tasks never starts one reading for each row. The time is always shown.
- **Before anything is offered that cannot be taken back, and again at the press** (merge, publish, trial, production, cancel): read now. No older answer counts.
- When a reading takes too long it is "not read". It is not tried again by itself.

## Every answer

`fact` is what `stepOf` gets. "Not read" is told by the name `delivery` in `unread`, as interface 1.3 already has it. A new field beside it, `deliveryRead`, says which answer it was, why, and when, so the page can say it.

| Answer | When | `fact` | In `unread` | What the app does |
|---|---|---|---|---|
| `known` | the record was read whole, has no problem, and has the task; GitHub does not say otherwise | `{ state, since }` | no | the step follows. D1 may offer the merge at `mergeable`; D6 may cancel before the merge |
| `known`, GitHub not read | the same, and GitHub gave no answer or shows less | `{ state, since }` | no | the step follows, and the page says that GitHub did not confirm it. No merge and no cancelling |
| `no-record` | the remote answered: the branch is not there, or it is there without this task, and nothing is wrong with it | null | no | taking, analysis and approval go on. No merge, no cancelling: "no record" does not mean "not merged" |
| `not-used` | the main branch has no delivery file | null | no | as `no-record`; the page says that this project does not record its deliveries |
| `not-of-this-project` | the task is only on this computer, or is of another platform or place | null | no | as `no-record`. Nothing is asked |
| `not-read` | no plugin, one that is too old or switched off; no Node.js; no network; the remote refuses; the time ran out; an answer that is not understood | null | yes | nothing is offered that needs it (decision 2). The page says why, with "Read again" |
| `damaged` | `problems` is not empty, or the branch does not contain the commit that was last seen | null | yes | as `not-read`, and the page names the file. The steps are not shown as true |
| `contradictory` | the record and GitHub cannot both be right, below | null | yes | both are shown with their times. No step after the merge, no merge, no cancelling. Nobody wins |

A state that the app does not know stays a word of the record, and `stepOf` already answers "not known" with that word.

**Contradictory** is only what cannot be explained by time:

- GitHub: a change of this task is merged. The record: a state before `merged`, also after a second reading of both.
- The record: `merged` or later. GitHub: it gave the whole list of changes, and none of this task is merged.
- The record: `cancelled`. GitHub: its change is merged.

A new open change on a merged task is no contradiction. A list that was cut is "not read", not "none".

## Not copied from the branch that was refused

The review of `work/delivery-facts-github` found that states were given without their facts. The reader keeps these rules, and each gets a test:

- A pipeline that never started, or is between two jobs, is not green. The reader takes no `mergeable` from GitHub at all; D1 looks at the checks by itself.
- "May not see it", an empty body and a list that was cut are "not read", never "there is none".
- Two readings that belong together are compared by commit. When the branch moved in between, it is read once more, and then it is "not read".
- GitHub ties a change to a task by the words "Closes #70", which the author of the change writes. So "none is merged" is weak, and never enough to cancel.

## What D6 and D1 will have to change

| Slice | Today | Needed |
|---|---|---|
| D6, `core/tasks/back.mjs` | null is `merge-not-known`, with a text that says "the app has read no delivery record". `delivery` in `unread` takes every way back away, also the pause | a text of its own for `no-record`, `not-used`, `not-read`, `damaged` and `contradictory`. Cancelling needs `known`, confirmed and read now. The pause only if decision 2 says so |
| D6, `parts/taskBack/computer.mjs` | `tasks.facts.read(id)` | the same with "read now", when it prepares and when it sends |
| D1, `core/tasks/merge.mjs` | `whyNotYet` needs the step `ready-to-merge` and nothing missing | also `known`, confirmed. The reasons above in place of only "missing" |
| D1, `parts/taskMerge/computer.mjs` | `tasks.facts.read(id)` | the same with "read now", for the page and at the press |
| Both | | a test for each answer of the table: only `known` lets anything through |

## Decisions that are open

### 1. Which branch may the record be read from?

The order for this work says that a record counts only when it is read **from the main branch**. The contract of the plugin keeps it on **a branch of its own**, `emberdoor/delivery`, which never
enters the main one. Both cannot be kept, and the difference is about trust: the main branch is usually protected, while whoever can push can usually add a step to the other.

| Option | What it gives | What it costs |
|---|---|---|
| **A. The record from `emberdoor/delivery` on the remote, fetched now; the delivery file from the main branch** *(recommended)* | the format that exists, and nothing local counts | somebody who can push can write a false step. It opens no merge by itself: D1 still asks GitHub for the pull request and its checks, and a merge that GitHub knows of contradicts the record |
| B. Only from the main branch, to the letter | the strongest place | always "no record" with the plugin of today. The engine would have to commit each step to the main branch, against ADR-0009 and ADR-0013: those commits would change the version that was tried |
| C. As A, and only when GitHub says that the branch is protected | a false step is harder | one more question to GitHub, and no merge from the app where the plan has no such protection. It can be added later without changing A |

### 2. What still works when the record could not be read?

Today no reader exists, so nothing is ever "not read". With one, interface 1.3 takes the main button away for **taking a task, its analysis, its approval** and "bring the two together" whenever the remote does not answer, and D6 takes the pause away too.
Tried with `stepOf`: a task to take has the button `taskTake` with "no record", and no button with "not read". So a person without a network, or without the plugin, could do nothing.

| Option | What it gives | What it costs |
|---|---|---|
| A. Keep the rule as it is | nobody works on a task that may be further on | without a network, or without the plugin, no task has a main button |
| **B. Before the merge go on, and say that the record was not read; from the merge on, and for cancelling, "known and read now"** *(recommended)* | the daily work does not depend on the record | an agreed table changes (`NEEDS` in `steps.mjs`, `NEEDED` in `back.mjs`). Somebody may take a task that is already merged; the platform is read again before that write |

### 3. May a task without a record be cancelled?

With A and B above, a project that does not use the record can never cancel a task from the app.

| Option | What it gives | What it costs |
|---|---|---|
| **A. No, as today** *(recommended)* | merged code is never hidden | those projects cancel on their platform |
| B. Yes, when GitHub gave the whole list and no change of the task is merged | cancelling works everywhere | a merged change without "Closes #70" is not seen, and its task can be cancelled |

## Words that would be new

Proposals, not in the app. Each exists in English and Italian when the decisions are made.

- `no-record`: "The delivery record says nothing of this task, so the app does not know whether its code is merged."
- `not-used`: "This project does not record its deliveries."
- `not-read`: "The delivery record could not be read."
- `damaged`: "The delivery record has a problem, so nothing in it is used."
- `contradictory`: "The delivery record and GitHub say different things. Look at both before you go on."
- GitHub did not confirm: "Only the delivery record says this. GitHub did not confirm it."
