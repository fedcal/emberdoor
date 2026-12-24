# The JSON of `foundry delivery`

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
| `planFacts[]` | `{ id, statement, source, readOn }` | what a vendor's plan offers, where that was read and when |
| `reads[]` | `{ operation, host, method, path, attempts, outcome }` | every call that was made. Empty offline |

A capability:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | `tracker`, `chat`, `forge`, `ci`, `component:<id>`, `end-to-end`, `environment:<id>`, `approval:<id>`, `rollback:<id>`, or a part of Foundry. For an environment that is not there, `<id>` is its role |
| `role` | string | only on what belongs to an environment |
| `state` | string | below |
| `finding` | boolean | the reason for exit 1 |
| `doneBy` | `{ kind, name }` | `platform`, `person`, `foundry` or `nobody` |
| `missing[]` | string | keys of the tenant file |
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
| `available` | a part of Foundry that works today |
| `not-built` | a part of Foundry that this version does not have |
| `could-not-measure` | the platform was asked and gave no usable answer, or cannot be asked |
