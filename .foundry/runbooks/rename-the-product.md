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

**Status.** The tree was carried across with 0.3.5 on 2026-12-24. What is left is the open branches: use
`cross.sh`, below.

## When to use

- Once, on the release branch that carries the rename.
- On every branch opened before the rename, before it is merged with the renamed `main`: `cross.sh`.
- When `rename.mjs --check` is red in CI.

## When not to use

- Not on a project that uses the plugins: that is `migrate`, run by the person who owns it.
- Not for the state folder of this repository, nor for the files that decide the gates
  (`config.json`, `overrides.json`, `approvals.json`): a person changes those, last.

## Preconditions

- Clean tree, in a worktree of its own.
- The kernel work of the release is final and merged. The script refuses to run while a file named in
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

## An open branch

Do not run the steps above by hand on a branch. From the repository:

1. `scripts/rename/cross.sh <branch>` makes a worktree and a local branch `x/<branch>`. The original branch
   is only read, and nothing is pushed. `origin/<branch>` works too.
2. Exit 3 is a list for a person. Solve it in that worktree, `git add` each file, then
   `scripts/rename/cross.sh --continue <branch>`.
3. When it lists hook code, read that diff first, then continue with `--hooks-read`.
4. Read the lines under `READ:`. They name the state folder or a variable by the new name only, so they
   miss a project that has the old one. Ask `lib/names.mjs` or `lib/state-folders.mjs` instead. Look in
   skills and agents too: the script reads code only. A script that writes there by the new name alone makes
   the second state folder that the gates refuse.
5. Read `BOTH NAMES:`. A line that listed both names on purpose now has the new one twice, and no test need
   fail: take the names from `lib/names.mjs`, and test every name. `OLD FOLDER:` lists the fixtures to move.
6. Run the full checks of `publish-release`, and measure the test count again.

It merges the last `main` under the old name first, then records the renamed tree as a merge of the rename
commit, so the rename itself never conflicts. It generates files once, at the end.

- **Branches built one on another**: cross only the top one.
- **The branch moved after the crossing**: remove the x worktree and the x branch, and start again. git fills
  in the answers given before. Read them.
- **History that must stay out of `main`**: `-m "<subject>"` leaves one commit.
- **A branch built on work that `main` received squashed**: once, `git update-ref refs/cross/squashed <last
  original commit>`, whose tree must equal that of the last old `main`. The script then uses that history
  for the merge and asks for `-m`. The reference is local; do not push it.

## The new address of the site, on the day of the release

From GitHub's documentation, read 2026-12-24: "Managing a custom domain for your GitHub Pages site" and
the REST reference of Pages. Done for 0.3.5 on 2026-12-24, with the repository renamed before the merge and
not after it; the table is kept for the next change of address. The site is published by a workflow,
so a `CNAME` file is ignored and there is none: the domain lives in the repository's settings.

`REPO` is the repository under the name it has at that moment: `REPO=$(gh repo view --json nameWithOwner
--jq .nameWithOwner)`.

Today: `gh api "repos/$REPO/pages"` answers `cname: null`, `build_type: workflow`,
`https_enforced: true`.

| # | Step | Who | A visitor sees |
|---|---|---|---|
| 1 | Verify `federicocalo.dev` in the account's Pages settings (a TXT record) | maintainer | nothing changes |
| 2 | Set the domain: `gh api -X PUT "repos/$REPO/pages" -f cname=emberdoor.federicocalo.dev` | release author | the new address does not open yet. The old one may start to send people there: GitHub's page does not say, so **expect the site to be unreachable until step 3 works** |
| 3 | DNS: `CNAME`, name `emberdoor`, value `fedcal.github.io`, right after step 2 | maintainer | the new address begins to answer as the record spreads, up to 24 hours. The pages are still built with the base of the old address, so expect them without style and with broken links (deduced) |
| 4 | Certificate: `gh api "repos/$REPO/pages/health"` and the settings page | release author | a browser warning on `https://` until it is issued, up to 24 hours |
| 5 | Enforce HTTPS: `gh api -X PUT "repos/$REPO/pages" -F https_enforced=true` | release author | `http://` goes to `https://` |
| 6 | Merge the rename: the build with base `/` goes out | release author | the new site, whole |
| 7 | Rename the repository, after warning the maintainer. Use the new name in the commands from here | release author | links to the old address stop working: accepted by the maintainer |

Never do step 3 before step 2: a record that points at GitHub while no repository claims the domain lets
somebody else publish at that address.

Steps 2 to 6 can leave visitors without a site for hours. Do step 1 days before, and steps 2 to 6 in a
quiet hour, with the rename already approved and green.

**Going back.** Before step 6: `echo '{"cname":null}' | gh api -X PUT "repos/$REPO/pages" --input -`;
the site as built today is at the old address again. The maintainer removes the DNS record **before** that
command, so that it never points at GitHub unclaimed; until both are done the site is unreachable. After
step 6, also revert the merge on `main` through a pull request: that publishes the old build again.

## Rollback

Before the merge: drop the branch. After a release: publish the old names again as a new version with
the map reversed; never move a published tag.

## Known traps

- **git moves a branch's changelog lines into a released section without a conflict**, because the lines
  around them moved there. It happened on all four branches crossed first. `cross.sh` stops and
  writes a proposal.
- **Main's rules stay in the protection code.** A conflict in `write-rules.mjs`, `switchboard-write.mjs` or a
  guard needs a second reader.
- **An address escaped in a regular expression** (`fedcal\.github\.io\/…`) is not the plain address.
  44 tests failed on it in the first trial; the map has a rule of its own.
- **A test that runs a hook inside the checkout** reads the checkout's own state folder. Run it with a
  temporary `cwd`.
- **A description gets longer** with the longer name: `check-meta` stops at 160 characters.
- **Stubs in the same commit as the move** hide the move from git and break the merge of open branches.
- **The DNS record never comes before the domain in the repository's settings.** See the table above.
- **`site/` on `main` publishes at once**, so pictures and texts of the new name are merged only
  together with the rename.

## Definition of done

- [ ] `--check` is clean and runs in CI
- [ ] full suite, asset validation and site build green on the renamed tree
- [ ] script, generated files and stubs are separate commits
- [ ] hook diff read by somebody who did not write it

## Changelog

- 2026-12-24: `BOTH NAMES` and `OLD FOLDER`; the diff to read before `--hooks-read` was printed empty.
- 2026-12-24: `cross.sh` for open branches, after four crossings; status after 0.3.5.
- 2026-12-24: written after the second trial.
