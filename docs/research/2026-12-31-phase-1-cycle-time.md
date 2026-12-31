# Cycle time of the Phase 1 patches

Published by `emberdoor-pmo:flow-analyst` on 2026-12-31. A first measurement and report were written by another agent
with the role's method. The role then measured the same history on its own, reproduced every figure of the script, and
rewrote what the report concludes from them.

**In short.** Eight releases delivered Phase 1 milestones. Half of them took up to 1.0 or up to 10.3 hours, depending on
where the work is taken to start; the observed 80th percentile (p80) is 5.5 days either way. **Eight releases do not
support a p80**: it is a value that was seen, not a level that can be relied on. Confidence is low. For planning, use the
more cautious figures of all twenty releases: p50 2.4 days, p80 7.4 days, calendar time.

## What was measured

- **Window:** tags `v0.2.2` to `v0.3.10`, 2026-11-29 to 2026-12-31.
- **Item:** one released version. A milestone has no recorded start or end, and one release can hold many.
- **In the sample:** a release that delivered a Phase 1 milestone (M01 to M17, M68 to M70), going by `CHANGELOG.md` and,
  for M01, its commits: 0.2.2 (M01), 0.2.3 (M02), 0.2.4 (M03), 0.2.5 (M04 to M12, M16, part of M68 and of M69), 0.2.6
  (M68), 0.2.7 (M14), 0.2.8 (M17), 0.3.9 (M15, M70). `n = 8`. 0.3.9 also holds much work of other phases.
- **Left out:** the other twelve releases of the window; M13 and M73, which have no release of their own that names them
  in the sample; anything not tagged.
- **End:** the date of the tag.
- **Start:** git does not record when work began. No tracker history was read, so these are durations between commits and
  tags, a stand-in for cycle time. Three stand-ins were tried.

| Start taken as | Eight: p50 | Eight: p80 | Twenty: p50 | Twenty: p80 |
| --- | --- | --- | --- | --- |
| The earliest commit that is new in the release | 1.0 h | 5.5 days | 16.4 h | 7.0 days |
| The commit that one was built on | 10.3 h | 5.5 days | 2.4 days | 7.4 days |
| The tag before (the time between releases) | 0.2 h | 16.4 h | 3.6 h | 2.5 days |

The first two rows are printed by the script below. The third is the difference of the tag dates: it says how often
something was released, not how long it took, because work ran in parallel.

## The eight releases

```bash
node scripts/patch-cycle-time.mjs --ahead 3 \
  --tags v0.2.2,v0.2.3,v0.2.4,v0.2.5,v0.2.6,v0.2.7,v0.2.8,v0.3.9
```

| Release | Commits | Earliest commit | Built on | Tagged | From its earliest commit | From the commit it was built on |
| --- | --- | --- | --- | --- | --- | --- |
| 0.2.2 | 8 | 2026-11-29T16:18:46+01:00 | 2026-11-29T16:17:28+01:00 | 2026-11-30T08:40:41+01:00 | 16.4 h | 16.4 h |
| 0.2.3 | 11 | 2026-11-29T22:22:44+01:00 | 2026-11-29T22:21:54+01:00 | 2026-11-30T08:42:33+01:00 | 10.3 h | 10.3 h |
| 0.2.4 | 7 | 2026-11-30T08:42:41+01:00 | 2026-11-30T08:41:17+01:00 | 2026-12-05T19:31:03+01:00 | 5.5 days | 5.5 days |
| 0.2.5 | 7 | 2026-12-05T19:07:48+01:00 | 2026-11-30T08:48:01+01:00 | 2026-12-05T19:51:23+01:00 | 0.7 h | 5.5 days |
| 0.2.6 | 4 | 2026-12-05T19:13:04+01:00 | 2026-12-05T19:07:48+01:00 | 2026-12-05T20:00:49+01:00 | 0.8 h | 0.9 h |
| 0.2.7 | 5 | 2026-12-05T19:13:18+01:00 | 2026-12-05T19:13:18+01:00 | 2026-12-05T20:08:38+01:00 | 0.9 h | 0.9 h |
| 0.2.8 | 23 | 2026-12-05T19:17:24+01:00 | 2026-12-05T19:17:24+01:00 | 2026-12-05T20:19:37+01:00 | 1.0 h | 1.0 h |
| 0.3.9 | 206 | 2026-12-24T14:43:51+01:00 | 2026-12-24T13:31:31+01:00 | 2026-12-31T14:30:13+01:00 | 7.0 days | 7.0 days |

| 8 releases | p50 | p80 | p85 | p95 |
| --- | --- | --- | --- | --- |
| From its earliest commit | 1.0 h | 5.5 days | 5.5 days | 7.0 days |
| From the commit it was built on | 10.3 h | 5.5 days | 5.5 days | 7.0 days |
| 3 releases in a row (10000 draws, seed 20261231) | 6.3 days | 12.5 days | 12.5 days | 16.4 days |

The same command with every tag from `v0.2.2` to `v0.3.10`:

| 20 releases | p50 | p80 | p85 | p95 |
| --- | --- | --- | --- | --- |
| From its earliest commit | 16.4 h | 7.0 days | 7.3 days | 16.2 days |
| From the commit it was built on | 2.4 days | 7.4 days | 9.3 days | 16.2 days |
| 3 releases in a row (10000 draws, seed 20261231) | 12.1 days | 21.7 days | 23.3 days | 30.6 days |

## Why eight do not support a p80

- With eight values the p80 is the seventh, the second longest. Even if the releases were independent draws of one
  process, that value would fall below the true 80th percentile half of the time (probability 0.50). The longest of the
  eight would fall below it 17% of the time.
- They are not independent. The eight come from three separate spans of work: 16.4 hours (0.2.2 and 0.2.3), 5.5 days
  (0.2.4 to 0.2.8) and 7.0 days (0.3.9).
- From the earliest commit only two values are longer than a day. Without either one the p80 of the other seven is
  16.4 hours instead of 5.5 days.
- Twenty releases are still few, not independent either, and of very different size (from 4 commits to more than 200).
  The longer figures are the safer choice, not a proven one.

## Ranges for Phase 2

These are durations of a release, taken from the history above. They are not dates.

| What | p50 | p80 |
| --- | --- | --- |
| One release | 1.0 h to 2.4 days | 5.5 to 7.4 days |
| Three releases one after the other, started from the commit built on | 6.3 to 12.1 days | 12.5 to 21.7 days |

Each range runs from the shorter to the longer of the measurements above (eight or twenty releases; for one release, also
the two starts). It is not a statistical interval. Plan with the longer end.

The second row is an illustration with a weak premise. On 2026-12-31, M25 (4 boxes), M33 (1) and M66 (7) still have open
boxes in Phase 2. That is three milestones, not three releases: releases are now grouped, much finished Phase 2 work is
still waiting for one, and some open boxes are measurements on three operating systems or reviews, unlike most of what
was measured. Seven of the twelve open boxes were added by later revisions of the roadmap, so the scope can grow again;
its rate was not measured and is not in these figures.

## What these figures do not say

- **They are calendar time**, nights and pauses included. They say nothing about hours worked, and nothing about a person.
- **Neither start is a bound.** In 0.2.5 ten milestones and parts of two more arrived as one commit: from that commit it
  took 0.7 hours, from the one before it 5.5 days. 0.2.6, 0.2.7 and 0.2.8 were cut out of the same work on the same day, so
  their hour is mostly the time of the cut. From the commit built on, pauses before the work started are counted as work.
- **Size is not controlled.** A release with one milestone and one with ten count the same.
- **Waiting for people is not in here.** A box that needs a review, an account or a paid run takes as long as that takes.
- **No forecast from weekly throughput.** The window holds fewer than six complete weeks.
- **Risk trigger T1** speaks of a p80 date of a forecast range. These ranges have no start date, so T1 cannot yet be read.

Measure again at each release: the command is the one above, with the new tag added.

## Text for the roadmap

For §5.11, under "Length", after "the Phase 1 gate publishes Phase 2 ranges with a p80 value":

> **Measured on 2026-12-31** by `flow-analyst` ([method, data and limits](docs/research/2026-12-31-phase-1-cycle-time.md)).
> One Phase 2 release: **p50 1.0 hour to 2.4 days, p80 5.5 to 7.4 days**, calendar time. Plan with the longer end. Three
> releases one after the other would be p80 12.5 to 21.7 days; the open work of M25, M33 and M66 is not known to make three
> releases of that kind. **Low confidence:** eight releases delivered Phase 1, too few and too dependent to support a p80;
> the longer end comes from all twenty releases from 0.2.2 to 0.3.10. Waiting for people and growth of scope are not
> included. These are not dates. Measure again at each release.

Signed: `emberdoor-pmo:flow-analyst`, 2026-12-31.
