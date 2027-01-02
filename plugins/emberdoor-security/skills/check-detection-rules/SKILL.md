---
name: check-detection-rules
description: Find what is missing or wrong in the Sigma rules of a project, with the keys, statuses and levels of the Sigma specification 2.1.0, and find ATT&CK tags that are not in a saved ATT&CK release. Use when detection rules are written, imported or changed, or when a new ATT&CK release comes out. It reads files only, downloads nothing and runs no rule. Not for judging whether a rule catches what it promises, and not for triaging the alerts it fires.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: security
  emberdoor.io: "Sigma rules, saved ATT&CK release -> findings per rule file"
license: Apache-2.0
---

# Check detection rules

## 1. The saved ATT&CK release

The user downloads the STIX 2.1 file of the part they use (enterprise, mobile or ics) from
https://github.com/mitre-attack/attack-stix-data into a folder of the project, whole and unchanged. Record it in
`.emberdoor/registers/attack-snapshots.json` (`emberdoor.mjs register example attack-snapshots`) with the day of the download
and the last day the user wants to trust it. Ask for that day; do not choose it.

The file is MITRE's: its licence asks that every copy keeps MITRE's copyright line and the licence text. If the project
is public, say so before the file is committed.

## 2. Run the check

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-detection-rules.mjs" --rules rules
```

| Exit | Meaning | What to do |
|---|---|---|
| 0 | nothing found | give the number of rules, the ATT&CK release and the boundary sentence |
| 1 | findings, one per line | correct each with the user. A `could not measure` line beside them names what was not read |
| 2 | nothing was found, and something was not measured: no rule, no saved release, or a file the reader refuses | name it. Never report the other rules as the whole |

| Finding | What to change |
|---|---|
| `missing-key`, `wrong-shape`, `wrong-value` | the key the message names. A `logsource` is a fact about the logs: ask which product and service writes them, never guess |
| `condition-names-nothing` | the condition speaks of a search that `detection` does not define: usually a renamed selection |
| `old-condition` | counting with a pipe became a correlation rule in version 2 |
| `attack-unknown`, `attack-withdrawn` | open the technique in the saved release and choose the tag that describes the rule. Do not take the nearest number, and do not delete a tag to pass |

A rule from somebody else may carry its own licence. Rules of the SigmaHQ repository are under the Detection Rule License 1.1:
keep the `author` field, a link to the rule and the licence when you share one.

## 3. What this does not say

A clean answer is about how the rules are written. Whether a rule fires on the right events is seen by running it on
events, in the user's own system. No published measure of detection quality was checked for this skill, so give none.
For what to do against a technique, D3FEND (https://d3fend.mitre.org/) lists countermeasures: a pointer, not a check.
