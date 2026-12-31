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
| `src/services/tasks/record.mjs` | one reading for all the tasks, kept for ten seconds; gives the fact |
| `src/core/tasks/steps.mjs`, `step-of.mjs` | `NEEDS` follows decision 2; a record that GitHub did not confirm offers nothing from the merge on |

## What is read, and from where

1. **The delivery file, from the main branch**, fetched now, by the reader that already does it for `tasks.json`. The delivery file may be read there; the writer of project files still refuses it.
2. **The whole record.** The app makes an empty folder with that file and the address of the remote, runs `emberdoor delivery status --fetch --json` there, and removes it. Nothing is read from or written in the project's own `.git`: a reference moved there by hand counts for nothing.
   From the project's `.claude/settings.json` and `settings.local.json` only one thing is taken: whether the delivery plugin is on or off there, because the program asks the folder that it runs in.
3. **The word of GitHub on the change of one task**, with `emberdoor delivery read <key> --repository <owner/name> --json`, through the person's own `gh`. Only for a reading of now, never to draw a list.

The two words are kept apart. One never fills a hole of the other.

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
| before the merge, `blocked`, `cancelled` | contradictory | confirmed | confirmed | not confirmed |
| `mergeable` | contradictory | confirmed | not confirmed | not confirmed |
| `merged`, `in_release`, `delivered` | confirmed | not confirmed | contradictory | not confirmed |
| `replaced`, or a word that the app does not know | not confirmed | not confirmed | not confirmed | not confirmed |

## Not copied from the branch that was refused

- The app takes no `mergeable` from GitHub. D1 looks at the checks by itself.
- "May not see it", an empty body, a change from a fork that was not counted and a list that was cut are "not known", never "none".
- A list of the record is taken whole or not at all: an entry that is not understood could be the one that counts.

## A second kind of file on the same branch

For the withdrawal of an approval, which is not built here. One fetch, two readings:

- Add the name of the folder to `ALSO` in `delivery-record.mjs`. `tasks.record.read({ fresh: true })` then answers `{ state: 'read', others: { '<folder>': [{ path, state: 'read' | 'damaged', text }] }, readAt, … }`.
- `state` is `not-read`, with the same reasons, or `not-used`: neither is "there is no withdrawal". Damaged steps of the delivery do not hide the other files. `rewritten` is true when the branch lost a commit that was read before: then a withdrawal may be missing.
- **The plugin finds a problem in every place of the branch that it does not know**, and then the whole record is `damaged` for everybody, and its engine stops too. Today it knows `tasks/`, `releases/` and `decisions/<key>/<id>.json`. A new folder needs the plugin first, in every version that a team uses.

## What D6 and D1 have to change

Tried on 31 December 2026 in a throw-away copy: both branches joined this one without a conflict, and their tests passed before the change. With the change and the fixtures below, they passed again.

**D6, `core/tasks/back.mjs`**

```js
import { isConfirmed } from './delivery-answer.mjs';
const NEEDED = Object.freeze(['mapped', 'approvals', 'analysis', 'run']);          // without 'delivery'
const whyNoCancel = ({ delivery, deliveryRead }) => (delivery ? 'not-confirmed' : deliveryRead?.answer ?? 'merge-not-known');
const cancelling = (facts) => (isConfirmed(facts) && isMergedBy(facts) === false ? { can: ['cancel'], cannot: [] } : { can: [], cannot: not(whyNoCancel(facts), 'cancel') });
// cancelled(): opening again waits for the record, which may say that the task is cancelled there
const why = facts.unread.includes('delivery') ? facts.deliveryRead?.answer ?? 'not-read' : facts.delivery?.state === 'cancelled' ? 'by-record' : hasStandingYes(facts) ? 'stands' : null;
```

- `parts/taskBack/computer.mjs`, in `situation`: `tasks.facts.read(id, { fresh: true })`. It serves the page, the preparation and the press.
- `parts/taskBack/words.mjs`: `taskBack.why.<answer>` for `no-record`, `not-used`, `not-of-this-project`, `not-read`, `damaged`, `contradictory` and `not-confirmed`, below.
- Tests: `deliveryRead: { answer: 'known', confirmed: true }` beside every `delivery` of the fixtures; `delivery` leaves the list of what takes every way away; rows for each answer.

**D1**

- `core/tasks/merge.mjs`, `whyNotYet`: when the step is right and nothing is missing, `isConfirmed(facts) ? null : { why: ['task.why.record-only', {}], missing: ['delivery'] }`.
- `parts/taskMerge/computer.mjs`, in `notYetOf`: `tasks.facts.read(id, { fresh: true })`. It serves the page and the press.
- Tests: the same field in `FACTS`; a row for `confirmed: false` and one for `null`. The questions to GitHub about the pull request, its commit and its checks stay as they are.

## Limits

- **No version of the plugin writes the record on a real project yet.** `ADAPTERS.facts` is empty and `work/delivery-facts-github` was not ready. Until then the answer there is `no-record`, and no merge button and no cancelling appear.
- **A task of Jira is never confirmed**, because the plugin reads the changes of GitHub issues only. So with decision 2 the app merges and cancels no task of Jira, even with a good record.
- In a repository with more pull requests than the plugin reads (four pages of fifty), "none" is never certain: a task without any change is not cancelled from the app there.
- The plugin gives one change for each task, the newest. When an older one was merged, a newer one is open and the record is behind both, GitHub's "open" confirms a record that is wrong.
- Right after a merge the record is behind until the engine has run, and the answer is `contradictory` for that time.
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
| `not-of-this-project` | The delivery record of this project is not about this task. | Il registro della consegna di questo progetto non riguarda questa attività. |
| not confirmed | Only the delivery record says this. The platform did not confirm it. | Lo dice solo il registro della consegna. La piattaforma non l’ha confermato. |

The notice before the merge is the one that the page already has: "Not read: the delivery record. What is said here may be incomplete." / «Non letto: il registro della consegna. Quello che è scritto qui può essere incompleto.»
