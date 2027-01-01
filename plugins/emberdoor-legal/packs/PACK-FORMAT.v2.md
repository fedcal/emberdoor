# Pack format (`pack.v2`)

> **Automated technical assessment. Not legal advice.** A pack is a machine-readable checklist
> written by engineers. It is not a statement of law, tax or a standard's text, it is not
> exhaustive, and nothing in it replaces a qualified professional.

`pack.v2` sits beside `pack.v1` ([`PACK-FORMAT.md`](./PACK-FORMAT.md)), which is frozen and still
loads (ADR-0003). The files named here belong to the `emberdoor-core`
plugin. The JSON Schema is `schemas/pack.v2.schema.json`; the rules the schema subset cannot express
are in `lib/pack-rules.mjs` (`packProblems()`). Packs are read by the kernel loader, `lib/packs.mjs`, from the `packs/`
directory of **every enabled plugin**, so `emberdoor-legal`, `emberdoor-accounting` and
`emberdoor-standards` can each ship packs with no cross-plugin dependency. Agents read them with
`emberdoor packs list|show|check`.

The packs of this plugin use `pack.v4`, which adds the day and the text of a re-read:
[`PACK-FORMAT.v4.md`](./PACK-FORMAT.v4.md).

## 1. File shape

```json
{
  "schema": "pack.v2",
  "pack": { "id": "...", "kind": "jurisdiction | tax | standard", "name": "...", "scope": "...",
            "lastReviewed": null, "sources": [], "verificationRequired": "...",
            "parent": null, "edition": "...", "watch": { "stage": "...", "nextEdition": null, "checkedOn": "YYYY-MM-DD" },
            "appliesWhen": { } },
  "controls": [],
  "subdivisions": [ { "id": "...", "name": "...", "appliesWhen": { }, "controls": [] } ],
  "data": { },
  "changes": [ { "date": "YYYY-MM-DD", "description": "...", "source": "https://...", "sourceDate": "YYYY-MM-DD" } ],
  "rateTableSource": { "kind": "authority | user-table", "ref": "...", "effectiveFrom": "YYYY-MM-DD", "effectiveTo": null }
}
```

- The top-level `"schema": "pack.v2"` is the format marker. A file without `schema` is `pack.v1`; any
  other value is refused, never guessed.
- Identity is **(kind, id)**: a `tax` pack `it` and a `jurisdiction` pack `it` coexist. `id` equals
  the filename without `.json`.
- `parent` names a pack of the **same kind**. The loader applies the chain root-first: `data` merges
  key by key (child wins, arrays are replaced), `changes` and `sources` concatenate, the nearest
  `rateTableSource` wins, and ancestors' controls are listed as inherited. A missing parent or a cycle
  rejects the pack.
- `subdivisions[]` (for example states) carry their own `appliesWhen` and controls; a subdivision
  control applies only when the pack, the subdivision and the control predicates all hold.
- A pack carries at least one control or a `data` block.

## 2. Control fields

Everything in `pack.v1` §2, plus:

| Field | Required | Rule |
|---|---|---|
| `theme` | yes | the nine `pack.v1` themes plus `tax` `accounting` `employment` `marketing` `quality` `continuity` `integrity` `environment` `health-safety` `service` `project` |
| `normative` | yes | `requirement`, `control` or `guidance`. **Guidance never yields `non-compliant`**: `boundStatus()` clamps it to `partial`, and `allowedStatuses()` omits it. |
| `repoObservable` | yes | `full`, `partial` or `none`: how much of the evidence the repository can hold |
| `edition` | no | the edition of the instrument this control was written against |
| `owner` | no | the department that owns the control, kebab-case (`security`, `finance`, `hr`) |
| `mapsTo[]` | no | `{ controlId, relation?, source, sourceDate }`. Without both `source` and `sourceDate` the mapping is `[UNVERIFIED]`: the runtime loader labels it, and `validate-assets` fails a shipped pack. |
| `checks[]` | no | runnable checks, §3 |

Control IDs of a `standard` pack follow `std-<standard>-<edition>-<clause>-<short>`. Existing `gbl-*`,
`eu-*`, `it-*` IDs are never renamed; link them through `mapsTo`.

## 3. Checks

Each entry runs through the kernel check runner (`lib/checks.mjs`) into one `check-result.v1`, with
`checkId` `<controlId>-<id>` (at most 80 characters). A result is **evidence, never a verdict**: the
engine decides the control's status, inside `allowedStatuses()`.

| `kind` | Fields | Target relative to |
|---|---|---|
| `script` | `target` (`.mjs` `.js` `.cjs`), `args[]`, `heuristic` | the plugin root |
| `glob` | `target` (glob), `expect` | the project root |
| `regex` | `target` (glob), `pattern`, `flags` (`imsu`), `expect` | the project root |
| `json-path` | `target` (one file), `path`, `equals` or `expect` | the project root |

`expect: "absent"` that finds nothing is heuristic, so `review`, never `pass` (ROADMAP §2.3).

## 4. Facts

The `pack.v1` vocabulary (§4 of `PACK-FORMAT.md`) plus two open namespaces, each `<namespace>.<kebab-id>`:

| Namespace | Meaning |
|---|---|
| `adopts.` | the organisation has adopted a voluntary standard, e.g. `adopts.iso27001`. A `standard` pack names one in `pack.appliesWhen` and never uses `always: true`. |
| `site.` | a fact about a physical site, e.g. `site.office-in-region` |

In `pack.v2` a fact outside the vocabulary rejects the pack. (In `pack.v1` it is a warning and the
fact evaluates as unknown.) Unknown never collapses into false.

## 5. Data, dated changes and rates

- `data` carries what validators consume, for example `invoice.requiredFields[]`,
  `invoice.mandatoryMentions[]`, `invoice.numbering`, `einvoicing.{segments, format[], channel,
  issuedWhen, rejectionModel}`, `reporting`, `records`, `revenueFramework[]`, `identifiers`.
- **No rate value is ever shipped.** A key ending in `rate`, `rates`, `percent` or `percentage` with
  a numeric value fails validation. Rates live behind `rateTableSource`: the authority's table, or a
  table the user maintains, with `effectiveFrom` and `effectiveTo`.
- Retention is a **pointer** to its source, never a period count.
- `changes[]` records dated upcoming changes, each with its `source` and `sourceDate`.

## 6. Adding a pack

1. Write it under your plugin's `packs/`, `lastReviewed: null`, fictitious nothing, invented nothing.
2. Run `emberdoor packs list` and, in the Emberdoor repository, `node scripts/validate-assets.mjs`; both must be clean.
3. State per control whether the citation was confirmed against the official text.
