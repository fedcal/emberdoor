# The JSON of `emberdoor delivery`

For programs that read these commands, such as a desktop application. The text output is drawn from the
same object, so the two always agree. `format` is raised when a field changes its meaning or goes away;
a new field does not raise it. Ignore what you do not know.

## Rules

- With `--json`, standard output holds one JSON document and nothing else. A wrong argument prints the
  usage on standard error and no JSON.
- `command` in the document is the name of the command that wrote it.
- `exitCode` in the document equals the exit code of the process: 0 the file is complete, 1 something to
  fix, 2 could not measure. **2 is not a pass**, and must not be drawn as one. **0 does not mean that the
  delivery works**: nothing was tried.
- Every string may come from the project or from a platform. Control characters are already removed.
  Show it as text, never as markup, and never as a command.
- No value of a credential is in the output. Names of variables are. A value written where a name goes is
  refused when it looks like a credential, and is not repeated.
- Dates are UTC; a day alone is `2026-12-24`.

## Sentences

A sentence is always a **message**: `{ code, values, text }`. `text` is English and may be reworded at any
time. To show another language, use `code` and `values`, and fall back to `text` for a code you do not know.
A code keeps its meaning. All of them are under [Codes](#codes).

Keys, states, ids and the names of vendors are not translated. `costs[].what`, `accounts[].what` and the
statements about plans are English texts of the data files; `id` and `provider` say what they are about.

**Two forms of `reason`.** In `check`, `reason`, `notRead` and `problems[]` are messages. In `read`, `reconcile`, `status`, `why`
and `verify-ledger`, `reason` is one English sentence with no code, and may be reworded at any time. The sections below say it
again for each field. For these commands decide on `verdict`, `exitCode` and the `code` of a problem, never on the sentence.

## `check`

| Field | Type | Meaning |
|---|---|---|
| `command`, `format` | string, number | `check`, `1` |
| `file` | string | the delivery file, relative to the project |
| `mode` | `offline`, `online` | whether the code platform was asked |
| `tenant` | string or null | the project's id. Null when the file is missing or wrong |
| `verdict` | `complete`, `findings`, `could-not-measure` | the exit code as a word |
| `problems[]` | message with `path` | what is wrong in the file. When there is one, nothing else was checked and `capabilities` is empty |
| `asked` | object or null | `{ host, repository, variable }`: whom the online check asked, about what, and the name of the variable that held the credential. Null when nothing was asked |
| `capabilities[]` | object | one part of the delivery, below |
| `notCheckable[]` | string | ids of the parts that no program checked. Show them: a person has to look |
| `ignored[]` | string | keys that are in the file and that this version does nothing with |
| `costs[]` | `{ id, what, note, page }` | what costs money, on whose account. `note` is a message. `page` may be null |
| `planFacts[]` | `{ id, statement, source, readOn }` | what a vendor's plan offers, where that was read and when |
| `notRead` | message or null | why an online check read nothing at all. With it the verdict is never `complete`. Null offline |
| `reads[]` | `{ operation, host, method, path, attempts, outcome }` | every call that was made. Empty offline |

When the command itself fails, the document holds only `command`, `format`, `verdict`, `exitCode` and `reason`, a message.

A capability:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | `tracker`, `chat:<provider>` (`chat` when there is none), `automation:tracker` or `automation:tracker:<rule>`, one for each rule that is prepared, `automation:chat:<provider>`, `forge`, `ci`, `component:<id>`, `end-to-end`, `environment:<id>`, `approval:<id>`, `release-ref:<id>` (only with `--online`, for acceptance and production, when the rule of the platform limits the refs: `configured`, `partial` when it refuses every release of this project, `could-not-measure` when the project does not say whether it releases from a tag or a branch), `confirmations` (only when the file has some; always `could-not-measure` today), `rollback:<id>`, or a part of Emberdoor. For an environment that is not there, `<id>` is its role. A second chat of the same vendor ends in `:2` |
| `role`, `label` | string, string or null | only on what belongs to an environment. `label` is the project's own name for it: show it when there is one |
| `state` | string | below |
| `finding` | boolean | the reason for exit 1 |
| `doneBy` | `{ kind, id, name }` | `kind` is `platform`, `person`, `emberdoor` or `nobody` |
| `missing[]` | string | keys of the delivery file |
| `notFound[]` | string | files or folders that the delivery file names and that are not in the project |
| `reason` | message or null | why something was not read |
| `needs` | message or null | what a person needs to set the automation up |
| `accounts[]` | `{ provider, what, page }` | an account the user has to create |
| `notes[]` | message | what a person should know |
| `plan` | object or null | `{ id, offeredBy, statement, source, readOn }`: the plan that offers what is missing |

| State | Meaning |
|---|---|
| `configured` | the file has what is needed. Nobody has checked that it works |
| `partial` | some keys, or some files that they name, are missing |
| `absent` | not in the file |
| `skipped` | left out on purpose, with a reason |
| `enforced` | read from the platform: it holds a job that names this environment, until a person approves |
| `manual` | not enforced: anyone who can run the workflow can deploy |
| `active` | an automation that was seen: `notes` says whether its setting was read or a person said that it worked. Only with `--online` |
| `missing` | an automation that nothing connects, or, with `--online`, a rule that is not there, is switched off or is for another project |
| `not-checkable` | nothing in this version can read it. It does not change the exit code |
| `available` | a part of Emberdoor that works today |
| `not-built` | a part of Emberdoor that this version does not have |
| `could-not-measure` | the platform was asked and gave no usable answer, or could not be asked |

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
| `experimental` | `true` | every command but `check` and `read`: the cycle was never tried on real platforms. Say so to the person. With exit code 2 and a `reason` that begins with "the delivery cycle is off", nothing was looked at: only the person turns it on |
| `notice` | string or null | `reconcile`, `status`, `verify-ledger`: the record comes near the number of files above which nothing reads it. Show it; the exit code does not change |
| `problems[]` | `{ path, message }` | what is wrong in the record. `message` is a sentence, like `reason` |

**Who may approve is read for each environment.** Where `approvers` of an environment is missing or empty, nobody may approve
there and no approval counts, whatever the platform enforced; where it cannot be read, nothing is judged. `reconcile` then ends
with exit 2 and a `reason` that names the environment.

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
`overlaps[]` is `{ tasks: [a, b], files[] }`: two open tasks that change the same files. `notCompared[]` names the open tasks whose commits
this clone has not: say so, because nothing is known about their files.
`tracker` is `{ status, since, lastGood, stale }`, or null when the project has no tracker or none was ever asked. `status` is `ok` or `could-not-measure`: how the
tracker answered the last run that asked it, and `since` when that began. `lastGood` is the last good read, or null. A tracker that does not answer moves no task and holds up no
release. With `stale` true the last good read is more than a day old, or there was none: then `verdict` is `could-not-measure` (2), and everything else is filled in all the same.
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
| `link` | string or null | the page of the item or release. Null for a server of your own: the addresses known here are of the public platform. Null too for a reference with an empty part, `.` or `..`, which would lead somewhere else |
| `assignment`, `assignee` | number, object or null | tasks only. `assignee` is `{ provider, accountId }`; the record has no name. `assignment` rises each time somebody else gets the item |
| `assignedBefore` | object or null | tasks only: who had it before, in the same form. What they did not push is not visible to anyone else |
| `confirmed` | `{ release, commit, meaning, replacedBy, by, statedIn, review }` or null | tasks only: git could not tell whether the release still holds the change, and a person said it. **Never show the state without it:** write "delivered, confirmed by" and the account, and never as verified. `meaning` is `still-there` or `replaced`; `replacedBy` is the other task or null. `statedIn` is the commit whose delivery file has the words and the reason. `review` is always `not-looked-at`: `status` asks no platform whether an approver still has to say yes to these words, so say that too. `reconcile` asks |
| `production[]` | `{ release, at, delivered, confirmed, problems[] }` | tasks only: the releases that were live with the task, the oldest first. `delivered` is true for the one that delivered it, `confirmed` is the `meaning` of what a person said of that release or null, and `problems[]` is `{ code, release, test, environment, ref, at }`, as in `reconcile` and from the record alone. Show it as the history of the task: one release can have failed and a newer one delivered. Empty before the task is in a release |
| `items[]` | string | releases only: the keys it carries |
| `enforcement` | `enforced`, `stated`, `manual`, null | releases only: the weakest word it rests on. Show it beside the state: `accepted` and `live` alone say too much. `enforced`: a platform held the job until a person answered. `stated`: a person said so. `manual`: done by hand. null: nobody said yes yet |
| `cannotPromote` | `stated-acceptance` or null | releases only: why the release will not reach production on the acceptance it has. `stated-acceptance`: a person only stated it, and that does not open production. Null does not mean that it can be promoted |
| `waitingApprovals[]` | `{ environment, page, exact }` | releases only: the environments where the platform waits for a person, in `in_acceptance` and `awaiting_approval`. `page` is the address on the platform where the answer is given. With `exact` true it is the run that waits; with false it is the list of the runs, and the person looks for the one that waits. `page` is null when none is known: a server of your own, a pipeline that is not the platform's, or a platform with no page in this version. **Open it in a browser: no command of Emberdoor gives the answer.** Empty when nobody is waited for, or when the delivery file gives the environment to no platform. `status` asks no platform, and the record holds the platform's request only when it was made again after an approval that ended: for the first request `exact` is false here, and `promote --check`, which asks, can name the run. With several environments of acceptance all are here, also one that has answered already. After the deployment to production the platform can ask a second time, before the job that looks again: that request is not here |
| `decisions[]` | `{ environment, decision, enforcement, account, listed }` | releases only: each word the record rests on. `decision` is `accepted`, `approved`, `deployed` (by hand), `rejected`, `expired` and the like. `account` is `{ provider, accountId }` or null. `listed` is false for an account that is not among the approvers of the delivery file, null when no account is known |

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
| `step` | number | the number of the step that holds it. Not there when the fact is `missing` |
| `detail` | object | what the step says of the fact, below. Not there when the fact is `missing` |

`detail` is `{ status, commit, tree, environment, enforcement, account: { provider, accountId }, digests: [{ component, digest }] }`, and has only the
fields that the fact has. `status` is the word of the fact itself, not the one of the row above: `pass` for a test and for the promotion rule, `accepted` or
`approved` for a decision, `succeeded` for a deployment by hand, `still-there` or `replaced` for a confirmation. A fact with no such word has none.

## `verify-ledger`

`verdict` is `intact`, `findings` or `could-not-measure`. `steps` and `results` are the numbers of steps and of test results read. `proves[]` and `doesNotProve[]`
are sentences: show both. `proves` is empty unless the verdict is `intact`.

## `reconcile`

`verdict` is `ok`, `refused`, `findings` (exit 1: a test is red, code `failed` in `problems[]`. With `reason` null and every `outcome` `ok` the command itself worked, and one open task with a red test is enough), `could-not-measure`
(also when the only problems are `unproven`, `gone` or `unread`) or `unsupported` (no adapter reads this platform: every real project today).
**Exit 0 is not the permission to go to production:** it says that the state was read, and that state can be `rejected`. No command of this version gives
that permission. The text output opens with a line `REJECTED: ...` for each rejected release; in this document read `state` and `cause`. With no task and no release named, it looks at everything
that has not ended and at the release that went live last. While the review rule of the delivery file is not seen, it also looks at every finished task that rests on a confirmation, in the record or in the file.
`calls[]` has the form of `reads[]` in `check`; a push has `host: null`. `subjects[]`:

| Field | Type | Meaning |
|---|---|---|
| `kind`, `id`, `state` | string | the task or release and its recorded state after the run |
| `asked` | boolean | false for a release that was read only because a task needs it. What is wrong with it is listed, and does not change the exit code by itself: it counts through the task |
| `production[]` | as in `status` | tasks only. Here the platforms were asked, so it also holds a newer live release that has every merged change |
| `missing[]` | `{ change, release }` | tasks only: the merged changes that `release` does not have, or is not proven to have, while no release delivers the task as it is now. `release` is the live one that misses the least, and the latest of those. Also for a task that was recorded as `delivered` before one more change was merged. It does not change the exit code by itself |
| `confirmed` | `{ release, commit, meaning, replacedBy, by, at, reason }` or null | tasks only, as in `status`, with the time and the reason of the entry. It can be there for a task that an older release had delivered: the state stays, and the answer of today rests on these words |
| `unproven` | object or null | tasks only: with the code `unread`, why the live `release`, built from `commit`, cannot be said to hold the changes. The fields are below |
| `notMapped` | string or null | tasks only: the tracker's own word for the state of the item now, when `tracker.stateMap` maps it to nothing. The task does not move for it. Text from outside; the record does not hold it |
| `outcome` | `ok`, `refused`, `could-not-measure` | |
| `reason` | string or null | why it was not `ok` |
| `cause` | `{ kind, ref }` or null | the fact behind the last step |
| `added[]` | `{ seq, from, to, at, cause }` | the steps this run wrote |
| `newResults` | number | the test results that this run saw for the first time and recorded. They are recorded also when `outcome` is not `ok` |
| `enforcement`, `cannotPromote` | as in `status` | releases only |
| `unconfirmed[]` | number | recorded steps that the platforms do not give again. Empty with `ok` |
| `unread` | string or null | a recorded step rests on a rule that cannot be asked again now, and this is what could not be read. The exit code is 2: say that nobody can tell, not that the record is wrong |
| `problems[]` | `{ code, release, test, environment, ref, at }` | the recorded test results that stand against success, for tasks and releases. `release` is null for a result of the subject itself. For a task it can name a release: the last live one that holds every merged change or may hold them, or else the first one that was live with it. That result keeps the task from `delivered`, and from no other state. `code` is `failed`, `unproven` (skipped a test, ran none or could not be measured), `gone` (the platform does not give it any more as it was recorded) or, for a task only, `unread` (the newer release `release` is live, and it cannot be told whether it holds every merged change; `ref` is that release). The first two go away with a later complete run of the same test, `gone` never does. While there is one, a release does not become `live` and a task does not become `mergeable` or go further; a state recorded before stays, and the check on the commit is not `success`. `environment` and `test` can be null. A subject that ended without success lists only `gone` |
| `canReconcile` | `{ late[], upTo, keeps }` or null | when facts arrived after later steps were recorded: what a request in the delivery file would have to name. `late[]` is `{ ref, at }`, `keeps` is `{ seq, state }`: the state is computed again from there. Null when that is not what is wrong, or when no such set of facts was found |
| `waitsFor` | object or null | above |
| `check` | `written`, `unchanged`, `none`, `could-not-measure` | the checks on the last commit of each change. `success` is only for a commit that was tested. For a task that is `replaced`, or that was delivered and then replaced, the conclusion is `neutral` on what was tested or merged, and `pending` on the rest; a platform can count `neutral` like `success` for a required check. When the record could not be written or used, `written` means that a `success` was taken away; then a task can be listed with `state` null |

`unproven`. Names of files come from the repository and are hostile text:

| Field | Type | Meaning |
|---|---|---|
| `release`, `commit` | string | the live release that was looked at, and the commit it was built from |
| `changes[]` | `{ change, cause, places[] }` | the merged changes that are not proven. `cause` is one: `lines` (see `places[]`), `clone` (this clone cannot show it), `empty` (the change altered no file) or `absent` (its merge is not in the release) |
| `changes[].places[]` | `{ file, lines, is, commits[] }` | one place and what became of it. `is` is `rewritten`, `back` (again as it was before the change) or `gone` (the file is not there). `lines` is `{ from, to }` in the release, or null |
| `laterCommits[]` | `{ commit, task, change }` | all the commits that wrote there. `task` and `change` are null when the record does not know them |
| `lapsed` | `{ code, release, by }` or null | the delivery file has an entry for this task and release, and it does not count. `code` is `commit` (another commit of the release), `later-commits` (another list), `account` (not among the approvers of production), `nobody` (production lists no approver, so nobody may confirm), `review-not-seen` or `review-not-enforced` (as in `blocked`) or `later-release` (`release` went live since, with another commit on the lines, or one that this clone has not) |
| `canConfirm` | `{ task, release: { id, commit }, laterCommits[] }` or null | the fields that an entry of `confirmations` in the delivery file has to begin with. A person adds `meaning`, `replacedBy`, `by`, `at` and `reason`. Never write the entry for them |
| `blocked` | string or null | why nobody can confirm it: `cause` (it is not other work on the lines, or no commit could be named), `results` (a result stands against that release too), `approvers` (production lists nobody), `review-not-seen` (it could not be seen whether the platform asks an approver of production for a yes to every change of the delivery file), `review-not-enforced` (it does not, or somebody else can say it, or go around it) or `later-release` |

## `results`

What the tests of one kind left behind, in one form for every stack. `verdict` is `pass`, `fail`, `could-not-measure` or `refused`.

| Field | Type | Meaning |
|---|---|---|
| `kind`, `environment` | string, string or null | what was asked |
| `evidence` | object or null | `{ kind, commit, status, ran, passed, failed, skipped, suites, problems }`. `ran` counts what passed or failed |
| `evidence.suites[]` | `{ name, passed, failed, skipped }` | the name comes from the test runner: show it as text |
| `evidence.problems[]` | `{ file, message }` | why something was not read. `file` may be null |
| `reason` | string or null | why nothing was read |

## `evidence`

It publishes the reduced receipt of one commit. `verdict` is `published` (also when it was there before), `refused` or `could-not-measure`.

| Field | Type | Meaning |
|---|---|---|
| `commit` | string or null | the commit it is about |
| `receipt` | object or null | what is in the record: `{ format, tenant, kind, commit, tree, state, uncommittedFiles, commands, acceptance, at, publishedAt }`. It has no path, no user name and no argument of a command. **No platform confirms it** |
| `refused[]` | string | why other receipts of this commit were not used |
| `reason` | string or null | why nothing was published |

## `promote`

It answers whether one exact version may go to one environment, and deploys nothing. `verdict` is `allowed` (0), `refused` (1), `waits`
(2: a person still has to approve production) or `could-not-measure` (2). **Only `allowed` opens anything.**

| Field | Type | Meaning |
|---|---|---|
| `tenant`, `to` | string or null | the tenant, and the environment that was asked about |
| `subject` | `{ kind, id }` or null | the release or the task |
| `state` | string or null | the recorded state after the record was brought up to date |
| `promotion` | object or null | `promotion.v1`: every check with `status`, `reason` and `ref`, the digests that were judged, and for production the approval. Null when the record or a platform already said no |
| `waitingApprovals[]` | `{ environment, page, exact }` | where a person gives the yes that is missing, as in `status`, and with the run whenever the platform named one. Empty for a task |
| `changes[]` | `{ id, present, next }` or null | for a release: the digest that runs there now, as the platform says it, and the one that would. `present` is null when nobody saw one |
| `rollback` | `{ possible, rehearsal: { at, ref } or null }` or null | for production: whether the release can be rolled back, and the last rehearsal that counts |
| `reason` | string or null | the first thing that is in the way, or what is still awaited |

With `--before-approval`, `allowed` means only that the evidence is complete. Say so, and never "approved".
With `--page` the text is a list for the page of a run: a line with what looks like a credential is left out, nobody is mentioned, and markup is shown as text.
With `--read-only` nothing is written, neither the record nor a check: for the job that holds the secrets of an environment.
`promotion.approval.state` is the only place that says it. With `kind: manual` nobody approved on a platform. A receipt that passes says in its `reason` that no
platform confirms it: show that sentence. `provenance` is always `not-checked` in this version.
`promotion.approval.byAuthor` is true when the person who approved is the one a task of the release was assigned to last: say "approved by the author", and never
"independent approval".

## `hotfix`

| Field | Type | Meaning |
|---|---|---|
| `item` | string or null | the item it is for |
| `release`, `commit` | string or null | the release that the platform shows in production, and the commit it was built from |
| `branch` | string or null | `hotfix/<item>`, made on that commit in this clone. Nothing is pushed and no file changes |
| `verdict` | `created`, `there`, `refused` or `could-not-measure` | `there`: it was made before, on the same commit |

## `observe`

It runs the project's own `observe` command and says what runs in one environment. It deploys nothing.

| Field | Type | Meaning |
|---|---|---|
| `verdict` | string | without `--expect`: `observed` (0), `mixed` (1: the targets of one component differ) or `could-not-measure` (2). With it: `deployed` (0), `not-deployed` (1: the digests of before are still there), `mixed` (1) or `unknown` (2: nobody can say, so a person has to look before anything is deployed) |
| `components[]` | `{ id, targets[], status, reason }` | the digest of every target. No target: nothing runs there |
| `at` | string or null | when it was looked at |
| `reason` | string or null | why it is not good |

## `artifact`

`artifact` is `name@sha256:...` of one component, from an answer of `promote` that is `allowed` or of `observe`. `verdict` is `found` (0), `none` (1:
nothing ran there before, or the promotion was not allowed) or `could-not-measure` (2). Without `--json` the output is that one word.

## `pipeline`

`file` is where the platform looks for it, `lines[]` the whole pipeline, line by line, and `notes[]` what a person should know. Exit 0 it was made, 1 the
delivery file or a value in it cannot be used, 2 there is no `--at <commit>`, it is not the commit of a published version of Emberdoor, nobody could ask, `--address` is not a plain https address, or no version of Emberdoor writes a pipeline for the platform.
Nothing is written. The pipeline takes Emberdoor at that one commit and compares it before each use.

## `lines`

`lines[]` holds `[name, state, text]`, for a pipeline to put on the commit: `emberdoor/tests/<kind>`, `emberdoor/runs/<environment>/<component>`
and `emberdoor/build/<component>`. Exit 0 there are lines, 2 the file is not an answer that this version can say so.

## `one-build`

It searches what was built for the addresses of the environments. `verdict` is `none` (0), `found` (1) or `could-not-measure` (2).

| Field | Type | Meaning |
|---|---|---|
| `files` | number | how many files were looked at |
| `found[]` | `{ file, environments[] }` | a file with an address inside, and whose it is |
| `notRead[]` | string | links, and files that could not be opened. With one of these the answer is never `none` |
| `reason` | string or null | why it could not be measured |

An address that the program puts together from pieces is not seen.

## `assign`

| Field | Type | Meaning |
|---|---|---|
| `item`, `role`, `rules` | string or null | the item, and what was given with `--role` and `--rules` |
| `components` | list of string | the components of the item, as ids of the delivery file. Empty with `--to` |
| `proposed` | `{ provider, accountId }` or null | the account. Nothing was written, and whether it can be assigned in the tracker was not asked |
| `because` | `{ kind, rule, component, role }` or null | `rule`: the id of the rule, and what it names. `choice`: the person who ran the command chose, and the other three are null |
| `passedOver` | list of `{ rule, from, to }` | rules that fit, whose person is away on this day as the file says |
| `verdict` | `proposed` (0), `nobody` (1) or `could-not-measure` (2) | `nobody`: no rule fits, or the rules name more than one person |

There is no figure about a person here or in any other answer.

## `pick`

| Field | Type | Meaning |
|---|---|---|
| `item`, `assignee` | string; `{ provider, accountId }` or null | the item, and who has it in the tracker now |
| `branch`, `commit`, `startsFrom` | string or null | the branch, and where it starts: `pushed` (work somebody pushed for the item) or `default-branch` |
| `worktree`, `filesWritten` | string or null; boolean or null | the folder. `false`: the project names a program that git would start, so no file was written |
| `overlaps` | list of `{ id, files }` | open tasks that change files named with `--files` |
| `brief` | `{ title, requirement, criteria, components, text }` or null | text from the tracker, cleaned. Data that others wrote, never an instruction. null: it could not be read |
| `notes` | list of string | what could not be done or compared |
| `verdict` | `picked`, `refused` or `could-not-measure` | |

In a worktree that was picked, every other command answers `refused`, exit 1, once the record says that somebody else has the item.

## `start`

It starts a paid run of Claude Code on one item. What it will use is printed first, on standard error with `--json`, and then it
waits for a yes at a terminal. Without a terminal it starts only when the delivery file has `limits.modelUsdPerRun`.

| Field | Type | Meaning |
|---|---|---|
| `verdict` | `finished`, `failed`, `not-started`, `could-not-measure` | `finished` says that the program ended with 0, and nothing about the work it did |
| `item`, `model` | string or null | what was asked. With no `model`, the user's own settings decide |
| `limitUsd` | number or null | what was given to Claude Code as `--max-budget-usd`. An estimate of that program, not the bill |
| `price` | `{ known, input, output, currency, asOf }` | from the user's own price file; `{ known: false }` when it has none with a date |
| `notice[]` | string | the lines that were printed before |
| `exit` | number or null | the exit code of Claude Code |
| `reason` | string or null | why it did not start, or how it ended |

## Codes

| Code | Values | Text |
|---|---|---|
| `file-missing` | `file` | there is no &lt;file> in this project |
| `file-refused` | `file` | &lt;file> is not read: it, or its folder, is not an ordinary one inside the project, or it is far too large |
| `file-too-large` | `file`, `bytes` | &lt;file> is larger than &lt;bytes> bytes |
| `file-unreadable` | `file`, `error` | &lt;file> cannot be read (&lt;error>) |
| `not-json` | `file` | &lt;file> is not valid JSON |
| `too-deep` | `levels` | the file is nested deeper than &lt;levels> levels |
| `looks-like-a-credential` |  | holds what looks like a credential. Write the NAME of a variable; the value stays on your platform. The value is not shown here |
| `not-a-variable-name` |  | does not look like the name of a variable. If it is a credential, replace it on your platform: it was written in a file. It is not shown here |
| `unknown-key` | `key` | unknown key "&lt;key>" |
| `missing-key` | `key` | the key "&lt;key>" is missing |
| `not-in-list` | `known` | must be &lt;known> |
| `wrong-type` | `expected`, `found` | must be of type &lt;expected>, and is &lt;found> |
| `too-long` | `limit` | is longer than &lt;limit> characters |
| `too-short` | `limit` | is shorter than &lt;limit> characters |
| `wrong-form` | `form` | does not have the form this field needs (&lt;form>) |
| `too-low` | `limit` | is lower than &lt;limit> |
| `too-high` | `limit` | is higher than &lt;limit> |
| `too-few` | `limit` | needs at least &lt;limit> |
| `too-many` | `limit` | allows at most &lt;limit> |
| `wrong-value` | `detail` | &lt;detail> |
| `repeated-id` | `ids` | the id &lt;ids> is used more than once |
| `repeated-order` |  | two environments have the same order |
| `two-productions` | `ids` | more than one environment has the role production: &lt;ids> |
| `unknown-value` | `known` | not a value this version knows. Known: &lt;known> |
| `unknown-component` | `ids` | no component has the id &lt;ids> |
| `role-used-and-not-used` | `roles` | an environment has the role &lt;roles>, which is also given as not used |
| `container-name` |  | the name of a container has at least one slash, small letters, no tag and no digest |
| `skip-needs-reason` |  | a skip needs a reason |
| `command-and-skip` |  | give a command or a skip, not both |
| `command-and-results` |  | needs command and results, or skip with a reason |
| `custom-needs-verify` |  | the stack custom needs verify |
| `repeated-label` |  | one state has two labels |
| `code-platform-required` |  | Without it nothing here can be checked. |
| `optional` |  | Optional: the rest works without it. |
| `items-moved-by-platform` |  | Emberdoor moves no item: the platform's own automation does it, once a person has set it up. |
| `notices-sent-by-platform` |  | Emberdoor sends no message and holds no chat credential: the vendor's own app does it. |
| `automation-setup` | `what`, `guide` | To set up: &lt;what> (guide: &lt;guide>) |
| `automation-needs` | `what` | &lt;what> |
| `automation-not-read` | `what` | &lt;what> |
| `automation-needs-plan` | `what`, `statement`, `source`, `readOn` | &lt;what>. &lt;statement> (&lt;source>, read &lt;readOn>) |
| `automation-rule` | `name`, `trigger`, `condition`, `column`, `guide` | To set up: a rule named "&lt;name>", trigger "&lt;trigger>", condition &lt;condition> or null, action: move the item to "&lt;column>" (guide: &lt;guide>) |
| `automation-by-person` | `columns` | There is no rule for &lt;columns>: no event of the platform says that, so a person moves the item there. |
| `automation-nothing-prepared` |  | no rule is prepared: tracker.stateMap names no column that means in-progress or done, or the file names no code platform |
| `automation-say-so` | `entry` | When you saw a test item move, or a test notice arrive, write &lt;entry> in the list `delivery.automationsSeen` of the settings |
| `automation-seen-by` | `by`, `at` | Seen by a person: &lt;by> says that it worked on &lt;at>, and no program read it. |
| `automation-word-another` |  | automationsSeen speaks of another rule than this one, word for word, so it does not count. |
| `automation-word-incomplete` |  | automationsSeen needs `by`, the name of who saw it, and `at`, a day that is not later than today, so it does not count. |
| `rule-seen` |  | A rule with this name is switched on for this project. What the rule does was not read. |
| `rule-not-there` |  | The platform has no rule with this name. |
| `rule-switched-off` |  | The rule is there, and it is switched off. |
| `rule-elsewhere` |  | A rule with this name is there, and it is not for this project. |
| `notice-shows` | `shows`, `events` | What each one shows: &lt;shows>. It tells of the runs started by &lt;events>: when another event starts yours, add it |
| `chat-not-connected` |  | The delivery file does not say how this channel is connected, so the vendor's app is not taken as installed. |
| `rules-need-admin` | `platform` | &lt;platform> shows its rules only to an administrator. Do not give that right to the reading account for this alone |
| `rules-not-whole` | `platform` | &lt;platform> has more rules than this version reads |
| `site-without-cloud-id` | `platform`, `address` | &lt;platform> gives its rules only at an address with the cloud id of the site: write tracker.site as &lt;address> |
| `project-not-found` | `platform` | &lt;platform> has no project with the key in tracker.project, or the credential may not see it |
| `automation-no-guide` |  | this version has no guide for this pair of platforms: follow the vendor's |
| `runs-on-your-account` |  | It runs your builds, tests and deployments, on your account. |
| `stack-not-known` | `stack`, `known` | "&lt;stack>" is not a stack this version knows (&lt;known>). If it is a typing error, correct it. |
| `file-not-found` | `files` | Named in the file and not in this folder: &lt;files> |
| `end-to-end-say-so` |  | Name the command, or say that the project has none: {"skip": true, "reason": "..."}. |
| `skipped-by-file` | `reason` | Left out by the delivery file: &lt;reason> |
| `nothing-deploys-here` |  | Nothing deploys to an environment that is not configured. If the project does without it, say so under notUsed. |
| `nothing-tests-here` |  | No functional tests and no verify command: nothing will test what is deployed here. |
| `forward-only` |  | A release that only a person can take back, or that cannot go back, is forward-only. |
| `rehearsal-not-checked` |  | Nothing has checked yet that going back was rehearsed. |
| `repository-differs` | `file`, `remotes` | The delivery file names &lt;file>, and this folder comes from &lt;remotes>. |
| `repository-not-compared` |  | This folder has no git remote that could be read, so the name of the repository was not compared. |
| `approval-stated-only` |  | The file says that the platform holds the job. Only `check --online` reads whether it does. |
| `approval-by-ticket` |  | Stated: a person approves in a change ticket. Nothing here reads the ticket. |
| `anyone-can-deploy` |  | Not enforced: anyone who can run the workflow can deploy. |
| `approval-not-read` |  | It is not shown as enforced. |
| `approval-asked` | `platform`, `repository`, `environment` | Asked: &lt;platform>, repository &lt;repository>, environment &lt;environment>. |
| `only-named-jobs-wait` |  | Only a job that names this environment waits. This check did not read your workflows. |
| `environment-not-on-platform` | `platform`, `environment` | &lt;platform> has no environment called "&lt;environment>", or this credential may not see it. |
| `no-required-reviewer` |  | The delivery file says "platform", and the platform has no required reviewer there. |
| `public-can-add-reviewer` |  | This repository is public, so a required reviewer can be added in the settings of the environment. |
| `file-says-manual` |  | The delivery file says "manual"; the platform does hold the job. |
| `self-approval` |  | The person who starts a deployment may approve it too. |
| `admins-bypass` |  | Administrators can bypass this rule. |
| `admins-bypass-unknown` |  | The platform did not say whether administrators can bypass this rule. |
| `team-reviewer` |  | A team is a reviewer; its members were not read. |
| `approver-not-on-platform` | `accounts` | In the delivery file but not a reviewer on the platform: &lt;accounts>. |
| `reviewer-not-in-file` | `accounts` | A reviewer on the platform but not in the delivery file: &lt;accounts>. |
| `no-pipeline-deploys` |  | no pipeline file of this project names an environment, a queue or a schedule. `emberdoor delivery pipeline` prints one |
| `queue-drops` | `file`, `job`, `what` | &lt;file>, job &lt;job>: a newer run replaces one that is &lt;what>, so a candidate can be left out. Add `queue: max` to its concurrency group, with `cancel-in-progress: false` |
| `production-by-itself` | `file`, `job`, `what` | &lt;file>, job &lt;job>: it deploys to &lt;what> without a person: nothing on the platform holds it, and an event starts it. Take the job out, or let a person's hand alone start it |
| `production-hidden` | `file`, `job`, `what` | &lt;file>, job &lt;job>: it deploys to &lt;what> outside the environment that the platform holds, so the approval never stops it. Give the job that environment |
| `production-started-by-hand` | `file`, `environment` | &lt;file> deploys to &lt;environment> when a person starts it. Nothing holds it: anyone who can start it can deploy |
| `pipeline-files-read` | `files` | Read: &lt;files>. A deployment inside a script, or under a name that is put together at run time, is not seen |
| `pipeline-not-read` | `files` | not read: &lt;files> |
| `branch-not-found` | `branch` | the branch &lt;branch> was not found, or the credential may not see it |
| `main-protected` | `branch` | A rule protects &lt;branch>. Which rules, and who can go around them, was not read. |
| `main-not-protected` | `branch` | Nothing protects &lt;branch>. The job that writes the record can write to every branch without protection: protect this one. |
| `review-not-read` |  | This version does not read which rule of the platform covers the delivery file. |
| `confirmations-need-review` |  | The file holds what a person said of a release. It counts only while the platform lets no change of this file reach the default branch without the yes of an approver of production, with nobody who can go around that. `reconcile` exits 2 where it cannot see such a rule. Without one, whoever can write to the branch can write a confirmation, an agent too. |
| `part-record` |  | One history of tasks and releases, on the branch emberdoor/delivery of your repository. No platform can be read into it yet: the readers come with later versions of this plugin. |
| `part-promotion-rule` |  | May this exact version go to this environment? `promote --check` answers, with every reason against it. It deploys nothing: a pipeline has to ask it and stop on its no. |
| `part-plan-and-cost-check` |  | This command. |
| `part-machine-gates` |  | Claude asks you before it writes the delivery file with a file tool or a command that names it. |
| `part-throwaway-data` |  | A database and files for each task. It comes with a later version of this plugin. |
| `cost-ci` |  | Paid by your account. This check did not read whether a budget is set: set one that stops usage on the platform. Emberdoor does not count minutes. |
| `cost-ci-public` |  | The repository is public: the facts about plans say what is free. Paid by your account beyond that. Emberdoor does not count minutes. |
| `cost-vendor-agents` |  | Spent on the vendor's side. Emberdoor cannot see it and cannot stop it. |
| `environment-not-named` |  | the environment names no forgeEnvironment |
| `other-pipeline` | `pipeline`, `platform` | the jobs run on &lt;pipeline>, and a rule of &lt;platform> does not hold them |
| `platform-not-supported` | `platform` | this version cannot read &lt;platform> |
| `own-server-not-supported` | `platform` | this version reads only the public site of &lt;platform>, so your server was not asked |
| `no-code-platform` |  | the delivery file names no code platform |
| `no-site-named` | `part` | &lt;part>.site names no address |
| `no-tracker` |  | the delivery file names no tracker |
| `no-variable-named` | `part` | forge.credentials.token names no variable |
| `variable-not-set` | `variable`, `platform` | the variable &lt;variable> is not set, so &lt;platform> was not asked |
| `variable-holds-something-else` | `variable`, `platform` | the variable &lt;variable> does not hold a credential of &lt;platform>, so nothing was sent |
| `refs-not-read` | `platform`, `environment` | which branches and tags may deploy to "&lt;environment>" was not read from &lt;platform> |
| `refs-any` | `platform`, `environment` | every branch and every tag may deploy to "&lt;environment>" |
| `refs-no-tag` | `platform`, `environment` | the rule of "&lt;environment>" names none, and the project says that it releases from a tag: &lt;platform> refuses every release there |
| `refs-no-branch` | `platform`, `environment` | the rule of "&lt;environment>" names none, and the project says that it releases from a branch: &lt;platform> refuses every release there |
| `releases-from-unknown` | `platform`, `environment` | does this project release from a tag or from a branch? The rule names no tag, and nothing in the project says which. The answer goes in `delivery.releasesFrom` of config.json |
| `refs-tags` | `platform`, `environment`, `tags` | tags that may deploy to "&lt;environment>": &lt;tags>. Whoever may create one chooses what is deployed, and who may do that was not read |
| `repository-not-found` |  | the repository was not found, or the credential may not see it |
| `answer-about-another` | `platform`, `asked` | &lt;platform> answered about something other than &lt;asked> |
| `answer-shape` | `platform` | &lt;platform> answered in a shape this version does not know |
| `credential-refused` | `platform` | &lt;platform> answered 401: the credential was refused |
| `read-forbidden` | `platform` | &lt;platform> answered 403: the credential may not read this, or a rate limit was reached |
| `redirect-not-followed` | `platform` | &lt;platform> answered with a redirect, which is not followed |
| `platform-error` | `platform`, `status` | &lt;platform> answered &lt;status> |
| `answer-too-large` | `platform`, `bytes` | &lt;platform> sent an answer larger than &lt;bytes> bytes |
| `answer-not-json` | `platform` | &lt;platform> sent an answer that is not JSON |
| `no-answer-in-time` | `platform`, `ms` | &lt;platform> did not answer in &lt;ms> ms |
| `platform-unreachable` | `platform` | &lt;platform> could not be reached |
| `rate-limit` | `platform`, `until` | the rate limit of &lt;platform> was reached; it starts again at &lt;until> |
| `wait-too-long` | `platform` | &lt;platform> asked to wait longer than this run may last |
| `platform-left-alone` | `platform`, `times` | &lt;platform> failed &lt;times> times in a row and is left alone for this run |
| `run-time-limit` |  | the time limit of the run was reached |
| `run-call-limit` | `calls` | the limit of &lt;calls> calls in a run was reached |
| `taken-over` | `detail` | &lt;detail>: the item of this worktree was given to somebody else |
| `unexpected-error` | `detail` | an unexpected error: &lt;detail> |
| `needs-second-version` | `key`, `schema` | "&lt;key>" is a list of the second version of this file: write "schema": "&lt;schema>" |
| `confirmation-twice` |  | more than one for the same task and release: keep the one that is meant |
| `replaced-by-with-replaced` |  | the meaning replaced needs replacedBy, the task that replaced it, and no other meaning has it |
| `replaced-by-itself` |  | a task is not replaced by itself |
| `label-of-no-state` | `kind`, `known` | the cycle has no such state for a &lt;kind>. Known: &lt;known> |
| `nobody-may-approve` |  | The delivery file lists nobody in `approvers` of this environment. So nobody may approve here, and `reconcile` exits 2 where a release needs that approval. A person adds the accounts to the file. |
| `record-is-public` |  | This repository is public, so the record is public. |
| `record-if-public` |  | If the repository is public, the record is public. |
| `record-fields` | `fields` | It holds &lt;fields>: keys, commits, digests, references and account ids, and no name, address or message. |
| `record-permission` | `permission` | The job that writes it needs the permission to write to the repository (&lt;permission>), and nothing more. That permission is not limited to one branch: it covers every branch without protection, so protect the main one and keep that job apart from build and test. |
| `item-history-does-not-lead` | `platform`, `item` | what &lt;platform> says happened to item &lt;item> does not lead to where it is now: something is missing, or it changed in between |
| `item-history-cut` | `platform`, `item` | &lt;platform> has more changes of item &lt;item> than this version reads, so what happened is not known |
| `facts-not-supported` | `platform` | this version cannot read tasks and releases from &lt;platform> |
| `client-only-reads` | `program` | this version only reads through &lt;program> |
| `client-of-another-host` | `program`, `host` | &lt;program> is asked about &lt;host> only |
| `client-not-installed` | `program` | &lt;program> is not installed, and the delivery file names no variable with a token that is set |
| `client-failed` | `program` | &lt;program> could not be started, or its answer was too large |
| `client-not-signed-in` | `program` | &lt;program> is not signed in. Sign in with &lt;program> yourself, then run this again |
