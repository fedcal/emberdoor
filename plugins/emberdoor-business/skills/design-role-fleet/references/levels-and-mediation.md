# Levels and mediation

A manager layer is a role whose job is to receive escalations from other roles and route work to
them. It is the most tempting part of a fleet design, and the most often unnecessary. This document
says when it pays and when it does not.

## What the audited fleet measured

- **One department was dormant in full, including its manager.** Four roles, 1,150 lines, no active
  reports and no active parent. The manager had a level and a section in the chart, and nothing to
  manage (measured, n=4 roles).
- **The manager routed nothing.** The messages in the audited fleet passed through the top-level
  session, which launched every role. The "manager mediation" was a naming convention in the
  addressing fields. The only real bus was the top-level session (measured, n=128 messages).
- **Hop depth could not be observed.** No message field recorded the delegating role, so the rule
  "two hops at most" was unfalsifiable from the artifacts (measured, n=128).

The lesson is not that managers are bad. It is that a manager whose reports are dormant, or whose
routing is done elsewhere, costs lines and produces nothing that can be checked.

## When a manager layer pays

A manager is worth its lines only if all three hold. The thresholds are ASSUMPTIONS chosen by this
skill, and should be changed when a measurement says otherwise.

1. **Five or more active roles write the same artifact type**, and a decision between them must be
   taken more than once a week. Count both with a command, not from memory.
2. **The manager owns an artifact of its own.** For example a weekly priority list at a fixed path,
   which it writes and a reader checks. A manager whose only output is "messages" has no artifact.
3. **Its escalations are counted.** If nobody counts how often reports escalate to it, the layer
   cannot be shown to pay, and it does not pay yet.

## When it does not

- **Fewer than three active reports.** Route to the reports directly, and name the decider in each
  role's `escalatesTo:`.
- **Its perimeter duplicates a report's.** Then it is a second owner for the same path, which is the
  collision the perimeter rule exists to prevent.
- **It exists to hold a department that has no active work.** That is the dormant-manager case above.
- **It is added because the chart has a box for it.** An org chart is not an input to this skill.

## Mediation without a manager role

If the work needs routing but not a permanent manager, the routing rule can live in the plan itself:
each role's `escalatesTo:` names the decider, and the session that launches roles applies the table. This
keeps the routing checkable: the table is a file, and `escalatesTo:` values can be checked against the
roster.

## Check

```bash
grep -rlE 'escalatesTo:' "<plan-or-roles-dir>" | wc -l
```

Every role that escalates names a target. A target absent from the roster is a finding. Check the
targets by reading the roster file, and label the result OBSERVATION if the roster is typed by hand.
