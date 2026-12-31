# Pack format (`pack.v4`)

> **Automated technical assessment. Not legal advice.** A pack is a machine-readable checklist
> written by engineers. It is not a statement of law, tax or a standard's text, it is not
> exhaustive, and nothing in it replaces a qualified professional.

`pack.v4` is [`pack.v2`](./PACK-FORMAT.v2.md) plus the trace of a re-read. Everything in that page holds, with
`"schema": "pack.v4"`. The five packs of this plugin use it since M30. `pack.v1`, `pack.v2` and `pack.v3` are published,
unchanged and still loaded; the schema is `schemas/pack.v4.schema.json` of the `emberdoor-core` plugin. The number skips
`pack.v3` because that one is for packs with no legal text.

## What it adds

| Where | Field | Rule |
|---|---|---|
| a control | `checkedOn` | the day this control was last read against `source`, `YYYY-MM-DD` |
| a control | `source` | the address of the official text it was read against, for an EU act the Cellar address of its CELEX number |
| a source of the pack | `note` | what was read there, for which control, and what was not |
| a source of the pack | `checkedOn: null` | nobody has opened the page. `note` must then say why it is listed |

- `checkedOn` and `source` go together. One without the other rejects the pack.
- Both are left out when nobody has read the text. A control with no `checkedOn` is **not dated**, and a report says so:
  never fill the day from the day the pack was written.
- A control with `unverifiedCitation: true` carries neither, unless one of the texts it rests on was read. Then the day and the
  address are those of that text, the flag stays, and the `note` of the source says what was not read. In `eu`, the control on
  EN 301 549 has the day of the decision that names the standard; its clauses were not read.
- `checkedOn` is a day of reading by software or by a person. It is not a review by a lawyer: that is `lastReviewed` of the
  pack, which stays `null` until a qualified person does it.

## How the values of the migration were set

- `checkedOn` and `source` were copied from the source whose `note` already named the control. Where no note did, the
  control has none.
- `normative` is `requirement` in the jurisdiction packs and `control` in `global-baseline`, which holds no law.
- `repoObservable` follows the hints: `full` when every hint starts with `code:`, `cmd:` or `config:`, `none` when every
  hint is `ask:`, `partial` otherwise. It is a rule of thumb, not a judgement made control by control.
- `global-baseline` keeps the kind `jurisdiction` it had under `pack.v1`. A `standard` pack asks for `std-` ids, and ids are
  never renamed.
