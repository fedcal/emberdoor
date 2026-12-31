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
| `{ fresh: true }` | a reading of now, always, with the word of GitHub | the panel and the press of a merge, a cancelling and all that follows |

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

**Confirmed is not enough for a cancelling.** GitHub names only the newest change of a task. After a release that was refused, the first change is merged, a second one is open, and the record is back at `in_development`: all of it is true, and the code is merged. So a cancelling asks `isKnownNotMerged(facts)`: confirmed, GitHub has no change of the task at all, open or merged, and no release of the record ever had the task (`deliveryRead.released` is false). While a pull request is open the app offers no cancelling; whoever wants one closes the pull request first.
To allow it with an open pull request, `delivery read` of the plugin has to say whether **any** change of the task is merged: in `tasksFrom` of `lib/adapters/github-reader.mjs`, `mine.some((c) => c.merged)` beside the newest, as one more fact in `facts[]`.

## The way out

**Of `damaged`.** A plain commit on `emberdoor/delivery` that takes the damaged file away, or puts back what it said, is enough: at the next reading the whole project goes on. The branch must not be written again: a branch that lost a commit is itself `damaged`, until the app is started again. The page has to show the `path` of each problem, because that is the file to look at. `verify-ledger` of the plugin still names the file that was taken away, and `reconcile` adds nothing to a record from which a step was removed, so a damaged step is better put back as it was than taken away. Who can push can also block everybody this way: protect that branch, so that only the account that writes the record can push.

**Of `contradictory`.** Right after a merge it goes away by itself, when the engine has run. **It can also stay for good:** when somebody merges on GitHub before the record has the candidate, its tests and its receipt, the plugin keeps the task in `in_verification` (or `dev_queued`, `in_functional_test`) until they come.

- If the candidate, the tests and the receipt still come for the last commit of that change, and in a project with a development environment also what is seen and tested there, the record goes on to `merged` by itself. This is the way out that exists today, and the page should say it: the word of the record (`recorded.state`), the word of GitHub (`change`), and "run the checks of that change again".
- If they can no longer run, nothing in the app may help: with a button the app would call verified what nobody verified. Merge, cancelling, publication, trial and production stay closed, and that is right.

**What the plugin needs for that second case. Not built here:**

1. The contract, in `plugins/emberdoor-core/schemas`: in a new version of the delivery file (`tenant.v2` as long as no release has shipped it, or else `tenant.v3`), a list `mergedUnverified`, with entries `{ task, change, commit, by, at, reason }`, written by a person and never by an agent, like `confirmations`.
2. `plugins/emberdoor-delivery/lib/states.mjs`: `merged` among the moves of `in_verification`, `dev_queued` and `in_functional_test`, and the same arrows in the diagram of ADR-0009, section 4, which `test/states.test.mjs` compares.
3. `plugins/emberdoor-delivery/lib/task-rules.mjs`: in those three rules, after the look at a failure and only when the task cannot go on otherwise, `step('merged', ['change', …])` when `change.merged` and an entry names this task, this change and this merge commit, from an account that `mayConfirm` accepts. The evidence of the step says `stated`, and by whom. A test that failed still sends the task back, whatever the entry says.
4. `lib/confirmations.mjs` and `lib/review.mjs`: the entry counts only under the rule that already holds for `confirmations`, that an approver has to review every change of the file. `status` shows the words beside the state, as `confirmed` does.
5. A decision that is not mine: whether a release may carry such a task to production, or only after the tests of its own acceptance. Until it is taken, the step to `merged` must not be built.

Until then the app has nothing to change but its words.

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

## What D6 and D1 have to change

Tried on 31 December 2026 in a throw-away copy: both branches joined this one without a conflict, and their tests passed before the change. With the change and the fixtures below, they passed again. What the review added since (`isKnownNotMerged`, the approvals, the second look) was not tried there yet.

**Both, and `taskPublish`, `trial` and `production` too**

1. **Everything is read now.** `tasks.facts.read(id, { fresh: true })`, then `isConfirmed(facts)`. `stepOf` alone is not enough: it lets `confirmed: null` through, because it also draws the page.
2. **The approvals are read now too.** `fresh` does not reach them yet: `services/tasks/facts.mjs` gives them as this computer last fetched them, so an approval that somebody took back on another computer still counts. After the join with `work/app-mend`, in `OWN.approvals`:

   ```js
   approvals: { read: async (task, { fresh }) => { if (fresh) await latest(task.id); return approvalsOf(task); } }
   ```

   where `latest` throws for every word of `approvals.latest` but `'ok'`, so that `approvals` goes in `unread` and nothing is merged. `approvalsOf` has to pass `{ fresh }` on to `looking.judging`, which otherwise keeps the rules and the account for ten seconds. The test: a withdrawal that is only on the remote stops the merge.
3. **Everything is read once more after the dialog of the system.** A person can leave it open for an hour. `services/tasks/writes.mjs` repeats only the plan of the platform there (`whyNot`). `send(previewId, { stillAllowed })` calls `stillAllowed()` after the yes and before the request, and sends nothing when it does not answer true. D1 and D6 give the same function that opened the panel, with `fresh`. The test: a withdrawal, or a merge, that comes while the dialog is open.
4. **The page says how to get out**, as above: the paths for `damaged`; for `contradictory`, both words.

**D6, `core/tasks/back.mjs`**

```js
import { isKnownNotMerged } from './delivery-answer.mjs';
const NEEDED = Object.freeze(['mapped', 'approvals', 'analysis', 'run']);          // without 'delivery'
const whyNoCancel = ({ delivery, deliveryRead }) => {
  if (!delivery) return deliveryRead?.answer ?? 'merge-not-known';
  return deliveryRead?.released ? 'was-released' : deliveryRead?.change === 'open' ? 'change-open' : 'not-confirmed';
};
const cancelling = (facts) => (isKnownNotMerged(facts) ? { can: ['cancel'], cannot: [] } : { can: [], cannot: not(whyNoCancel(facts), 'cancel') });
// cancelled(): opening again waits for the record, which may say that the task is cancelled there
const why = facts.unread.includes('delivery') ? facts.deliveryRead?.answer ?? 'not-read' : facts.delivery?.state === 'cancelled' ? 'by-record' : hasStandingYes(facts) ? 'stands' : null;
```

- `parts/taskBack/computer.mjs`, in `situation`: `tasks.facts.read(id, { fresh: true })`. It serves the page, the preparation and the press.
- `previous` and `revert`: `notYet` gives `'not-merged'` only for `isKnownNotMerged(facts)`, and `whyNoCancel(facts)` otherwise, so that one page does not give two reasons.
- **No pause when GitHub says "merged"**: with `contradictory` and `deliveryRead.change === 'merged'`, `pause` and `analysis` go to `cannot`, with the reason `contradictory`. The word of GitHub is there only with `fresh`, which this panel uses.
- `parts/taskBack/words.mjs`: `taskBack.why.<answer>` for `no-record`, `not-used`, `not-of-this-project`, `not-read`, `damaged`, `contradictory`, `not-confirmed`, `change-open` and `was-released`, below.
- Tests: `deliveryRead: { answer: 'known', confirmed: true, change: 'none', released: false }` beside every `delivery` of the fixtures; a row for an open change, one for a release that had the task, one for each of `in_verification`, `dev_queued` and `in_functional_test`; `delivery` leaves the list of what takes every way away; rows for each answer.

**D1**

- `core/tasks/merge.mjs`, `whyNotYet`: when the step is right and nothing is missing, `isConfirmed(facts) ? null : { why: ['task.why.record-only', {}], missing: ['delivery'] }`.
- `parts/taskMerge/computer.mjs`, in `notYetOf`: `tasks.facts.read(id, { fresh: true })`. It serves the page and the press.
- Tests: the same field in `FACTS`; a row for `confirmed: false` and one for `null`. The questions to GitHub about the pull request, its commit and its checks stay as they are.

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
- How many tasks a person has open is counted from the page's answer: while the record is being read, a merged task that is still open on the platform counts as open.
- One damaged step closes the merges of the whole project. That is on purpose: a record that somebody changed is not believed in part.
- That the branch was written again is noticed only while the app runs. After a restart of the app the new branch is the first one that it sees. Kept on the disk, a team that starts its record again would find every task closed for good.
- `src/computer/tasks/delivery-program.mjs` is older, is used by nothing, and has the two faults that the trial found: it takes the local reference as it is, and does not tell damaged steps from none.

## Words

Proposals. Only the last one is in the app, as `task.why.record-only`, because the step already needs it; the others wait for D6 and D1.

| Answer | English | Italian |
|---|---|---|
| `no-record` | The delivery record says nothing of this task, so the app does not know whether its code is merged. | Il registro della consegna non dice nulla di questa attività, quindi l’app non sa se il codice è già unito. |
| `not-used` | This project does not record its deliveries. | Questo progetto non tiene un registro della consegna. |
| `not-read` | The delivery record could not be read. | Il registro della consegna non si è potuto leggere. |
| `damaged` | The delivery record has a problem, so nothing in it is used. | Il registro della consegna ha un problema, quindi l’app non ne usa nulla. |
| `contradictory` | The delivery record and GitHub say different things. Look at both before you go on. | Il registro della consegna e GitHub dicono cose diverse. Guardali tutti e due prima di andare avanti. |
| `contradictory`, GitHub says merged | GitHub says that the change is merged, and the delivery record is still at “{state}”. If this does not change in a few minutes, run the checks of that change again. | GitHub dice che la modifica è già unita, e il registro della consegna è ancora a «{state}». Se tra qualche minuto non cambia, riesegui i controlli di quella modifica. |
| `damaged`, the way out | Look at {path} on the branch emberdoor/delivery. A commit that puts it right is enough. | Guarda {path} sul ramo emberdoor/delivery. Basta un commit che lo rimetta a posto. |
| `change-open` | A pull request of this task is open. Close it first, then the task can be cancelled. | Una pull request di questa attività è aperta. Chiudila, poi l’attività si può annullare. |
| `was-released` | This task was already in a release, so some of its code is merged. | Questa attività è già stata in un rilascio, quindi parte del suo codice è già unita. |
| `not-of-this-project` | The delivery record of this project is not about this task. | Il registro della consegna di questo progetto non riguarda questa attività. |
| not confirmed | Only the delivery record says this. The platform did not confirm it. | Lo dice solo il registro della consegna. La piattaforma non l’ha confermato. |

The notice before the merge is the one that the page already has: "Not read: the delivery record. What is said here may be incomplete." / «Non letto: il registro della consegna. Quello che è scritto qui può essere incompleto.»
