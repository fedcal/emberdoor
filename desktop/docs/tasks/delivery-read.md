# Where the code of a task is: the fact `delivery`

Built on 31 December 2026, on `work/app-delivery-read`. For whoever works on D1 (merge), on D6 (going back and cancelling), and on writing a withdrawal in the delivery record.

The fact answers one question of interface 1.3 in [the interfaces](../../../docs/requirements/app-tasks-interfaces.md): is the code of this task merged, in
a test environment, live, or rejected?

## What was decided

1. **The record is read from the branch `emberdoor/delivery` on the remote, fetched now, with the delivery file of the main branch.** This follows the contract of the plugin ([ADR-0009](../../../docs/adr/0009-record-and-check-delivery-on-the-users-platforms.md), section 11, still *proposed*).
   **Whoever can push to the repository can add a false step to that branch**, well formed and with nothing to give it away. So the record is never enough by itself: D1's own questions to GitHub (the pull request, its commit, its checks) stay mandatory.
2. **A record that was not read does not stop the work before the merge** (the maintainer, 31 December 2026). Taking a task, its analysis, its approval and a pause go on, with a notice that can be seen.
   A merge, a cancelling and every later step need a record that is `known`, confirmed, and read at that moment.
3. **No cancelling without such a record**, as before. GitHub ties a change to a task only by the words "Closes #70", so "none is merged" alone is weak.

## The pieces

| File | What it does |
|---|---|
| `src/computer/tasks/delivery-record.mjs` | reads the whole record from the remote, and asks GitHub about one task |
| `src/core/tasks/delivery-answer.mjs` | says which of seven answers it is. Pure. The table `NOT_READ` has one cell for each answer: whether it counts as "not read" |
| `src/services/tasks/ahead.mjs` | one reading for all the tasks, that no page waits for |
| `src/services/tasks/record.mjs` | gives the fact out of it, and asks GitHub when it is read now |
| `src/core/tasks/steps.mjs`, `step-of.mjs` | `NEEDS` follows decision 2; a record that GitHub did not confirm offers nothing from the merge on |

## What is read, and from where

1. **The delivery file, from the main branch**, fetched now, by the reader that already does it for `tasks.json`. The delivery file may be read there; the writer of project files still refuses it.
2. **The whole record.** The app makes an empty folder with that file and the address of the remote, runs `emberdoor delivery status --fetch --json` there, and removes it. Nothing is read from or written in the project's own `.git`: a reference moved there by hand counts for nothing.
   From the project's `.claude/settings.json` and `settings.local.json` only one thing is taken: whether the delivery plugin is on or off there, because the program asks the folder that it runs in.
3. **The word of GitHub on the change of one task**, with `emberdoor delivery read <key> --repository <owner/name> --json`, through the person's own `gh`. Only for a reading of now, never to draw a list.

The two words are kept apart. One never fills a hole of the other.

## Who waits for the network

| Asked with | What it gets | Who |
|---|---|---|
| nothing | at once the last answer, or `not-read` with the reason `reading`, and with it the notice. One question for all goes out when that answer is older than ten seconds. When another answer comes, the window is told (`task`) and reads again | the page and the list |
| `{ waits: true }` | the same shared answer, waited for | the seats of the agents, which have nobody in front of them |
| `{ fresh: true }` | a reading of now, always, with the word of GitHub | the panel and the press of a merge, a cancelling and all that follows, and the start of an agent |

- **A failure is kept for ten seconds too**, counted from when it came. Forty tasks without a network ask once, and the page does not wait for that one either.
- While it is asked again the last answer stays for at most a minute. After that the page says "not read" until the new one is there.
- The window is told only of an answer that differs from what it was given, so reading again never goes round in a circle.

## Every answer

| Answer | When | `delivery` | In `unread` | Before the merge | Merge, cancel, later |
|---|---|---|---|---|---|
| `known`, confirmed | the record has the task and no problem, and GitHub says the same | the state | no | goes on | allowed, each with its own checks |
| `known`, not confirmed | the same, and GitHub gave no answer, or shows less | the state | no | goes on | no |
| `no-record` | the remote answered: no branch, or a branch without this task, and nothing wrong with it | null | no | goes on | no |
| `not-used` | the main branch has no delivery file, or the folder is no repository | null | no | goes on | no |
| `not-of-this-project` | the task is only on this computer, or of another platform or place than the delivery file names | null | no | goes on | no |
| `not-read` | no plugin, too old, off; no network; a refusal; too long; an answer that is not understood | null | yes | goes on, with the notice | no |
| `damaged` | `problems` is not empty, or the branch lost a commit that this app had read | null | yes | goes on, with the notice | no |
| `contradictory` | the record and GitHub cannot both be right, also when both are asked again | null | yes | goes on, with the notice | no |

`status` answers `unknown` both for a task without steps and for one whose steps are damaged. Only `problems` tells them apart, so it is looked at first.

**When GitHub confirms, and when it contradicts:**

| The record says | GitHub: merged | open | none, in a list given whole | not known |
|---|---|---|---|---|
| `planned`, `in_analysis`, `analysis_ready`, `assigned`, `in_development`, `blocked`, `cancelled` | contradictory | confirmed | confirmed | not confirmed |
| `in_verification`, `dev_queued`, `in_functional_test`, `mergeable` | contradictory | confirmed | not confirmed | not confirmed |
| `merged`, `in_release`, `delivered` | confirmed | not confirmed | contradictory | not confirmed |
| `replaced`, or a word that the app does not know | not confirmed | not confirmed | not confirmed | not confirmed |

The states of the second row begin only with a change. There "none" says that GitHub does not find it, for instance because "Closes #70" was taken out, and not that nothing is merged.

**Confirmed is not enough for a cancelling.** GitHub names only the newest change of a task. After a release that was refused, the first change is merged, a second one is open, and the record is back at `in_development`: all of it is true, and the code is merged. So a cancelling asks `isKnownNotMerged(facts)`: confirmed, GitHub has no change of the task at all, open or merged, and no release of the record ever had the task (`deliveryRead.released` is false). While a pull request is open the app offers no cancelling.

**The way to cancel then, which works today:** close the pull request, and close the issue on GitHub as not planned. The engine takes the record to `cancelled` from every state before the merge. Closing the pull request alone is not enough: the plugin does not count a closed change, so the record stays where it was, and from `in_verification` on "none" confirms nothing.
To offer it in the app, `delivery read` of the plugin has to say whether **any** change of the task is merged, and whether there are closed ones: in `tasksFrom` of `lib/adapters/github-reader.mjs`, from `mine` and not only from the newest, as more facts in `facts[]`. With at least one change found and none merged a cancelling is safe.

## The way out

**Of `damaged`.** A plain commit on `emberdoor/delivery` that takes the damaged file away, or puts back what it said, is enough: at the next reading the whole project goes on. The branch must not be written again: a branch that lost a commit is itself `damaged`, until the app is started again. The page has to show the `path` of each problem, because that is the file to look at. `verify-ledger` of the plugin still names the file that was taken away, and `reconcile` adds nothing to a record from which a step was removed, so a damaged step is better put back as it was than taken away. Who can push can also block everybody this way: protect that branch, so that only the account that writes the record can push.

**Of `contradictory`.** Right after a merge it goes away by itself, when the engine has run. **It can also stay for good:** when somebody merges on GitHub before the record has the candidate, its tests and its receipt, the plugin keeps the task in `in_verification` (or `dev_queued`, `in_functional_test`) until they come.

- If the candidate, the tests and the receipt still come for the last commit of that change, and in a project with a development environment also what is seen and tested there, the record goes on to `merged` by itself. This is the way out that exists today, and the page should say it: the word of the record (`recorded.state`), the word of GitHub (`change`), and "run the checks of that change again".
- If they can no longer run, nothing in the app may help: with a button the app would call verified what nobody verified. Merge, cancelling, publication, trial and production stay closed, and that is right.

**Decided on 31 December 2026: it stays closed.** There is no signed statement of a person for a change that was merged without its tests, neither in the plugin nor in the app. It would need a new list in the delivery file, `merged` among the moves of those three states (`lib/states.mjs`, `lib/task-rules.mjs`, ADR-0009 section 4), and a decision on whether such a task may go to production.

## Not copied from the branch that was refused

- The app takes no `mergeable` from GitHub. D1 looks at the checks by itself.
- "May not see it", an empty body, a change from a fork that was not counted and a list that was cut are "not known", never "none".
- A list of the record is taken whole or not at all: an entry that is not understood could be the one that counts.

## A second kind of file on the same branch

For the withdrawal of an approval, which is not built here. One fetch, two readings:

- Add the name of the folder to `ALSO` in `delivery-record.mjs`. `tasks.record.read({ fresh: true })` then really reads, and answers `{ state: 'read', others: { '<folder>': [{ path, state: 'read' | 'damaged', text }] }, readAt, … }`.
- Without `fresh` it is for drawing a page only: it answers at once, `not-read` with the reason `reading` when nothing is there yet. Before a phase begins, always `fresh`.
- `state` is `not-read`, with the same reasons, or `not-used`: neither is "there is no withdrawal". Damaged steps of the delivery do not hide the other files. `rewritten` is true when the branch lost a commit that was read before: then a withdrawal may be missing.
- **The plugin finds a problem in every place of the branch that it does not know**, and then the whole record is `damaged` for everybody, and its engine stops too. Today it knows `tasks/`, `releases/` and `decisions/<key>/<id>.json`. A new folder needs the plugin first, in every version that a team uses.

## What D6 and D1 rest on now

Done in the commit that joined them with this reader, because the fact alone would have opened a merge and a cancelling on the word of the record.

| Where | What it asks |
|---|---|
| `core/tasks/merge.mjs`, `whyNotYet` | the step, nothing missing, and `isConfirmed(facts)` |
| `core/tasks/back.mjs`, cancelling | `isKnownNotMerged(facts)` **and** that the notes of the app know of no merge (`isMergedBy(facts) === false`). The app finds a pull request by the name of its branch, and GitHub ties it to the task only by "Closes #70": so after a merge that the app sent, also one whose end nobody knows, GitHub can still say "none" |
| `core/tasks/back.mjs`, pause and going on | not the record (decision 2). Only when GitHub says that the work is merged there is no pause |
| `core/tasks/back.mjs`, opening again | a record that was read, because it may say that the task is cancelled there |
| `parts/taskMerge/computer.mjs`, `parts/taskBack/computer.mjs` | everything with `{ fresh: true }`: for the panel, for what is prepared, and at the press |
| `services/tasks/writes.mjs`, `send(previewId, { stillAllowed })` | everything once more after the yes in the dialog of the system, which a person can leave open for an hour. The project has to be the one that was open at the press: another copy of the same repository has the same task, with its own approvals. Anything but `true` sends nothing: `changed`, `changed-since`. Of a pause or a cancelling only the first write asks it, because the comment follows from the state |
| `services/engine/start.mjs` | no agent starts on a task that the record calls merged, in a release, delivered or cancelled: `already-merged`, `task-cancelled`. A record that could not be read stops nobody, and the dialog says so. It is read with `{ fresh: true }`, so a change that is merged on GitHub while the record is behind is `contradictory`, and the dialog says that too. It is looked at again after the yes: a task that ended by then gives its own reason, a delivery that can be read by now is no change, and one that cannot any more is `changed` |
| the seats of the agents | `{ waits: true }`, and once more whenever the record says something else (`tasks.record.watch`). So an answer that was a moment old, or a failure, does not keep a seat taken for good: the next reading that anybody asks for frees it |

**Still to do, R-1: the approvals.** `fresh` does not reach them: they are what this computer fetched last, so an approval that somebody took back on another computer still counts. **Close this before the page of the merge is switched on for people.**

The join with `work/app-mend` gives no conflict in `facts.mjs`, so nothing stops there. `test/unit/approvals-fresh.test.mjs` has two tests marked `todo`, which are red until it is done. Then the marks go away.

1. **First P-1 and P-2 of the review of `work/app-mend`.** Until then `latest` can say `ok` and be wrong.
2. **`latest` is made after the facts.** `services/tasks/index.mjs` hands it on as it does `approvalsOf`, and looks for it only when it is asked.
3. **`latest` answers with a word and does not throw.** Only `'ok'` goes on. Every other word, `gone` too, has to throw, so that `approvals` goes in `unread`: after another word `of` still gives the old answers.
4. **In `main/engine.mjs`, which is in conflict, keep the third argument that `work/app-mend` gives to `createApproved`** (`(id) => tasks.approvals.latest(id)`), and the `{ fresh: true }` and `{ waits: true }` of this branch. Without the first the start of an agent does not see the withdrawal.
5. `approvalsOf` has to pass `{ fresh }` on to `looking.judging`, which otherwise keeps the rules and the account for ten seconds.

```js
// services/tasks/index.mjs
const latestOf = async (task) => { const said = await made[APPROVES].latest(task.id); if (said !== 'ok') throw new Error('the approvals were not read'); };
// services/tasks/facts.mjs
approvals: { read: async (task, { fresh }) => { if (fresh) await latestOf(task); return approvalsOf(task); } }
```

With these lines the two tests pass: tried on 31 December 2026, and taken out again. One is still to be written with the real service: a withdrawal that arrives on the remote while the dialog is open.

**For `taskPublish`, `trial` and `production`, which are empty today:** `tasks.facts.read(id, { fresh: true })`, then `isConfirmed(facts)`, and `stillAllowed` for what they send. `stepOf` alone is not enough: it lets `confirmed: null` through, because it also draws the page.

## Limits

- **No version of the plugin writes the record on a real project yet.** `ADAPTERS.facts` is empty and `work/delivery-facts-github` was not ready. Until then the answer there is `no-record`, and no merge button and no cancelling appear.
- **A task of Jira is never confirmed**, because the plugin reads the changes of GitHub issues only. So with decision 2 the app merges and cancels no task of Jira, even with a good record.
- In a repository with more pull requests than the plugin reads (four pages of fifty), "none" is never certain: a task without any change is not cancelled from the app there.
- The plugin gives one change for each task, the newest. When an older one was merged and a newer one is open, GitHub's "open" confirms a record from before the merge. That opens no cancelling, and a merge then is about the newer one, which D1 looks at by itself.
- "None" is only as good as the words "Closes #70". A pull request that is merged without them is not seen by GitHub's answer, nor by the plugin. D6 can also look for a merged one by the name of the branch, as D1 does with `pullsOf(task.key)`.
- On a public project anybody can open a pull request from a fork with "Closes #70". Then "none" becomes "not known", and that task is not cancelled from the app until it is closed.
- `delivery read` asks about more than the change, and the app loses the word of GitHub also when something else in that answer failed. A command for the change alone would mend it.
- The reasons of the plugin itself are not passed on: the page knows `no-answer`, not why. An address of the remote with a name that only the person's ssh settings know is always "not read".
- When the app is closed during a reading, an `emberdoor-record-…` folder can stay among the temporary files of the system. It has the delivery file and the record, and no credential.
- How many tasks a person has open is counted from the page's answer: while the record is being read, a task that the record calls delivered or cancelled, and that is still open on the platform, counts as open. It changes a notice and stops nothing.
- While the record is being read the page says "Not read", as after a failure. The reason `reading` is there for a better sentence, and no page uses it yet.
- Two readings that overlap take in what the other has seen: the one that ends last looks again, up to four times, and after that the answer is `not-read`. So a branch that is written again between them is noticed by one of the two, and by each one after.
- When GitHub gives no answer, an agent starts on a record from before the merge without a notice: the dialog says only what is not read or not agreed on.
- One damaged step closes the merges of the whole project. That is on purpose: a record that somebody changed is not believed in part.
- That the branch was written again is noticed only while the app runs. After a restart of the app the new branch is the first one that it sees. Kept on the disk, a team that starts its record again would find every task closed for good.
- `src/computer/tasks/delivery-program.mjs` is older, is used by nothing, and has the two faults that the trial found: it takes the local reference as it is, and does not tell damaged steps from none.

## Words

All proposals, and all in the app behind the two switches. `task.why.record-only` was there before them.

| Key | English | Italian |
|---|---|---|
| `task.why.record-only` | Only the delivery record says this. The platform did not confirm it. | Lo dice solo il registro della consegna. La piattaforma non l’ha confermato. |
| `taskBack.why.no-record` | The delivery record says nothing of this task, so the app does not know whether its code is merged. | Il registro della consegna non dice nulla di questa attività, quindi l’app non sa se il codice è già unito. |
| `taskBack.why.not-used` | This project does not record its deliveries, so the app does not know whether the code is merged. | Questo progetto non tiene un registro della consegna, quindi l’app non sa se il codice è già unito. |
| `taskBack.why.not-of-this-project` | The delivery record of this project is not about this task. | Il registro della consegna di questo progetto non riguarda questa attività. |
| `taskBack.why.not-read` | The delivery record could not be read, so the app does not know whether the code is merged. | Il registro della consegna non si è potuto leggere, quindi l’app non sa se il codice è già unito. |
| `taskBack.why.damaged` | The delivery record has a problem, so nothing in it is used. | Il registro della consegna ha un problema, quindi l’app non ne usa nulla. |
| `taskBack.why.contradictory` | The delivery record and GitHub say different things. Look at both before you go on. | Il registro della consegna e GitHub dicono cose diverse. Guardali tutti e due prima di andare avanti. |
| `taskBack.why.merged-there` | GitHub says that the change is merged, and the delivery record does not say it yet. If that does not change in a few minutes, run the checks of that change again. | GitHub dice che la modifica è già unita, e il registro della consegna non lo dice ancora. Se tra qualche minuto non cambia, riesegui i controlli di quella modifica. |
| `taskBack.why.not-confirmed` | Only the delivery record says that the code is not merged. GitHub did not confirm it. | Che il codice non è unito lo dice solo il registro della consegna. GitHub non l’ha confermato. |
| `taskBack.why.change-open` | A pull request of this task is open. To cancel, close the pull request, then close the issue on GitHub as not planned. | Una pull request di questa attività è aperta. Per annullare, chiudi la pull request, poi chiudi la issue su GitHub come non pianificata. |
| `taskBack.why.change-gone` | The delivery record knows of a change that GitHub does not find any more. To cancel, look whether it was merged. If it was not, close the issue on GitHub as not planned. | Il registro della consegna conosce una modifica che GitHub non trova più. Per annullare, guarda se è stata unita. Se non lo è, chiudi la issue su GitHub come non pianificata. |
| `taskBack.why.still-open`, beside putting back the version before and taking the change out | A pull request of this task is still open. | Una pull request di questa attività è ancora aperta. |
| `taskBack.why.not-found`, beside the same two | The delivery record knows of a change that GitHub does not find any more, so the app does not know whether it is merged. | Il registro della consegna conosce una modifica che GitHub non trova più, quindi l’app non sa se è già unita. |
| `taskBack.why.was-released` | This task may already have been in a release, so some of its code may be merged. | Questa attività potrebbe essere già stata in un rilascio, quindi parte del suo codice potrebbe essere già unita. |
| `analysisRun.no.already-merged` | The delivery record says that the code of this task is merged already, so Claude Code was not started. | Il registro della consegna dice che il codice di questa attività è già unito, quindi Claude Code non è partito. |
| `analysisRun.no.task-cancelled` | The delivery record says that this task is cancelled, so Claude Code was not started. | Il registro della consegna dice che questa attività è annullata, quindi Claude Code non è partito. |
| `confirm.engine.start.delivery-not-read` | The app does not know how far the delivery of this task is. Its code may be merged already. | L’app non sa a che punto è la consegna di questa attività. Il suo codice potrebbe essere già unito. |
| `analysisRun.no.changed`, which was there and now names the delivery | Something changed between your confirmation and the start: the folder, the checks of the project, the analysis, what is known of the delivery, or Claude Code itself. No agent has worked. Look again, then start again. | Tra la tua conferma e l’avvio qualcosa è cambiato: la cartella, i controlli del progetto, l’analisi, quello che si sa della consegna o Claude Code. Nessun agente ha lavorato. Controlla di nuovo, poi riavvia. |

Not in the app yet, for the page of a damaged record, which has the path in `deliveryRead.problems`: "Look at {path} on the branch emberdoor/delivery. A commit that puts it right is enough." / «Guarda {path} sul ramo emberdoor/delivery. Basta un commit che lo rimetta a posto.»

The notice before the merge is the one that the page already has: "Not read: the delivery record. What is said here may be incomplete." / «Non letto: il registro della consegna. Quello che è scritto qui può essere incompleto.»
