# The JSON of `emberdoor delivery check`

For programs that read this command, such as a desktop application. The text output is drawn from the
same object, so the two always agree. `format` is raised when a field changes its meaning or goes away;
a new field does not raise it. Ignore what you do not know.

## Rules

- With `--json`, standard output holds one JSON document and nothing else. A wrong argument prints the
  usage on standard error and no JSON.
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
| `id` | string | `tracker`, `chat:<provider>` (`chat` when there is none), `automation:tracker`, `automation:chat:<provider>`, `forge`, `ci`, `component:<id>`, `end-to-end`, `environment:<id>`, `approval:<id>`, `rollback:<id>`, or a part of Emberdoor. For an environment that is not there, `<id>` is its role. A second chat of the same vendor ends in `:2` |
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
| `missing` | an automation that nothing connects |
| `not-checkable` | nothing in this version can read it. It does not change the exit code |
| `available` | a part of Emberdoor that works today |
| `not-built` | a part of Emberdoor that this version does not have |
| `could-not-measure` | the platform was asked and gave no usable answer, or could not be asked |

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
| `part-record` |  | One history of tasks and releases. It comes with a later version of this plugin. |
| `part-promotion-rule` |  | May this exact version go to this environment? It comes with a later version of this plugin: today nothing refuses a build that was not tested. |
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
| `no-variable-named` |  | forge.credentials.token names no variable |
| `variable-not-set` | `variable`, `platform` | the variable &lt;variable> is not set, so &lt;platform> was not asked |
| `variable-holds-something-else` | `variable`, `platform` | the variable &lt;variable> does not hold a credential of &lt;platform>, so nothing was sent |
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
| `unexpected-error` | `detail` | an unexpected error: &lt;detail> |
