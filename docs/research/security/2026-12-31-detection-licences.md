# Licences of the detection sources (M38), 2026-12-31

Status: both texts read in full on 2026-12-31. Read by an agent, not by a lawyer.

## Question

May Emberdoor ship, copy or pin Sigma rules and ATT&CK data, and what must it keep if it does?

## Verdicts

| Source | Licence read | Verdict | What Emberdoor does |
|---|---|---|---|
| Rules of [SigmaHQ/sigma](https://github.com/SigmaHQ/sigma) | [Detection Rule License 1.1](https://github.com/SigmaHQ/Detection-Rule-License/blob/main/LICENSE.Detection.Rules.md) | Use, change and redistribution are allowed. Whoever shares a rule keeps, when supplied, the author, a link to the rule and the mention of the licence. Messages built on a match keep the author | **No rule text is copied.** Every rule in the tests is invented. The skill tells the user what to keep |
| [Sigma specification](https://github.com/SigmaHQ/sigma-specification) | its [LICENSE](https://github.com/SigmaHQ/sigma-specification/blob/main/LICENSE): public domain | No condition | The names of the keys and the values of `status` and `level` are used, in our own words |
| ATT&CK in STIX, [mitre-attack/attack-stix-data](https://github.com/mitre-attack/attack-stix-data) | its [LICENSE.txt](https://github.com/mitre-attack/attack-stix-data/blob/master/LICENSE.txt) | Free use for research, development and commercial purposes. Every copy reproduces MITRE's copyright designation and the licence | **No ATT&CK data is shipped.** The user downloads the release and records it. The check reads it offline |

Neither licence is Apache-2.0, so nothing under them may enter this repository without its notice. Today nothing does.
If a release ever ships a snapshot or a rule, this table is not enough: the notice goes beside the file and
`NOTICE` handling is decided then.

## Releases seen

| Source | Version | Date | Where |
|---|---|---|---|
| Sigma Rules Specification | 2.1.0 | 2025-08-02 | head of [sigma-rules-specification.md](https://github.com/SigmaHQ/sigma-specification/blob/main/specification/sigma-rules-specification.md) |
| ATT&CK enterprise, mobile and ics | 20.2 | 2026-12-23 | [index.json](https://github.com/mitre-attack/attack-stix-data/blob/master/index.json); the roadmap names 20.1, the release before it |

## The check on real data

On 2026-12-31 `scripts/check-detection-rules.mjs` read a fresh clone of SigmaHQ/sigma against ATT&CK enterprise 20.2, outside
this repository:

| Folder | Files | Rules read | Files the reader refused | Findings |
|---|---|---|---|---|
| `rules` | 3163 | 3161 | 2 | 1, a deprecated data source |
| `rules-emerging-threats` | 475 | 473 | 2 | 0 |
| `rules-threat-hunting` | 141 | 141 | 0 | 0 |

A refused file is reported and makes the answer 2. The four use YAML forms outside the kernel's small reader.

## Not examined

Licences of other rule sets, the licence of D3FEND (only linked), and what national law says about databases.
