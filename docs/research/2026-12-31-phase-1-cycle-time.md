# Cycle time of the Phase 1 patches

Measured on 2026-12-31 from the tags and commits of this repository. An agent did it, with the method of
`emberdoor-pmo:flow-analyst` (percentiles, never a mean; a range, never one date). The role itself has not read it yet.

**In short.** Half of the eight Phase 1 patches took up to 10.3 hours, and 80% up to 5.5 days, from the commit they were
built on to their tag. The sample is small and the confidence is low. Over all twenty patches from 0.2.2 to
0.3.10, these eight included, the same percentiles are 2.4 and 7.4 days: a plan built on the eight alone would be too hopeful.

## The eight patches

A patch is in the sample when its section of `CHANGELOG.md`, or its commits, name a milestone of Phase 1 (M01 to M17, M68 to M70):
0.2.2 (M01), 0.2.3 (M02), 0.2.4 (M03), 0.2.5 (M04 to M12, M16, part of M68, M69), 0.2.6 (M68), 0.2.7 (M14), 0.2.8 (M17) and
0.3.9 (M15, M70).

```bash
node scripts/patch-cycle-time.mjs --ahead 3 \
  --tags v0.2.2,v0.2.3,v0.2.4,v0.2.5,v0.2.6,v0.2.7,v0.2.8,v0.3.9
```

| Patch | Commits | Earliest commit | Built on | Tagged | From its earliest commit | From the commit it was built on |
| --- | --- | --- | --- | --- | --- | --- |
| 0.2.2 | 8 | 2026-11-29T16:18:46+01:00 | 2026-11-29T16:17:28+01:00 | 2026-11-30T08:40:41+01:00 | 16.4 h | 16.4 h |
| 0.2.3 | 11 | 2026-11-29T22:22:44+01:00 | 2026-11-29T22:21:54+01:00 | 2026-11-30T08:42:33+01:00 | 10.3 h | 10.3 h |
| 0.2.4 | 7 | 2026-11-30T08:42:41+01:00 | 2026-11-30T08:41:17+01:00 | 2026-12-05T19:31:03+01:00 | 5.5 days | 5.5 days |
| 0.2.5 | 7 | 2026-12-05T19:07:48+01:00 | 2026-11-30T08:48:01+01:00 | 2026-12-05T19:51:23+01:00 | 0.7 h | 5.5 days |
| 0.2.6 | 4 | 2026-12-05T19:13:04+01:00 | 2026-12-05T19:07:48+01:00 | 2026-12-05T20:00:49+01:00 | 0.8 h | 0.9 h |
| 0.2.7 | 5 | 2026-12-05T19:13:18+01:00 | 2026-12-05T19:13:18+01:00 | 2026-12-05T20:08:38+01:00 | 0.9 h | 0.9 h |
| 0.2.8 | 23 | 2026-12-05T19:17:24+01:00 | 2026-12-05T19:17:24+01:00 | 2026-12-05T20:19:37+01:00 | 1.0 h | 1.0 h |
| 0.3.9 | 206 | 2026-12-24T14:43:51+01:00 | 2026-12-24T13:31:31+01:00 | 2026-12-31T14:30:13+01:00 | 7.0 days | 7.0 days |

| 8 patches | p50 | p80 | p85 | p95 |
| --- | --- | --- | --- | --- |
| From its earliest commit | 1.0 h | 5.5 days | 5.5 days | 7.0 days |
| From the commit it was built on | 10.3 h | 5.5 days | 5.5 days | 7.0 days |
| 3 patches in a row (10000 draws, seed 20261231) | 6.3 days | 12.5 days | 12.5 days | 16.4 days |

## All twenty patches, as a check

The same command with every tag from `v0.2.2` to `v0.3.10`:

| 20 patches | p50 | p80 | p85 | p95 |
| --- | --- | --- | --- | --- |
| From its earliest commit | 16.4 h | 7.0 days | 7.3 days | 16.2 days |
| From the commit it was built on | 2.4 days | 7.4 days | 9.3 days | 16.2 days |
| 3 patches in a row (10000 draws, seed 20261231) | 12.1 days | 21.7 days | 23.3 days | 30.6 days |

## Ranges for Phase 2

On 2026-12-31 three milestones of Phase 2 still have open boxes in `ROADMAP.md`: M25, M33 and M66. Read as three patches, one after the other:

| What | p50 | p80 | From |
| --- | --- | --- | --- |
| One patch of Phase 2 | 10.3 h | 5.5 days | the eight patches |
| The three that are left | 6.3 days | 12.5 days | the eight patches |
| One patch, checked | 2.4 days | 7.4 days | all twenty |
| The three that are left, checked | 12.1 days | 21.7 days | all twenty |

For the three together the second source gives almost twice as long. Whoever plans should take the longer one.

## What these figures do not say

- **They are calendar time**, nights and pauses included. They say nothing about hours worked, and nothing about a person.
- **The start is inferred, not recorded.** In 0.2.5 ten milestones and parts of two more arrived as one commit: from that
  commit it took 0.7 hours, from the one before it 5.5 days. 0.2.6, 0.2.7 and 0.2.8 were cut out of the same work on the same
  day, so their hour is the time of the cut, not of the work.
- **0.2.4 and 0.2.5 cover the same five days**, so the longest values of the sample are not independent.
- **Patches differ in size**: from 4 to 206 commits. Later releases group many milestones.
- **M13 has no patch of its own in the sample**, and the flow checks of M73 are not in a tagged release yet.
- **Waiting for people is not in here.** A box that needs a review, an account or a paid run takes as long as that takes.
- Fewer than six complete weeks were observed, so there is no forecast from weekly throughput.

Measure again at each release: the command is the one above, with the new tag added.
