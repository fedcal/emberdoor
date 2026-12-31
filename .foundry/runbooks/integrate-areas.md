---
title: Join reviewed work branches into one release branch
trigger: integrate areas, join branches, wave integration, merge the waves, grouped release, integrare i rami
owner: maintainer
lastVerified: 2026-12-31
risk: medium
---

# Join reviewed work branches into one release branch

Proposal, written from the two joins of 2026-12-31 (the 0.4.0 and 0.4.1 groups). Cutting the release
itself is the runbook `publish-release`.

## When to use

Several branches, each with a ledger and a review by a second reader, go into one release.

## When not to use

A single branch with its own pull request. A branch with no review.

## Parameters

- `<base>`: the commit the group starts from.
- `<branches>`: the exact commits approved, in the order to merge them.

## Preconditions

- A clean worktree of your own, on a new local branch from `<base>`.
- For each branch: its ledger and the last verdict of its review.

## Steps

1. `git merge --no-ff <commit>` one branch at a time. Merge the commit that was approved, not the
   branch name.
2. In conflicts keep both sides' intent. Generated pages: take either side and generate again.
3. Tick in `ROADMAP.md` only what the ledger claims and the review confirms, with a `Met:` note.
   Never reword a box.
4. Fix the progress table from the lines `node site/scripts/gen-roadmap.mjs` reports.
5. Write the changelog under `[Unreleased]`, and search the pages for sentences the work made false
   ("no ... yet", "none ships").
6. A new plugin: `OWN_PLUGINS` in `lib/names.mjs` and every byte-identical copy of that file,
   `OWN_AGENTS`, `site/src/data/departments.json` (drop the planned line, add the group and the
   sentence), the version of the group, then `node scripts/hook-integrity.mjs --write`.
7. `node scripts/gen-plugin-readmes.mjs`, `node site/scripts/run-gen.mjs`, then `--check`,
   `node plugins/emberdoor-core/bin/emberdoor.mjs memory index`.
8. `node scripts/validate-assets.mjs` and `node scripts/rename/rename.mjs --check`.
9. Run the tests of every plugin that reads a touched file. Commit.

## Gates

- After all branches: `node site/scripts/refresh-test-count.mjs` (the full suite), the test count
  typed by hand in both READMEs and both `why-emberdoor.md` pages, the site build and
  `npm run check:links`.
- A gate that refuses a command: stop that step, write the exact refusal in the ledger, hand it
  back and do the rest.

## Rollback

Nothing leaves the machine. `git merge --abort` for a merge not committed; for a committed one,
start a new branch from the commit before it.

## Known traps

- Two branches adding one file with different content (`lib/kernel.mjs`): both loaders are needed,
  and a test may hold one of them identical across plugins.
- Two branches changing one behaviour of one plugin: each passes alone and fails joined.
- A shell loop or a variable as the target of a write can be refused by `emberdoor-config-write`.
  Write each path in full.
- `git ls-files 'plugins/*/names.mjs'` also lists the stubs under the old plugin names. Do not copy
  over them.
- A script that fixes counts from the validator writes wrong numbers if the tree is wrong when it
  runs. Look at the plugin count first.
- A dependency range of `^0.4.0` is refused until the kernel's version is 0.4.0: the ranges move
  with the version bump.
- A `Met:` note or a kept output that names the state folder can fail the rename check. Records and
  frozen data sets go under `historyPaths` in `scripts/rename/map.json`.
- An environment variable new to the code needs an entry in `site/scripts/gen-environment.mjs`, a
  new skill one in `site/scripts/data/skill-examples.json`.
- A branch that changes `scripts/heavy.sh` is not merged while a run is going through it.
- A review can number boxes by its own list, not by the lines of `ROADMAP.md`.

## Definition of done

- Every branch merged or named as blocked with the reason.
- Validator, rename check, `run-gen --check`, full suite, site build and link check pass.
- The boxes and the total come from a recount of `ROADMAP.md`.

## Changelog

- 2026-12-31: first proposal.
