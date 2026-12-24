---
title: Carry the tree, or an open branch, across the change of name
trigger: rename the product, change of name, rename.mjs, stray name check, bring a branch across the rename, stubs at the old paths
owner: maintainer
lastVerified: 2026-12-24
risk: high
---

# Carry the tree, or an open branch, across the change of name

`scripts/rename/map.json` is the one source of the change of name: what changes, what stays and why.
`rename.mjs` reads it to preview, to rewrite and to check. ADR 0012 has the decision.

**Status.** Run twice on a throwaway branch. Not run yet on the release branch.

## When to use

- Once, on the release branch that carries the rename.
- On every branch opened before the rename, before it is merged with the renamed `main`.
- When `rename.mjs --check` is red in CI.

## When not to use

- Not on a project that uses the plugins: that is `migrate`, run by the person who owns it.
- Not for the state folder of this repository, nor for the files that decide the gates
  (`config.json`, `overrides.json`, `approvals.json`): a person changes those, last.

## Preconditions

- Clean tree, in a worktree of its own.
- The security fix of the release is final and merged. The script refuses to run while a file named in
  `requires` spells the old name instead of reading `lib/names.mjs`.
- `site/node_modules` is installed (`npm ci` in `site/`).

## Steps

1. Preview, and read what is kept: `node scripts/rename/rename.mjs --inventory`.
2. Rewrite, and commit **only** what the script wrote: `node scripts/rename/rename.mjs --apply`.
3. Check: `node scripts/rename/rename.mjs --check` prints `clean`.
4. Read the diff of `plugins/*/hooks` and `plugins/*/lib` yourself. Only then run
   `node scripts/hook-integrity.mjs --write`.
5. Run the commands of `regenerate` in the map, in order, and commit. Run `npm run gen` once more and
   commit again: page dates come from history.
6. Stubs, in a commit of their own: `node scripts/rename/stubs.mjs --write`.
7. All local checks of `publish-release`, from a clean tree.
8. Merge with a merge commit. Never squash: git then sees the moves.

For an open branch: merge the last `main` before the rename into it, run steps 2 to 5, then merge the
renamed `main`.

## Rollback

Before the merge: drop the branch. After a release: publish the old names again as a new version with
the map reversed; never move a published tag.

## Known traps

- **An address escaped in a regular expression** (`fedcal\.github\.io\/…`) is not the plain address.
  44 tests failed on it in the first trial; the map has a rule of its own.
- **A test that runs a hook inside the checkout** reads the checkout's own state folder. Run it with a
  temporary `cwd`.
- **A description gets longer** with the longer name: `check-meta` stops at 160 characters.
- **Stubs in the same commit as the move** hide the move from git and break the merge of open branches.
- **The address of the site** must not be published before its DNS record resolves.
- **`site/` on `main` publishes at once**, so pictures and texts of the new name are merged only
  together with the rename.

## Definition of done

- [ ] `--check` is clean and runs in CI
- [ ] full suite, asset validation and site build green on the renamed tree
- [ ] script, generated files and stubs are separate commits
- [ ] hook diff read by somebody who did not write it

## Changelog

- 2026-12-24: written after the second trial.
