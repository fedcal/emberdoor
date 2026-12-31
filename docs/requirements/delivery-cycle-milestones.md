# The slices of the delivery cycle, and where they are now (2026-12-24)

The slices written here on 2026-12-24 are milestones **M152 to M164** of [`ROADMAP.md`](../../ROADMAP.md), §5.21. The full
text of each one (outcome, scope, what the user configures, exit criteria, owner, dependencies, what happens if it is not
met) is there and only there, so that two copies cannot disagree. This page keeps the names used before, and who must open
which account.

Requirements: [`delivery-cycle.md`](delivery-cycle.md). Architecture:
[ADR-0009](../adr/0009-record-and-check-delivery-on-the-users-platforms.md), **proposed**.

## From the old names to the milestones

| Name used while writing | Milestone | Title |
|---|---|---|
| DC-1 | M152 | say what is missing, what is not enforced, and what will cost |
| DC-2 | M153 | one record of every task and release |
| DC-3 | M154 | refuse to promote what was not tested |
| DC-4 | M155 | deploy a pull request to development and test it there |
| DC-5 | M156 | accept, approve, release, and come back |
| DC-6 | M157 | from requirements to Jira, and to a developer's machine |
| DC-7 | M158 | notices in Slack and Teams, from the vendors' apps |
| DC-8 | M159 | start a project and give each task its own data |
| DC-9 | M160 | the same rules for .NET |
| DC-10 | M161 | the same rules on GitLab and Azure DevOps |
| DC-11 | M162 | what the desktop application reads from the cycle |
| none | M163 | the closing trial, by script |
| DC-0 | M164 | the closing trial, with real accounts |

## The order changed

DC-0, the test with real accounts, was written to come first and to stop everything if the platforms alone were
enough. On the same day the maintainer asked for everything to be built first and tried at the end (`ROADMAP.md` §7.2,
D132). So the slices are built now, on a decision record that is still proposed; the trial by script (M163) and the one
with real accounts (M164) come last. They block the first release of the cycle that is not experimental, not the building (`ROADMAP.md` D-next, 2026-12-31). The rule for stopping is
kept, and the maintainer applies it (Q193).

## Accounts, and what each one is for

Every cost is the user's (D122). Here the user is the maintainer, for the pilot.

| Milestone | Accounts the maintainer must open | Spends money |
|---|---|---|
| M152 | none new: a read-only GitHub token for one box | no |
| M153, M154, M162, M163 | none | no |
| M155, M156 | a pilot repository and a place to run it | CI minutes, if private |
| M157 | a Jira site with a read-only service account | no |
| M158 | a Slack workspace; a Teams team | no |
| M159 | the pilot repository | **yes**: one full run, with a limit set before |
| M160 | none | CI minutes, if private |
| M161 | GitLab and Azure DevOps | their plans, if approvals are to be tried |
| M164 | Jira on a paid plan, GitHub, Slack | **yes**: about a month of Jira and some use of a model (Q186) |

What needs no account can be built and proven now. Every exit box in the roadmap says which of the two it is.
