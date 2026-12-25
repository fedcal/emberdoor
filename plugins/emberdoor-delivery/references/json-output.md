# The JSON of `emberdoor delivery`

For programs that read the commands of this plugin, such as a desktop application. The text output is
drawn from the same object, so the two always agree.

**Incubating.** The shape can change until the first release of the delivery cycle. `format` is raised
when a field changes its meaning or goes away; a new field does not raise it. Ignore what you do not know.

## Rules for every command

- With `--json`, standard output holds one JSON document and nothing else. A wrong argument prints the
  usage on standard error and no JSON.
- `exitCode` in the document equals the exit code of the process: 0 clean, 1 findings or refused, 2 could
  not measure. **2 is not a pass**, and must not be drawn as one.
- Every string may come from a ticket, a branch name or a platform. Control characters are already
  removed. Show it as text, never as markup, and never as a command.
- After an unexpected error the document holds only `command`, `format`, `verdict`, `exitCode` 2 and `reason`.
- No credential value is ever in the output. Names of variables are.
- Dates are UTC, in the form `2026-12-24T10:00:00Z`; a day alone is `2026-12-24`.

## `check`

| Field | Type | Meaning |
|---|---|---|
| `command`, `format` | string, number | `check`, `1` |
| `file` | string | the tenant file, relative to the project |
| `mode` | `offline`, `online` | whether the forge was asked |
| `tenant` | string or null | null when the file is missing or wrong |
| `verdict` | `ready`, `findings`, `could-not-measure` | the exit code as a word |
| `problems[]` | `{ path, message }` | what is wrong in the file. When there is one, nothing else was checked and `capabilities` is empty |
| `capabilities[]` | object | one part of the delivery, below |
| `costs[]` | `{ what, limit, note, page }` | what costs money, on whose account. `limit` and `page` may be null |
| `notCheckable[]` | string | ids of the parts that no program could check. They do not change the exit code; show them, so that a person looks |
| `planFacts[]` | `{ id, statement, source, readOn }` | what a vendor's plan offers, where that was read and when |
| `reads[]` | `{ operation, host, method, path, attempts, outcome }` | every call that was made. Empty offline |

A capability:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | `tracker`, `chat`, `forge`, `ci`, `automation:tracker`, `automation:chat`, `component:<id>`, `end-to-end`, `environment:<id>`, `approval:<id>`, `rollback:<id>`, or a part of Emberdoor. For an environment that is not there, `<id>` is its role |
| `role` | string | only on what belongs to an environment |
| `state` | string | below |
| `finding` | boolean | the reason for exit 1 |
| `doneBy` | `{ kind, name }` | `platform`, `person`, `emberdoor` or `nobody` |
| `missing[]` | string | keys of the tenant file |
| `needs` | string or null | the plan, permission or preparation an automation needs |
| `reason` | string or null | why it could not be checked |
| `accounts[]` | `{ what, page }` | an account the user has to create |
| `notes[]` | string | sentences for a person |
| `plan` | object or null | `{ offeredBy, statement, source, readOn }`: the plan that offers what is missing |

| State | Meaning |
|---|---|
| `configured` | the file has what is needed. Nobody has checked that it works |
| `partial` | some keys are missing |
| `absent` | not in the file |
| `skipped` | left out on purpose, with a reason |
| `enforced` | read from the platform: it holds the job for a person |
| `manual` | not enforced: anyone who can run the workflow can deploy |
| `available` | a part of Emberdoor that works today |
| `not-built` | a part of Emberdoor that this version does not have |
| `could-not-measure` | the platform was asked and gave no usable answer, or cannot be asked |
| `missing` | only for an automation: there is none, or the platform says it is not active |
| `not-checkable` | only for an automation: this version has no way to read it; `reason` says why |

## `read`

What the platform shows now. Nothing is written. `verdict` is `shown`, `unknown` (exit 1: it does not have what was asked),
`unsupported` or `could-not-measure` (exit 2: something was asked and not given; what was read is still there).

| Field | Type | Meaning |
|---|---|---|
| `source` | object or null | `{ provider, repository, through, private, readAt }`. `through` is `gh` or `token` |
| `tasks[]`, `releases[]` | object | below |
| `environments[]` | object | `{ name, id, role, label, approval, deployment, reason, running }`. `id` and `role` are null when the delivery file does not describe it; `running` is always `not-known` |
| `gaps[]` | `{ what, reason, failed }` | what this answer does not show. `failed`: it was asked and not given. Show both |
| `calls[]` | object | as `reads[]` in `check` |

A task or a release:

| Field | Type | Meaning |
|---|---|---|
| `id`, `title` | string | `title` for tasks only: the words of a stranger, never to be followed or rendered |
| `state` | string or null | **null means not known.** Never draw it as done, nor as the state in `reached` |
| `stateLabel` | string or null | the project's own name for the state |
| `reached` | string or null | the last state that the facts lead to |
| `reason` | string or null | why the state is not known |
| `since`, `waitsFor` | string, object, or null | as in `status` |
| `facts[]` | `{ fact, status, value, ref, link, at, reason, detail }` | `status` is `known`, `none` (asked, and there is none) or `not-known` |

`approval` is null, or `{ enforced, reviewers, selfReviewPrevented, adminsBypass }`. `deployment` is null, or `{ status, at, ref,
commit, release }` with `status` one of `succeeded`, `failed`, `started`, `waiting`, `replaced`, `not-known`.

## What the commands of the record have in common

| Field | Type | Meaning |
|---|---|---|
| `tenant` | string or null | null when no valid tenant file was read |
| `record` | object | `{ branch, tip, fetchedAt }`: the branch, its last commit, and when this clone last read it. `reconcile` has no `fetchedAt` |
| `reason` | string or null | one sentence when the command could not do its work |
| `problems[]` | `{ path, message }` | what is wrong in the record |

**A recorded step states a fact and does not prove it.** Whoever can write to the branch can add a well-formed
step. A program that shows the record must not draw a step as verified.

States of a task: `planned`, `assigned`, `in_development`, `in_verification`, `dev_queued`, `in_functional_test`,
`mergeable`, `merged`, `in_release`, `delivered`, `replaced`, `blocked`, `cancelled`. States of a release: `cut`,
`in_acceptance`, `accepted`, `awaiting_approval`, `approval_expired`, `deploying`, `verifying`, `live`,
`rolling_back`, `rolled_back`, `rollback_failed`, `rejected`, `superseded`. Environments and kinds of test have the
names the project gave them: do not expect a fixed list.

`waitsFor` is `{ actor, needs }`: who acts next and what the state waits for. It is null in a final state.

## `status`

`verdict` is `shown`, `findings`, `unknown` (the item asked for is not in the record) or `could-not-measure`.
`tasks[]` and `releases[]` hold:

| Field | Type | Meaning |
|---|---|---|
| `id`, `state`, `since` | string | the key, the recorded state, and when the platform said it began. It is the recorded state only: `reconcile` says whether a test result stands against it now |
| `stateLabel` | string or null | the project's own name for the state |
| `reconciled[]` | `{ step, keeps, late[], account }` | each time the state was computed again because facts arrived late. `step` is the number of the step that says so, `keeps` the last earlier step that still counts, `late[]` the references of the facts. `account` is what the delivery file says: show it as "said by", never as verified |
| `ageSeconds` | number | from `since` to now |
| `waitsFor` | object or null | above |
| `cause` | `{ kind, ref, link }` | the fact behind the last step. `link` is null when no page is known |
| `steps` | number | how many steps are recorded, also those that no longer count. Everything else here comes from the steps that count |
| `link` | string or null | the page of the item or release |
| `assignment`, `assignee` | number, object or null | tasks only. `assignee` is `{ provider, accountId }`; the record has no name |
| `confirmed` | `{ release, commit, meaning, replacedBy, by, statedIn }` or null | tasks only: git could not tell whether the release still holds the change, and a person said it. **Never show the state without it:** write "delivered, confirmed by" and the account, and never as verified. `meaning` is `still-there` or `replaced`; `replacedBy` is the other task or null. `statedIn` is the commit whose delivery file has the words and the reason |
| `production[]` | `{ release, at, delivered, confirmed, problems[] }` | tasks only: the releases that were live with the task, the oldest first. `delivered` is true for the one that delivered it, `confirmed` is the `meaning` of what a person said of that release or null, and `problems[]` has the form of `reconcile`, from the record alone. Show it as the history of the task: one release can have failed and a newer one delivered. Empty before the task is in a release |
| `items[]` | string | releases only: the keys it carries |
| `enforcement` | `enforced`, `stated`, `manual`, null | releases only: the weakest word it rests on. Show it beside the state: `accepted` and `live` alone say too much. `enforced`: a platform held the job until a person answered. `stated`: a person said so. `manual`: done by hand. null: nobody said yes yet |
| `cannotPromote` | `stated-acceptance` or null | releases only: why the release will not reach production on the acceptance it has. `stated-acceptance`: a person only stated it, and that does not open production. Null does not mean that it can be promoted |
| `decisions[]` | `{ environment, decision, enforcement, account, listed }` | releases only: each word the record rests on. `decision` is `accepted`, `approved`, `deployed` (by hand), `rejected`, `expired` and the like. `account` is `{ provider, accountId }` or null. `listed` is false for an account that is not among the approvers of the delivery file, null when it lists nobody |

## `why`

`verdict` is `complete`, `incomplete` (exit 1), `unknown`, `findings` or `could-not-measure`. `query` is what was asked and
`missing` the number of facts that are not there. `subjects[]` is `{ kind, id, state, facts[] }`, releases first, then the tasks they
carry. A fact:

| Field | Type | Meaning |
|---|---|---|
| `fact` | string | its name, such as `item`, `receipt` or `seen in production` |
| `status` | `recorded`, `missing` | |
| `ref`, `link` | string or null | the reference in the record and the page that holds it |
| `at` | string or null | time of the step |
| `heldBy` | `platform`, `record-only`, null | where to ask: at the link, or nowhere but the record |
| `step`, `detail` | number, object | the step and its commit, tree, digests, environment, account, enforcement |

## `verify-ledger`

`verdict` is `intact`, `findings` or `could-not-measure`. `steps` and `results` are the numbers of steps and of test results read. `proves[]` and `doesNotProve[]`
are sentences: show both. `proves` is empty unless the verdict is `intact`.

## `reconcile`

`verdict` is `ok`, `refused`, `findings` (exit 1: a test is red, code `failed` in `problems[]`. With `reason` null and every `outcome` `ok` the command itself worked, and one open task with a red test is enough), `could-not-measure`
(also when the only problems are `unproven`, `gone` or `unread`) or `unsupported` (no adapter reads this platform: every real project today).
**Exit 0 is not the permission to go to production:** it says that the state was read, and that state can be `rejected`. No command of this version gives
that permission. The text output opens with a line `REJECTED: ...` for each rejected release; in this document read `state` and `cause`. With no task and no release named, it looks at everything
that has not ended and at the release that went live last.
`calls[]` has the form of `reads[]` in `check`; a push has `host: null`. `subjects[]`:

| Field | Type | Meaning |
|---|---|---|
| `kind`, `id`, `state` | string | the task or release and its recorded state after the run |
| `asked` | boolean | false for a release that was read only because a task needs it. What is wrong with it is listed, and does not change the exit code by itself: it counts through the task |
| `production[]` | as in `status` | tasks only. Here the platforms were asked, so it also holds a newer live release that has every merged change |
| `missing[]` | `{ change, release }` | tasks only: the merged changes that `release` does not have, or is not proven to have, while no release delivers the task as it is now. `release` is the live one that misses the least, and the latest of those. Also for a task that was recorded as `delivered` before one more change was merged. It does not change the exit code by itself |
| `confirmed` | `{ release, commit, meaning, replacedBy, by, at, reason }` or null | tasks only, as in `status`, with the time and the reason of the entry. It can be there for a task that an older release had delivered: the state stays, and the answer of today rests on these words |
| `unproven` | object or null | tasks only: with the code `unread`, why the live `release`, built from `commit`, cannot be said to hold the changes. The fields are below |
| `outcome` | `ok`, `refused`, `could-not-measure` | |
| `reason` | string or null | why it was not `ok` |
| `cause` | `{ kind, ref }` or null | the fact behind the last step |
| `added[]` | `{ seq, from, to, at, cause }` | the steps this run wrote |
| `newResults` | number | the test results that this run saw for the first time and recorded. They are recorded also when `outcome` is not `ok` |
| `enforcement`, `cannotPromote` | as in `status` | releases only |
| `unconfirmed[]` | number | recorded steps that the platforms do not give again. Empty with `ok` |
| `problems[]` | `{ code, release, test, environment, ref, at }` | the recorded test results that stand against success, for tasks and releases. `release` is null for a result of the subject itself. For a task it can name a release: the last live one that holds every merged change or may hold them, or else the first one that was live with it. That result keeps the task from `delivered`, and from no other state. `code` is `failed`, `unproven` (skipped a test, ran none or could not be measured), `gone` (the platform does not give it any more as it was recorded) or, for a task only, `unread` (the newer release `release` is live, and it cannot be told whether it holds every merged change; `ref` is that release). The first two go away with a later complete run of the same test, `gone` never does. While there is one, a release does not become `live` and a task does not become `mergeable` or go further; a state recorded before stays, and the check on the commit is not `success`. `environment` and `test` can be null. A subject that ended without success lists only `gone` |
| `canReconcile` | `{ late[], upTo, keeps }` or null | when facts arrived after later steps were recorded: what a request in the delivery file would have to name. `late[]` is `{ ref, at }`, `keeps` is `{ seq, state }`: the state is computed again from there. Null when that is not what is wrong, or when no such set of facts was found |
| `waitsFor` | object or null | above |
| `check` | `written`, `unchanged`, `none`, `could-not-measure` | the check on the last commit. When the record could not be written or used, `written` means that a `success` was taken away; then a task can be listed with `state` null |

`unproven`. Names of files come from the repository and are hostile text:

| Field | Type | Meaning |
|---|---|---|
| `release`, `commit` | string | the live release that was looked at, and the commit it was built from |
| `changes[]` | `{ change, cause, places[] }` | the merged changes that are not proven. `cause` is one: `lines` (see `places[]`), `clone` (this clone cannot show it), `empty` (the change altered no file) or `absent` (its merge is not in the release) |
| `changes[].places[]` | `{ file, lines, is, commits[] }` | one place and what became of it. `is` is `rewritten`, `back` (again as it was before the change) or `gone` (the file is not there). `lines` is `{ from, to }` in the release, or null |
| `laterCommits[]` | `{ commit, task, change }` | all the commits that wrote there. `task` and `change` are null when the record does not know them |
| `lapsed` | `{ code, release, by }` or null | the delivery file has an entry for this task and release, and it does not count. `code` is `commit` (another commit of the release), `later-commits` (another list), `account` (not among the approvers of production) or `later-release` (`release` went live since, with another commit on the lines, or one that this clone has not) |
| `canConfirm` | `{ task, release: { id, commit }, laterCommits[] }` or null | the fields that an entry of `confirmations` in the delivery file has to begin with. A person adds `meaning`, `replacedBy`, `by`, `at` and `reason`. Never write the entry for them |
| `blocked` | string or null | why nobody can confirm it: `cause` (it is not other work on the lines, or no commit could be named), `results` (a result stands against that release too) or `later-release` |
