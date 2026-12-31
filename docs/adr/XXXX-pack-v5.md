# XXXX. Describe an industry in its own format, pack.v5

<!-- adr.v1: number + title. The number is given by whoever merges the branch. -->

- **Status:** proposed
- **Date:** 2026-12-31
- **Deciders:** maintainer
- **Decision class:** one-way door (a published format is never edited)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the first industry pack read by a person who works in that industry

## Context

<!-- adr.v1: context -->

An industry pack says what an industry expects a project to keep: the questions to ask, the records,
the decisions a person takes, the terms, and pointers to the law and to standards. It states no duty.
A duty is a control of a jurisdiction pack, and the industry pack points at it (ROADMAP M132,
REQ-CONS-IND-001 to -007). Fourteen of these packs are on the branch `wave/sectors`.

Three formats are published and a fourth is on its way:

| Format | State on 2026-12-31 | What it holds |
|---|---|---|
| `pack.v1` | frozen | the controls of a jurisdiction |
| `pack.v2` | frozen | controls of a jurisdiction, a tax system or a standard, with checks and crosswalks |
| `pack.v3` | published in 0.3.7, 0.3.8 and 0.3.9 | a technology stack; its schema also names a kind `industry` |
| `pack.v4` | on `wave/company`, not published | `pack.v2`, plus the text and the day a control was read against |

`pack.v3` has a kind `industry`, with questions, references, pending standards and records. No reader
was ever published for it: the loader of 0.3.9 refuses a pack of that kind and says so.

Constraints treated as fixed (not decided here):

- A published contract schema is never edited (`CLAUDE.md`). `pack.v3` is one.
- The kernel has no runtime dependency.
- The text of a paid standard is never copied (maintainer, 2026-12-31).

## Decision drivers

<!-- adr.v1: drivers[] -->

The weights are the author's.

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | The format ships → packs that exist are loaded again → packs that change meaning or fail: 0 | Compatibility | 35 |
| D2 | An author writes one of the 14 industry packs → the format holds what M132 to M134 need → blocks kept outside the pack file: 0 of 7 | Functional suitability | 30 |
| D3 | An author writes a duty, or a pack that always loads → the validator → accepted: 0 | Security | 20 |
| D4 | A maintainer changes the loader → formats it has to go on reading → at most 4 | Maintainability | 15 |

The seven blocks of D2 are those `pack.v3` has no place for: `decisions`, `lenses`, `glossary`,
`detect`, `routes`, `forbiddenClaims` and `data`.

Performance efficiency, reliability, interaction capability, flexibility and safety were considered
and have weight 0.

## Considered options

<!-- adr.v1: options[] -->

### Option A — A new format, `pack.v5`, for industries only

`pack.v5` has one kind. It has no field for a control, asks for `appliesWhen`, keeps every text short,
and holds the seven missing blocks. The facts that industries add to the project profile are known to
this format only.

- **Pros:** one file per industry / a duty has no place to be written / the older formats are not touched
- **Cons:** a fifth format to read, document and test / the kind `industry` of `pack.v3` stays in a published schema with nothing behind it
- **Cost:** build: done on the branch, 821 lines of schema and 145 of rules · run: one more format in the validator · reverse in 12 months: easy until it is published, then the format is frozen as well

### Option B — Use `pack.v3` as published, with companion files

The pack keeps to the four blocks `pack.v3` has. The other seven go into a second file per industry.

- **Pros:** no new pack format / the published kind `industry` gets the reader it never had
- **Cons:** two files per industry that can disagree / the companion file is a format too, without the name of one / an old kernel would load half of an industry and not say so
- **Cost:** build: a reader for the kind and a second schema · run: 28 files in place of 14 · reverse in 12 months: join the files again

### Option C — Add the kind `industry` to `pack.v4` before it is published

- **Pros:** four formats in place of five / no schema is edited after publication
- **Cons:** `pack.v4` requires `controls`, which an industry must not have, so the rule would have to give way for one kind / it serves the re-reading of legal controls, a different purpose with a different owner / two branches would have to finish on the same day
- **Cost:** build: rules by kind in one schema, and a merge of two branches before either is ready · run: lowest · reverse in 12 months: not possible without a new version, because both kinds would be published together

Not an option: adding the seven blocks to `pack.v3`. It is published.

## Scoring

Scores go from 0 to 5 and are the author's. A 4 has its evidence below.

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 35 | 4 | 4 | 3 |
| D2 | 30 | 4 | 2 | 3 |
| D3 | 20 | 4 | 3 | 1 |
| D4 | 15 | 2 | 3 | 3 |
| **Weighted total** | **100** | **370** | **305** | **260** |

Evidence:

- D1/A: `industry-pack.test.mjs` compares the digests of the `pack.v2` and `pack.v3` schemas with the
  published ones, and the branch changes no pack of another plugin. D1/B: nothing is touched.
- D2/A: the 14 packs pass `emberdoor packs lint`, and all their data is in the pack file.
- D3/A: the test "a control, or a pack that always loads, fails validation".

**Sensitivity:** exchanging the weights of D1 and D2 gives A 370, B 295, C 260. Taking one point from
every score without evidence gives A 355, B 240, C 160. A stays first in both.

## Decision outcome

<!-- adr.v1: decision -->

We will describe industries in `pack.v5`, a format of their own that has no place for a duty
(Option A), and leave the older formats as they are.

What happens to the packs that exist:

- **`pack.v1`, `pack.v2` and `pack.v3` of kind `stack`:** nothing. The same loader reads them, their
  files are not touched and nobody has to migrate.
- **`pack.v3` of kind `industry`:** refused, as in 0.3.9. The message now names `pack.v5`.
- **`pack.v4`:** a separate decision. The loader has to accept both once the two branches are joined.
- **A `pack.v5` file read by an older kernel:** refused as an unknown format, by name. Tried with
  the pack rules of 0.3.9, which refuse `media.json` and accept `eu.json` in the same run.

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- One file holds all of an industry, 0 of 7 blocks outside it (D2).
- An industry pack cannot become a second, unchecked copy of the law (D3).

**Negative**

- We accept maintainability at 5 formats to read, one above the target of D4, in exchange for functional suitability at 0 blocks outside the pack.
- The kind `industry` stays in the published schema of `pack.v3` and misleads whoever reads only that file.
- A fact that only industries know cannot be used by a legal control. A control that needs one waits for a change of the common vocabulary.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| `emberdoor-industry` is installed beside a core that cannot read `pack.v5`: its range `^0.3.0` allows 0.3.9 | `node scripts/release-tags.mjs --check`, in the form it has on `wave/company` | raise the range in the release that ships the format | who prepares the release |
| Joining `wave/company` drops one of the two formats from the loader | `industry-pack.test.mjs`, and the `pack-v4` test of `emberdoor-legal` | both lists of formats are joined by hand; both tests are run | who merges |
| The record lists are wrong for an industry, because no practitioner has read them | `lastReviewed` is `null` in all 14 packs until a person has read them | a correction is data and needs no new format | maintainer |

## Fitness function

```bash
node --test plugins/emberdoor-core/test/industry-pack.test.mjs
```

It runs with the unit tests of every plugin. Failure means one of three things: the published schema of
`pack.v2` or `pack.v3` was edited, an industry pack was accepted with a control or without a condition,
or a pointer to a law was not followed. Restore the schema, or correct the pack.

## Implementation notes

- Affected components: `plugins/emberdoor-core/schemas/pack.v5.schema.json`, `lib/industry-pack.mjs`,
  `lib/pack-rules.mjs`, `lib/packs-lint.mjs`; the packs and `INDUSTRY-PACK.md` in
  `plugins/emberdoor-industry/packs/`.
- Rollout: with the first release that holds `emberdoor-industry`.
- Exit path if we are wrong: before publication, delete the format. After it, add a new version and keep
  reading this one.

## Related

- Depends on: ADR-0003 (a new pack format goes beside the frozen ones)
- Related to: `pack.v4` on `wave/company`
- Memory fact: none yet
