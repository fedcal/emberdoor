# Architecture decision records

This directory is memory tier **T3** (`AUTHORING.md` §3): decisions that are permanent, public and
tracked by git. Each file records one decision at the moment it was taken. After acceptance a record
is never edited except for its status line; changing a decision means writing a new record that
supersedes the old one.

## Index

| # | Title | Status | Date | Supersedes |
|---|-------|--------|------|------------|
| [0001](0001-lockstep-versioning.md) | Version every plugin in lockstep, a patch per milestone and a minor per phase | accepted (phase rule superseded in part by ADR-0007) | 2026-11-29 | — |
| [0002](0002-plugin-map-coherence.md) | Draw the plugin map by owner: one plugin per recognisable department, no renames, no merges | accepted | 2026-11-29 | — |
| [0003](0003-pack-v2.md) | Add pack.v2 as a new format and keep pack.v1 frozen and loadable | accepted | 2026-11-29 | — |
| [0004](0004-engagement-gate.md) | Never let overrides bypass the test-authorization gate; allow disabling only by one explicit, reasoned, recorded key | accepted | 2026-11-29 | — |
| [0005](0005-security-levels-as-category-decisions.md) | Set security strictness per category at one of four named levels, as decisions over the registered gates | accepted | 2026-12-08 | — |
| [0006](0006-configuration-layers.md) | Resolve configuration from global, team and local layers; local wins unless the team locks the key | accepted | 2026-12-08 | — |
| [0007](0007-version-roll-over-and-phase-names.md) | Roll version numbers over after patch 10 and stop using them to mark phases | accepted | 2026-12-08 | — (ADR-0001, in part) |
| [0009](0009-record-and-check-delivery-on-the-users-platforms.md) | Let the user's platforms run the delivery; Emberdoor keeps one record and refuses untested promotions | proposed | 2026-12-24 | — |
| [0010](0010-write-the-desktop-interface-in-react-native.md) | Write the desktop interface once in React Native, and show it in one Electron window | accepted | 2026-12-24 | — |
| [0012](0012-rename-the-product-and-read-both-names.md) | Rename the product to Emberdoor and read both names | proposed | 2026-12-24 | — |
| [0013](0013-merge-to-a-development-branch-then-try.md) | Merge to a development branch, then try, then release; approvals are given in the app | proposed | 2026-12-25 | — (ADR-0009, in part) |
| [0014](0014-drive-the-installed-claude-code.md) | Drive the person's installed Claude Code, one process for each phase, behind one interface | proposed | 2026-12-25 | — |
| [0015](0015-keep-one-place-for-procedures.md) | Keep one place for procedures: a runbook is the SOP | proposed | 2026-12-31 | — |

## Status values

These are the five values of the `status` enum in `adr.v1`. No other value is valid.

| Status | Meaning |
|---|---|
| `proposed` | Written and argued, but not yet decided by the named deciders. Nothing may rely on it. |
| `accepted` | Decided. Work proceeds on it, and its fitness function must pass. |
| `rejected` | Considered and turned down. Kept so the reasoning is not repeated. |
| `deprecated` | No longer applies, and nothing replaces it. |
| `superseded` | Replaced by a newer record, named in the status line as `superseded by ADR-NNNN`. |

## How a file maps to `adr.v1`

Each record is the Markdown rendering of one `adr.v1` artifact
(`plugins/emberdoor-core/schemas/adr.v1.schema.json`). The layout is the `write-adr` template
(`plugins/emberdoor-dev/skills/write-adr/references/template.md`), and each heading carries an
`<!-- adr.v1: … -->` comment naming its field.

| `adr.v1` field | Where it is in the file |
|---|---|
| `schema` | implicit: always `adr.v1` |
| `producedBy` | implicit: the agent that wrote the record; every record here was written by `solution-architect` |
| `number` | the number before the dot in the `#` title, as an integer (`0003` → `3`) |
| `title` | the `#` title after the number (at most 120 characters) |
| `status` | the **Status** line |
| `date` | the **Date** line (`YYYY-MM-DD`) |
| `deciders[]` | the **Deciders** line, comma separated |
| `context` | the `## Context` section, including its fixed constraints |
| `drivers[]` | one string per row of the `## Decision drivers` table |
| `options[]` | one entry per `### Option` heading: `name` is the heading, `pros[]` and `cons[]` are the bullets, `cost` is the **Cost** line |
| `decision` | the "We will …" sentence of `## Decision outcome` |
| `consequences.positive[]`, `.negative[]` | the bullets under **Positive** and **Negative** |
| `consequences.risks[]` | one string per row of the **Risks** table |
| `supersedes` | the **Supersedes** line: an ADR number as an integer, or `null` for `—` |

Four parts of the file have no `adr.v1` field and exist only in Markdown: the **Decision class**,
**Review by** and **Superseded by** lines, the `## Scoring` table, and the `## Fitness function`.
The fitness function is the command that fails when the decision is violated; every accepted record
must have one that exits 0 on the current tree.

To check a record against the contract, transcribe it to JSON with the mapping above and run the
`emberdoor` MCP tool `contract_validate` with `schema: "adr.v1"` and `agent: "solution-architect"`.
Records 0001 to 0004 were validated that way on 2026-11-29, and records 0005 and 0006 on 2026-12-08.

## How to add a record

1. Make the decision first. Option generation and scoring belong to `solution-architect` (or
   `integration-architect`, `domain-modeler`); a record documents a decision, it does not make one.
2. Use the `write-adr` skill (`plugins/emberdoor-dev/skills/write-adr/SKILL.md`). It reserves the
   next number atomically, copies the template and lists the quality gate.
3. Name the file `NNNN-<slug>.md`: four digits, zero-padded, never reused or renumbered; the slug is
   kebab-case ASCII.
4. Fill every section. At least two options that differ structurally, one of them "keep what
   exists"; at least one negative consequence naming the quality attribute given up; a fitness
   function that is a runnable command.
5. Validate the `adr.v1` form with `contract_validate`, and run `node scripts/validate-assets.mjs`.
6. Add a row to the index above.
7. To supersede a record, write the new one with its **Supersedes** line set, then change only the
   old record's status line to `superseded by [ADR-NNNN](NNNN-<slug>.md)`. Leave every other
   character of the old record as it was.
