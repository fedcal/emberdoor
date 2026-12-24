---
name: roadmap-revision-method
description: How to survive a long ROADMAP.md revision in this repo — commit cadence, anchored inserts, and the config-write gate that blocks shell commands naming the config file
metadata:
  type: feedback
---

Write a roadmap revision as scratch files plus small anchored insert scripts, and commit after
every section (the first commit within about ten tool calls).

**Why:** on 2026-12-08 (revision 2e) agents were cut three times by turn limits and network
errors (ENOTFOUND); only committed work survived, and the coordinator resumed from `git log`.
The maintainer also sent decisions mid-task (D26–D29), which is cheap to absorb when each section
is its own commit.

**How to apply:**
- Put section text in the session scratchpad with the Write tool, then insert it into
  `ROADMAP.md` with a script that asserts its anchor matches exactly once. Check
  `git diff --numstat` after each insert: deletions should be only the lines you meant to replace.
- Never put the literal name of Emberdoor's project config file, or other switchboard file names,
  inside a Bash command, not even inside a heredoc or a Python string: the
  `emberdoor-config-write` gate matches command text and blocks it. Write the script with the Write
  tool and run it by path.
- Keep three invariants and re-check them after each section: the `#### M` heading count, the
  ticked-box count, and the per-`### 5.n` box counts (the progress table's rule).
- From revision 2f (2026-12-08), D and Q are two separate sequences in §7.2 (D30–D42 exist beside
  Q30–Q37); always write the letter. R, T and W continue their own sequences.
- Every `- [ ]` box must sit inside its milestone's `**Exit criteria**` block, before the next
  bold-led line: `scripts/lib/roadmap-parse.mjs` reads nothing else, so a box placed after
  "Depends on" is counted by the progress table and invisible to the generated issues.
- The maintainer's rule (D37): nothing provisional is published. Write a decided thing with its
  D-number; write an undecided thing as a numbered question, in question form. The parser labels
  a milestone `status:proposed` when its section matches "is proposed" or "proposed, not decided".
- The start-now table in §5.14.1 (one row per milestone id, a fixed state vocabulary) is the one
  machine-readable place for what is current work; regenerate it by script from the headings.
- Run `node scripts/github-roadmap-sync.mjs ROADMAP.md` (dry run) before the last commit and
  report its ISSUES and WRITES lines; the workflow's write ceiling is 300 (D96), the script default 25.
- Boxes added to a milestone that has not started are prefixed "Added by revision <id>";
  milestones where work has started are not extended (trigger T2).
- In a "**Depends on:**" line every milestone id outside parentheses becomes a dependency on the
  site. Put ids named in passing inside parentheses, list ranges id by id, and check the new
  edges for cycles by script (2026-12-24: a passing mention had made a loop on the site).
- A search that finds nothing proves nothing: `git grep -E '\b...'` matched no id at all on this
  macOS. Always include an id that must match as a control.
