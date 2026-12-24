# Drift taxonomy

Each class names its detector, the evidence measured in the audited fleet (a 121-role agent fleet,
with the sample size of each figure), and the condition under which the class cannot be measured.
The audited figures are a before-picture. They show what to look for and how big the effect was in
one real fleet. They are not a benchmark, and another fleet's numbers will differ.

Denominators in the table are the audit's own, so they differ between rows. Quote the denominator
with each figure.

## Roster and identity

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **R1 Roster drift** — a role named in the roster but absent from disk, or on disk but absent from the roster | lint check 6 with `--roster`; the set comparison by hand | 121 roles on disk and 121 chart entries; the two sets matched (hand comparison, n=121). The roster total appeared in at least five documents, copied by hand (measure M13) | no roster file supplied |
| **R2 Name and filename mismatch, duplicate slug** | lint checks 1 and 2 | No mismatch seen by eye (n=121). Duplicate slugs: none (n=121) | lint exit 2 |
| **R3 Stray name line in a body** — a frontmatter-looking line inside the prose | grep `^name:` count against M1 | 122 `name:` lines for 121 files: one stray line inside a body. The count was inflated by 1, and a `uniq -d` check would not have caught it | — |

## Dormancy and triggers

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **D1 Dormancy marker disagreement** — section and description prefix disagree, or chart and files disagree | lint check 4; M4, M5, M6 | 47 section markers, 47 prefixes, 47 chart entries, per-department counts equal (n=121). Consistent at audit time | lint exit 2 |
| **D2 Dormant role that is launched anyway** | M4 against traffic records (messages, log rows) | One of 47 dormant roles appeared in 10 messages, all on one day. The other 46 appeared in none. The traffic ended 20 days before the audit. The one dated instruction, from the orchestrator, said not to launch three dormant roles | **always partly.** A role launched after the traffic ended leaves no mark, so the answer for that period is `UNKNOWN` |
| **D3 Unfalsifiable trigger** — a trigger that cannot be evaluated | lint check 5 | Triggers were phase codes and phase names (n=47). The audit judged them to rot when phases are renumbered. HYPOTHESIS: not tested | — |
| **D4 Dormancy is advisory** — the marker does not stop a launch | source of the D2 class; read the tool grants (M9) | Dormant roles had the same tool grant as active roles (n=47) | — |
| **D5 Dormant text share** — lines spent on roles that may never run | M11 over M2 | 11,500 of 30,716 lines (37.4%) belonged to the 47 dormant roles (n=121 files) | — |

## Frontmatter and template

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **F1 Discarded frontmatter keys** — `permissionMode`, `mcpServers`, `hooks` on plugin agents | lint check 7; M8 | In this repository's own agents, before its validator existed: 70 agents declared `permissionMode` and 40 declared `mcpServers`. Both are discarded, with a warning on every load ([AUTHORING.md](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) §1.3) | — |
| **F2 Missing model or effort** | M10 | Not counted in the audited fleet. The field is required by this repository's routing rule, so the check is cheap to run | — |
| **F3 Template incompleteness** — a required section missing | M7, on a sample (Step 5 of the SKILL) | 119 of 121 files carried all thirteen template elements by title. The two deviations were one missing "Deliverables" heading and one retitled "Metrics" heading (n=121) | — |
| **F4 Heading-count validators miss real sections** — numbered headings inside a deliverable template | count `^## [0-9]+\.` against the template | Two files embedded output templates as numbered headings, which broke a heading-count check (n=121) | — |

## Text that will rot

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **T1 Project-specific text share, a floor** — dates, paths, decision codes, product names | M12 over M2 | At least 18.8% of lines: 5,765 of 30,716 (n=121 files). Components, overlapping: decision codes 4.4%, dates 6.0%, paths 5.7%, names 1.6%. A pattern set that misses prose with no marker, such as prices and segment names, makes this a floor | names not supplied; decision pattern not supplied |
| **T2 Banner-patched contradictions** — a removed tool still described as current, marked "history" by a banner | grep for the removed tool's name, and for the banner | 24 of 121 files (19.8%) carried a banner saying old lines were history; 145 lines named the removed tooling (n=121) | the removed tool's name is not known to the operator |
| **T3 Stale dated facts** — a role states a version or a count that a later record contradicts | OBSERVATION only | One role stated a production version that a later session record gave as higher (n=1 example, so no rate is claimed) | — |
| **T4 Superseded technology still referenced** | grep for the superseded name | 22 files mention the superseded database engine, 55 lines (n=121) | the superseded name is not known |

## Rules and enforcement

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **E1 Rule with no runner** — a check exists but nothing invokes it | M14 | The audited fleet's own validator, when first run, reported 621 non-conformities across 101 checked messages. Nothing scheduled it, and no hook or CI job invoked it. The 621 figure is the fleet's own run, reported by its own document, not re-run by this audit | paths searched are incomplete |
| **E2 Uniform tool grant** — every role can do everything | M9 | 121 of 121 roles could write and run shell. 36 roles shared one identical six-tool list. 85 added web tools (n=121) | — |
| **E3 Rule text contradicted by a later decision** | OBSERVATION; compare a protocol section with the decision log | One protocol line about owner confirmation for a remote action was contradicted by a later decision that removed it (n=1 pair, OBSERVATION) | — |

## Decisions and parked work

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **P1 Parked item without a review date** | `review-due.mjs`; hand count of blocked items with no date | 41 of 46 blocked threads had no review date, 89.1% (n=46). Of the 5 with a date, all 5 dates had passed by the audit date, and one thread was closed (n=5) | a schema-valid blocked blackboard artifact is always UNDATED, because `handoff.v1` forbids the date keys the scan reads. UNDATED is reported separately and is not overdue |
| **P2 Decision loop not closed** | ADR and fact fields: an expected-result field, an outcome field, a lesson field | 280 of 408 decision headings carried an expected result (68.6%). 17 of 272 decision records held a real outcome (6.3%). 5 of 272 held a lesson (1.8%). The two denominators differ because the headings and the records were counted differently | records not in a fixed format |
| **P3 Trace decay** — the record of actions stops while work continues | M15 | The last external-action row was dated 34 days before the audit. Work continued in that window, with at least 26 pushes and 3 release tags and no row for them (fleet's own count, not re-run). The handoff traffic ended 20 days before the audit | no trace file |
| **P4 Hop depth not observable** — a "maximum two hops" rule with no field to check it | none; OBSERVATION | No message field recorded delegation depth. The longest reply chain was 3 messages, out of 128 (n=128) | — |

## Perimeter collisions

| Class | Detector | Audited evidence | Unmeasurable when |
|---|---|---|---|
| **C1 Two owners for one file or definition** | not measured by a script; read the write perimeters by hand | The source audit recorded one measured collision cost: two agents sharing two files in one wave. Prose boundaries between roles duplicated and diverged (OBSERVATION) | always, by a script. Only a reading of the perimeters can see it |

## Not in this taxonomy, and why

- **Whether a role's advice was correct.** No recipe here measures output quality.
- **Whether a launch happened.** See D2 and P3. A silent trace answers nothing about its silent period.
- **Cost in tokens.** The audit measured maintenance cost in lines, not tokens. Per-launch context cost
  depends on what a role reads, and that is not in the files.
