---
title: Keep GitHub issues and milestones in step with ROADMAP.md
trigger: sync roadmap, roadmap to github, github issues out of date, roadmap milestones, apply roadmap sync, roadmap-sync workflow, drift
owner: maintainer
lastVerified: 2026-12-24
risk: medium
---

# Keep GitHub issues and milestones in step with ROADMAP.md

`ROADMAP.md` is the source of truth. `scripts/github-roadmap-sync.mjs` turns it into GitHub
milestones (the §5.12 table), a small label set, and one issue per roadmap item: every
`#### Mnn · title` milestone, every Track E item `E1`–`E9`, every Track V test `V1`–`V12`.
`.github/workflows/roadmap-sync.yml` runs it so the two never drift apart.

**Status.** The tool has been applied: 168 roadmap issues existed on 2026-12-24 and the workflow runs on every push
to `main` that touches `ROADMAP.md`. The parser, planner and CLI are covered by
`plugins/emberdoor-core/test/github-roadmap-sync.test.mjs`, including the trusted-author, write-ceiling
and workflow rules below.

## When to use

- After editing `ROADMAP.md` (the workflow does it on push to `main`; run it by hand only to catch up).
- When the workflow's dry run on a pull request, or the `apply` job, is red because of **drift**.
- Before a release, to confirm GitHub shows the roadmap as it stands (see `publish-release`).
- When a later revision adds milestones: no code change is needed, see "Revisions" below.

## When not to use

- Do not edit issue bodies or tick boxes on GitHub to record progress. They are overwritten. Tick the
  box in `ROADMAP.md`.
- Not for Projects v2: the sync does not write projects. `scripts/project-fill.mjs` does
  (see `publish-release` step 12).
- Not for deleting anything. The tool never deletes a milestone, label or issue and never sets a due date.

## Parameters

| Name | Value |
|---|---|
| `REPO` | `fedcal/emberdoor` (resolved by `gh`, or `--repo owner/name`) |
| `ROADMAP` | `ROADMAP.md`, or the path of the revision being previewed |

## Preconditions

1. `gh auth status` is authenticated. The token needs `repo` scope (writes: labels, milestones, issues).
   In Actions the built-in token with `issues: write` is enough.
2. `node --test plugins/emberdoor-core/test/github-roadmap-sync.test.mjs` passes.
   `--apply` writes only with a token that can write issues: the repository owner running `gh` locally,
   or the workflow's `GITHUB_TOKEN`.
3. The roadmap parses: the dry run below must not exit 2.

## Steps

### 1. Dry run (writes nothing)

```bash
node scripts/github-roadmap-sync.mjs ROADMAP.md            # human-readable plan
node scripts/github-roadmap-sync.mjs ROADMAP.md --json     # the same as JSON (add --bodies for issue bodies)
node scripts/github-roadmap-sync.mjs ROADMAP.md --show M82 # one issue's body as it would be written
```

Exit 0: no drift. Exit 1: drift (see below). Exit 2: could not measure (`gh` missing or not
authenticated, roadmap unreadable or unparsable). **Gate:** read the plan. Check the milestone
actions against §5.12, the label list, the per-phase issue counts, the "closed as completed" ids
(every one must have all exit boxes ticked) and "NOT MAPPED".

### 2. Apply

```bash
node scripts/github-roadmap-sync.mjs ROADMAP.md --apply
```

**Write ceiling.** `--apply` counts every planned write (labels, milestones, issue creates, updates and
closes). Above `--max-writes` (default 25) it prints the count, writes nothing and exits 2. A roadmap
merge that changes many issues at once, such as a new body template or a new revision, is legitimate:
read the dry run, then raise the ceiling on purpose with `--max-writes N` or `--allow-bulk`. The workflow
passes 300 (raised from 60 on 2026-12-08, by the maintainer); a manual run takes a lower ceiling from its
`max_writes` input (Actions, Roadmap sync, Run workflow), and the workflow rejects a value above 300 or
one that is not a whole number before the script runs. After three consecutive failed writes the run stops and exits 1; re-run to resume. A manual
run is applied only on `main`; on any other ref the apply job is skipped.

Order: milestones (create, retitle), labels (`--force`), issues (create, edit, close), the §5.12 close
rows, then milestones that must close. Calls are sequential with a 400 ms pause (`--delay`), and a
rate-limit error is retried with backoff. A failed step is printed and the run continues; it exits 1
and lists the failures. **Re-running resumes**: the plan is recomputed from GitHub each time and
the sync's own issues are matched by the id at the start of the title (see "Which issues are the
sync's own"), so nothing is duplicated.

### 3. Verify, twice

```bash
node scripts/github-roadmap-sync.mjs ROADMAP.md   # must print "Nothing to change" and exit 0
gh issue list --state all --limit 500 --json number,title,state,milestone --jq 'length'
gh api repos/fedcal/emberdoor/milestones --jq '.[] | "\(.title) open=\(.open_issues) closed=\(.closed_issues)"'
```

**Gate:** the second dry run changes nothing. If it does, the tool is not idempotent: that is a defect
to fix, not a quirk to document.

## Revisions

A revision of the roadmap (for example 2e, which adds M92 and later and a
`Revision 2e — Owned disciplines, evidence and trust` GitHub milestone) needs no code change. The
parser reads the §5.12 table for milestone titles, ids, `labelled` clauses and `#N becomes En` hints,
and takes every `#### Mnn · …` heading. Preview first:

```bash
node scripts/github-roadmap-sync.mjs path/to/revised/ROADMAP.md
```

An item that has a section but no id in the §5.12 table gets **no issue** (this is how "no issue for
M107 until it has requirements" is honoured) and is listed under NOT MAPPED.

## What the sync decides

| Roadmap | GitHub |
|---|---|
| §5.12 row | milestone with that title; created, or the existing one retitled (by the old title in the row, or by the text before ` — `); no due date; never deleted |
| `#### Mnn · title` | issue `Mnn · title`, label `type:milestone`, `phase:N` or `track:v` or `rev:<id>` |
| Track E item `En` | issue `En · title`, `type:evidence`, `track:e`; its own checkbox is the exit box |
| Track V row `Vn` | issue `Vn · test`, `type:validation-test`, `track:v`, the thresholds verbatim; it has no boxes, so its state is never touched |
| all exit boxes ticked | issue **closed as completed** |
| any box unticked | issue open |
| "proposed, not decided" | `status:proposed` |
| `Mnn labelled X` in §5.12 | label `X` (M82 gets `sev:1`) |

## Trusted authors and foreign issues

The sync reads, matches, rewrites and counts only issues created by a **trusted author**: the
repository owner (read at run time from `gh repo view --json owner`), `github-actions`, and any login
given with `--trusted-author` (repeatable or comma separated). `app/github-actions`,
`github-actions[bot]` and capitals are the same identity. The 129 issues created by the maintainer's
local `gh` and the ones the workflow creates are therefore all matched, and #11, #12 and #13 are
matched through the §5.12 hints because the maintainer wrote them. Against an organisation-owned
repository the owner is the organisation: pass the maintainer with `--trusted-author`.

A title, a label or the `<!-- roadmap-sync:ID -->` comment proves nothing, since anyone can type them.
An issue by anyone else whose title starts with a roadmap id is listed under **FOREIGN ISSUES USING A
ROADMAP ID (ignored)**. That heading never fails a run. It means someone else opened an issue named like a
roadmap item, and the sync did not adopt, rewrite or count it. What to do: read it; if it is a real
report, retitle it without the id; if it is a squat, close or delete it. If the sync created the real
issue for that id, nothing else is needed. If the id has no roadmap issue yet, the sync creates its own.

## Which issues are the sync's own

Among trusted authors, an issue belongs to a roadmap id only if its title starts with the id **and** it
carries the `roadmap` label or the `<!-- roadmap-sync:ID -->` body marker for that id. The sync writes
both. A bug titled `M94: …` is not the roadmap item: it is listed under **TITLED LIKE A ROADMAP ITEM,
NOT THE SYNC'S (ignored)**, which never fails a run, and it can never be a duplicate or an orphan (#254).
Issues named by number in §5.12 are still matched by that number. To hand an existing issue to the sync,
add the `roadmap` label before the first apply; without it the sync creates a second issue.

## Drift (exit 1): the roadmap wins, a human decides

The tool reports these and does not overwrite them:

| Drift | Meaning | Fix |
|---|---|---|
| `orphan` | an issue titled with a roadmap id the roadmap no longer has | restore the item in the roadmap, or close the issue by hand |
| `closed-unticked` | closed on GitHub while the roadmap still has unticked boxes | reopen it, or tick the boxes in `ROADMAP.md` if the work is done |
| `duplicate-id` | two of the sync's own issues start with the same id | read both first. A true duplicate: close it, and remove its `roadmap` label and marker. A bug or task wrongly labelled `roadmap`: remove the label. The tool skips that id until then, and the dry run on every pull request fails |
| `id-conflict` | the issue named in §5.12 (`#13 (it is M64)`) already carries another id | retitle it by hand or fix the row |

## Rollback

Nothing is deleted by the tool, so there is nothing to restore. To undo an apply: close or relabel the
issues by hand (`gh issue close N`, `gh issue edit N --remove-label roadmap`), and retitle a milestone
back with `gh api repos/fedcal/emberdoor/milestones/N -X PATCH -f title='...'`. Do not delete labels:
they carry history.

## Known traps

- **The links point at the default branch.** Each issue body links to `ROADMAP.md#<anchor>` on `main`.
  Until the roadmap revision is merged to `main` the anchors of its new sections resolve to nothing.
  Apply from `main`, not from a branch.
- **Body edits on GitHub are lost.** That is intended; the footer says so. Put comments in comments.
- **Anchors follow GitHub's rule, not ours.** `· ` becomes a double hyphen and `.` and `/` vanish. The
  tool computes them (`slugify` in `scripts/lib/roadmap-parse.mjs`); if a heading is renamed, the old
  link breaks and the next sync rewrites the body.
- **Matching is by id prefix in the title, on the sync's own issues only.** Retitle one away from
  `Mnn · ` and the next apply creates a new one. Never do that by hand.
- **`gh issue list` shows labels as objects.** The tool normalises them; a fake state for tests goes through `--existing`.
- **A foreign issue never blocks, but it can be confusing.** Two issues titled `M01 · ...` (the roadmap's
  and someone else's) can both be listed in a search; the roadmap's has the `roadmap` label, the
  milestone, and an author you trust.
- **A label name in a §5.12 row** must match `^[A-Za-z0-9][A-Za-z0-9:._-]*$`; otherwise the sync exits 2
  naming the roadmap line (a leading `-` would be read by `gh` as a flag).
- **The plan in the pull-request job summary** is fenced with more backticks than any run inside it,
  because existing issue titles are untrusted text.
- **Workflow permissions.** `apply` runs with `issues: write` and `contents: read` only. The pull-request
  job is read-only, so a fork cannot write. GitHub's own `GITHUB_TOKEN` cannot read or write Projects v2.
- **No telemetry, no secrets.** The only credential is the built-in `GITHUB_TOKEN` (`GH_TOKEN` in the job).

## Definition of done

- `node scripts/github-roadmap-sync.mjs` exits 0 and prints "Nothing to change".
- The `Roadmap sync` workflow is green on `main` for the commit that last touched `ROADMAP.md`.
- Every issue closed by the sync has all its exit boxes ticked in the roadmap.
- NOT MAPPED lists nothing unexpected.

## Changelog

- 2026-12-24 - A title prefix is no longer an identity (#254): only labelled or marked issues are matched.
  Verified: unit tests, and the `--json --bodies` plan against the live repository was the same before and
  after apart from the new, empty `unmarked` list.
- 2026-12-17 - `duplicate-id` fix corrected: retitle a real issue, close only a true duplicate. Verified:
  after retitling #263 the dry run against the live repository reported no drift.
- 2026-12-08 - Hardened after a security review: trusted authors, write ceiling, apply only on `main`,
  job timeouts, fenced summary, label-name check. Verified: unit tests and a dry run against the live
  repository.
- 2026-12-08 - Created with the tool. Verified: dry run against the live repository and offline, 31 unit
  tests. Not verified: `--apply`, and the workflow on GitHub.
