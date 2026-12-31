---
title: Registers
description: Keep a list that matters, such as debts, rights or deadlines, and check it with one command. The file format, the field types, the rules and the results.
sidebar:
  order: 9
last_reviewed: "2026-12-24"
---

A register is a list your project keeps: what falls due, which shortcuts you took, who allowed you to
use a picture. A department describes the register as data, and one engine in `emberdoor-core` checks the
rows you write. This page is for people who keep a register and for authors who add one.

## Keep a register

```bash
emberdoor register list                 # what the enabled plugins describe, and what this project keeps
emberdoor register show obligations     # its fields and rules in plain words
emberdoor register example obligations  # a starting file
emberdoor register check obligations    # check it
emberdoor register check                # check every register this project keeps
```

Save the example as `.emberdoor/registers/obligations.json`, then replace every example row with your own:

```json
{
  "register": "obligations",
  "rows": [
    {
      "id": "domain-2027",
      "obligation": "Renew the domain example.com",
      "department": "emberdoor-ops",
      "period": "2027",
      "due": "2027-03-01",
      "source": { "title": "Registrar page", "url": "https://example.com/renewals", "checkedOn": "2026-12-24" },
      "owner": "Ada Example",
      "state": "open"
    }
  ]
}
```

With no rows, say why, or the check answers that it measured nothing:
`"rows": [], "emptyBecause": "we looked on 2026-12-24 and found none"`.

### Use a spreadsheet

`emberdoor register example obligations --csv` prints a header. Save the sheet as
`.emberdoor/registers/obligations.csv`; keep either the CSV or the JSON, never both. An empty cell is an
absent value, items of a list are separated by `;`, and the parts of a source are columns such as
`source.url`. A sheet that separates cells with `;` and writes `3,5` is read as it is; there, a number with a
point, such as `1.500`, is a finding, because it can mean two things. Save the sheet as UTF-8. Dates are
always `2027-03-01`.

### Files that name people

Many registers name people: an owner, a reviewer, whoever decided. Keep those files, and the answers in
`.emberdoor/decisions.jsonl`, out of git unless you decide otherwise. Emberdoor never edits your ignore file.
Add the lines yourself:

```text title=".gitignore"
.emberdoor/registers/
.emberdoor/decisions.jsonl
```

A file git already tracks stays tracked until you remove it from the index.

## The three results

| Exit | Meaning | What to do |
|---|---|---|
| `0` | the rows keep every rule | read the closing sentence: it says what this does not prove |
| `1` | findings, each with file, line, row, field and reason | fix the row, or accept that it is true and act on it |
| `2` | could not measure: no file, no rows, an unreadable file, a limit nobody chose, another register is missing or empty without a reason, a glob that matches nothing, one id that several plugins describe | supply what is missing; this is not a pass |

`1` wins over `2`, and what could not be measured is still printed. With no id, `check` also answers `2` for every file in
`.emberdoor/registers` it cannot read as a register, such as `Obligations.json`, a workbook or a subfolder, and
names it. A finding looks like this:

```text
.emberdoor/registers/obligations.json:4  domain-2027  due  past-due: 2027-03-01, 1 day ago. The date has passed and nothing shows it was done.
```

| Option of `check` | Effect |
|---|---|
| `--on YYYY-MM-DD` | judge the dates as if it were that day; the result says so |
| `--file <path>` | read the rows from somewhere else |
| `--json` | print the result for a program |
| `--plugins-dir <dir>` | read the descriptions from a source tree |

Some registers need a limit only you can choose, such as how many hours an alert may stay open. Emberdoor
has no default for it: the check answers `2`, asks the question and names the key to set in
`.emberdoor/config.json`.

## Add a register to a plugin

Write `plugins/<plugin>/registers/<id>.json`. No code is needed. The id is unique across plugins.

```json
{
  "format": "register.1",
  "id": "tech-debt",
  "title": "Technical debt register",
  "purpose": "Which shortcuts did we take, what does each cost, and when do we look at it again?",
  "boundary": "A clean check says every entry has evidence and a date in the future. It does not say the list is complete.",
  "requirements": ["REQ-CONS-TECH-002"],
  "fields": {
    "item": { "type": "text", "about": "The shortcut, in one sentence.", "required": true },
    "evidence": { "type": "evidence", "about": "The file that shows it, or a command and its output.", "required": true },
    "state": { "type": "choice", "about": "Where it stands.", "required": true, "values": ["open", "accepted", "repaid"] },
    "reviewBy": { "type": "date", "about": "The day you will look at it again.", "required": true }
  },
  "rules": [
    {
      "id": "review-overdue", "kind": "due", "field": "reviewBy", "when": { "state": { "not": "repaid" } },
      "why": "The day you set to look at this again has passed."
    }
  ],
  "example": [
    { "id": "debt-1", "item": "Orders are retried by hand", "evidence": "src/orders/retry.js", "state": "open", "reviewBy": "2099-01-31" }
  ]
}
```

| Key | What it holds |
|---|---|
| `purpose`, `boundary` | the question the register answers, and what a clean check does not say |
| `requirements` | ids from `docs/requirements/` |
| `regulated` | optional: [reserved acts](/en/how-to/answer-what-waits/#documents-a-professional-must-read) the register touches; their notice is printed with every result |
| `settings` | optional: a limit the user must choose, as `{ "key": "security.maxOpenHours", "type": "number", "ask": "How long may it stay open?" }`; the key is also declared in the plugin's `data/config-keys.json` |
| `example`, `exampleOn` | rows that keep every rule, checked by the tests; `exampleOn` is the day to judge them on, needed when a rule measures age |

### Fields

`id` (required, unique) and `notes` exist in every register and are not declared. A column nobody
declared is a finding.

| `type` | Value | Extra keys |
|---|---|---|
| `text` | text; with a `pattern`, at most 200 characters | `pattern`: the whole value must match; at most 200 characters |
| `number` | a number | `min`, `max`, `whole` |
| `boolean` | `true` or `false` | |
| `date` | a real day, `YYYY-MM-DD` | `notFuture` |
| `time` | a date and time with a zone | `notFuture` |
| `choice` | one of `values`; words that read as a ruling, such as "compliant" or "approved", are refused | `values` |
| `person` | the name of a human; the name of an installed agent or of a well-known model is a finding | |
| `path` | a file or folder inside the project that exists | `file`: `true` asks for a readable file that is not empty |
| `link` | a web address | |
| `evidence` | a path, a link, `{ "path", "sha256" }` (a finding when the file has changed), or `{ "command", "output", "on" }` | |
| `source` | `{ "title", "url" or "path", "checkedOn", "expires" }`; a source with no date, or past its date, is a finding | |
| `ref` | the id of a row in another register, or in this one | `to` |
| `list` | several of one thing | `of`, `min`, `max` |

### Conditions

`when` is an object, and all its entries must hold: `{ "state": "open" }`, `{ "state": ["open", "late"] }`,
`{ "state": { "not": "closed" } }`, `{ "evidence": { "filled": false } }`, `{ "expires": { "past": true } }`.
Today is not past. A value must be one the field can hold; a list, an evidence or a source can only be asked
whether it is filled.

### Rules

| `kind` | Keys | A finding when |
|---|---|---|
| `need` | `when`, `fields` | a matching row leaves one of the fields empty |
| `forbid` | `when`, `permission` | a row matches |
| `due` | `field`, `when`, `permission`, `within` | the date is before today. With `within` (a number of days, a setting or a number field) instead: the date comes in that many days, today included |
| `age` | `field`, `max`, `unit`, `when` | the row is older than the limit in `days` or `hours` |
| `compare` | `field`, `is`, `than`, `when` | the comparison does not hold; `<`, `<=`, `>` and `>=` need numbers or dates on both sides. Two `path` fields are equal when they lead to the same file or to files with the same bytes |
| `unique` | `fields`, `when` | two rows carry the same values |
| `agree` | `by`, `fields`, `when` | rows about the same thing say different things |
| `count` | `by`, `when`, `min`, `max` | too few or too many rows match, in the file or in a group |
| `total` | `field`, `by`, `is`, `than`, `when` | the sum does not hold |
| `covered` | `register`, `field`, `when` | a row of the other register is named by no row here |
| `files` | `match`, `field` | a file that matches the globs is named by no row; a row may name a folder. Every glob must match something |

Every rule has an `id`, printed as the reason, and a `why`, the sentence the person reads. A limit is a
value, or `{ "setting": "name" }`; `than` also takes `{ "field": "name" }`. `"permission": true` says that the
date ends something a person allowed: once that day has passed, `--on` with an earlier day does not bring it
back. A rule that could never fire is
refused when the description loads, and `emberdoor register list` says why.

## Limits

- The check reads what you wrote. It cannot know what you left out, and it says so after every result.
- It does not read git history, cloud plans or logs, compare the order of rows, or add up two registers.
- It never writes a register, and it sends nothing anywhere.
