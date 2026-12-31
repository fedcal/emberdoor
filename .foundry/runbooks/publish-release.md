---
title: Publish an Emberdoor release to GitHub and Pages
trigger: publish, release, pubblicare, deploy docs, ship emberdoor, tag a version, next release, cut a release, deploy runbook, bump version
owner: maintainer
lastVerified: 2026-12-25
risk: high
---

# Publish an Emberdoor release

The routine release of `fedcal/emberdoor`, top to bottom: version number, release branch, lockstep
bump, local gates, pull request, merge, tag, `Release` workflow, roadmap sync, board, local update.
The path below was first executed on 2026-12-08 for 0.3.0 and followed again on 2026-12-24 for 0.3.5
and on 2026-12-25 for 0.3.6 (tag, `Release` workflow, roadmap sync, board). Anything never seen running is marked **unverified**
or **not run** where it appears.

The first publication (git init, repository creation, enabling Pages) happens once and lives in the
separate runbook `first-publication`. Do not use it for a release.

## When to use

Publishing a new version of Emberdoor from the existing repository: merging a release branch to `main`,
tagging it, and letting Pages, the per-plugin tags, the GitHub release and the smoke install follow.

## When not to use

- Documentation-only edits that need no version: they deploy through `.github/workflows/docs.yml` when
  their pull request is merged into `main`, with no tag.
- The repository or its Pages site does not exist: that is `first-publication`.
- Only the GitHub issues need to follow `ROADMAP.md`: that is `sync-roadmap-to-github`.
- Local experiments: nothing here is reversible from the public side once someone has fetched it.

## Parameters

| Name | Value |
|---|---|
| `REPO` | `fedcal/emberdoor` |
| `VERSION` | the number being released, `X.Y.Z` without the `v`, worked out in step 1 |
| `TAG` | `v$VERSION` |
| `PAGES_URL` | `https://emberdoor.federicocalo.dev` |
| `MAIN` | the main checkout, the first line of `git worktree list` |
| `REL` | the release worktree, `$MAIN/.claude/worktrees/rel-<digits of VERSION>`, e.g. `rel-030` for 0.3.0 |
| `PR` | the pull request number, known after step 5 |
| `RUN_ID` | a workflow run id, read from `gh run list` |

Shell state does not carry from one command call to the next. Set the parameters again at the top of
every call that uses them:

```bash
REPO=fedcal/emberdoor; VERSION=X.Y.Z; TAG="v$VERSION"; PAGES_URL=https://emberdoor.federicocalo.dev
MAIN=$(git worktree list --porcelain | sed -n '1s/^worktree //p'); REL="$MAIN/.claude/worktrees/rel-XYZ"
```

(`X.Y.Z` and `rel-XYZ` are the two values to type; everything else is fixed.)

**Authorization (maintainer decision, 2026-12-06).** A release is authorized once CI is green, with no
per-release confirmation; every confirmation step in this runbook is satisfied by that standing
authorization. It does not waive any gate. The release report must still list what shipped: version,
the `[X.Y.Z]` changelog bullets, tag, release URL.

## Preconditions

Each must be independently confirmed before step 1.

1. `gh auth status` reports an authenticated account with `repo` and `workflow` scopes.
2. `git -C "$MAIN" fetch origin` succeeds and `git -C "$MAIN" log -1 --format=%H origin/main` is the
   commit you mean to release on top of.
3. The work to release is merged (or ready to merge) into one branch, and its `CHANGELOG.md`
   `## [Unreleased]` section lists what ships.
4. `claude --version` is not newer than the pin in `.github/workflows/validate.yml` unless the tree
   uses something newer and you move the pin in the same release (trap 12).

## Rules that hold at every step

- **Where the four checks run.** On a work branch, run only the tests you touched. Before anything
  merges into `main`, all four checks must pass: `validate-assets`, the rename check
  (`node scripts/rename/rename.mjs --check`), all the tests, the site build.
- **Read exit codes, not messages.** `git merge` and `git merge-tree` print in the user's language (on
  an Italian system the word is `CONFLITTO`), so searching for `CONFLICT` finds nothing and looks clean.
  `git merge-tree --write-tree <ref-a> <ref-b>` exits `0` when clean and `1` on a conflict.
- **Job logs through the API.** `gh api repos/fedcal/emberdoor/actions/jobs/<job id>/logs` exits `1`
  with "the response contains terminal escape sequences". Add `--allow-escape-sequences` and send the
  output to a file.

## GitHub protections (in force since 2026-12-24)

Read them again with `gh api repos/fedcal/emberdoor/rulesets` and
`gh api repos/fedcal/emberdoor/actions/permissions` before a release.

| Protection | Effect on a release or a contribution |
|---|---|
| Ruleset `main-integrity` | `main` cannot be deleted or force-pushed. No bypass |
| Ruleset `main-required-checks` | A change reaches `main` only through a pull request with six green checks, including "Unit tests pass on every OS and Node line". The repository admin role can bypass it on a pull request only |
| Ruleset `release-tags` | Tags matching `v*`, `*--v*` and `desktop-v*` cannot be moved or deleted. No bypass |
| Actions policy | Only actions owned by GitHub may run, each pinned by full commit SHA |
| Fork pull requests | Workflows from any outside contributor wait for a maintainer's approval on the pull request page. Read the diff before approving |
| Head branches | GitHub deletes the branch when its pull request is merged |

## Steps

### 1. Decide the version number

The rule (ADR-0007, decision D46, 2026-12-08): after patch `.10` the minor rolls over. The sequence
is 0.2.9, 0.2.10, 0.3.0, 0.3.1 ... 0.3.10, 0.4.0, so a minor holds releases `.0` to `.10` and there is
no `0.2.11`. A version never marks a roadmap phase; phases are named in the roadmap. Superseded
history: until 2026-11-29 a patch meant a milestone and a minor a finished phase (ADR-0001, in part).

```bash
git -C "$MAIN" tag --list 'v*' --sort=-v:refname | head -3
```

(That listing command was not run in the 0.3.0 session; it only lists tags.) Take the newest tag and
apply the rule. Patch below 10: add one to the patch. Patch is 10: next minor, patch 0.

**Gate 1.** Write `VERSION` down before the bump commit. Renumbering a merged release costs a second
pull request (trap 5).

At a minor bump (patch 0) the verticals' `emberdoor-core` range is rewritten in the bump commit
(`^0.3.0` now, `^0.4.0` at the next minor); step 3 lists the places.

### 2. Integrate the work into one release branch, in a worktree

```bash
git -C "$MAIN" fetch origin
git -C "$MAIN" worktree add -b "release/$VERSION" "$REL" origin/main
git -C "$REL" merge --no-ff <work-branch>      # once per work branch; <work-branch> is a real branch name
```

Expected: the worktree exists on branch `release/X.Y.Z` at `origin/main`, and each merge ends with
exit `0`, or with exit `1` and conflicts you resolve. **Commit the merge first, then run the
generators, then amend**: the generators read dates from git history, so they need the merge commit.
The block below is **unverified** as a sequence: the order is the rule, these exact commands were not
run together.

```bash
git -C "$REL" commit --no-edit                                 # only after resolving conflicts
(cd "$REL/site" && npm ci && npm run gen)
git -C "$REL" status --short                                   # STOP if anything but generated files is listed
git -C "$REL" add -A && git -C "$REL" commit --amend --no-edit
(cd "$REL/site" && npm run gen:check)                          # expect exit 0; it runs in site/
```
 Conflicting `## [Unreleased]` sections of `CHANGELOG.md` are merged by
heading: keep one `## [Unreleased]` and every bullet that is new (trap 9). A worktree keeps the main
checkout free for the later fast-forward.

If a sub-agent produced part of the work with `isolation: worktree`, it may have committed on its own
`worktree-agent-<id>` branch instead of the worktree you named (trap 11). Merge the branch it reports.

### 3. Lockstep bump, in `$REL`

All plugins and the marketplace move to `VERSION` in one commit.

1. `version` in each of the `plugins/*/.claude-plugin/plugin.json`, and `metadata.version` in
   `.claude-plugin/marketplace.json`. `grep -n '"version"' plugins/*/.claude-plugin/plugin.json`
   lists them (skip the `emberdoor-core` dependency lines, which hold a range).
2. **Only at a minor bump:** rewrite every `"version": "^X.Y.0"` range in the verticals'
   `plugin.json`, and the places that print the range: `AUTHORING.md` (the manifest example),
   `site/src/content/docs/{en,it}/concepts/architecture.mdx`, `reference/authoring.md`,
   `reference/compatibility.md`, `start/updating.md`, `project/faq.md`, `project/releasing.md`, and the
   comment in `scripts/release-tags.mjs`. Check:

   ```bash
   grep -h '"version": "\^' "$REL"/plugins/*/.claude-plugin/plugin.json | sort -u   # expect exactly one line, the new minor
   ```
   **At a patch bump too:** `node scripts/release-tags.mjs --check` exits `1` when a range still allows a published core that cannot read a pack format or a register rule the plugin ships: raise that range to `VERSION`. It needs the tags (`git fetch --tags`).
3. `CHANGELOG.md`: turn `## [Unreleased]` into `## [X.Y.Z] — YYYY-MM-DD` and add an empty
   `## [Unreleased]` above it. Compare the new section with every earlier released section and delete
   each bullet already released (trap 9). The two site changelog pages are generated from this file
   (step 4); never edit them by hand.
4. Present-tense version statements: `ROADMAP.md` (line 3), the READMEs, the site pages
   `project/security.md`, `project/faq.md` and `index` (EN and IT), and
   `site/src/data/project-status.json`. `grep -rn '<previous version>'` finds them; update only
   statements about the current version, never history or ranges quoted as history. `validate-assets`
   fails on a stale figure, so run it after the bump rather than trusting the grep.
5. Refresh the published test count, in this order: `(cd "$REL/site" && npm ci && npm run gen && npm run refresh:tests)`.
   `gen` runs first because the tests compare the generated pages with their sources; the other order
   gave five false failures on 2026-12-24. Then update the hand-typed figure in `README.md`, `README.it.md` and `site/src/content/docs/{en,it}/start/why-emberdoor.md` (`gen-status` fails until they match; `grep -rn <old count>` finds them).
6. Hook integrity. **Carried over from earlier releases, not exercised on 0.3.0:** when hook code or
   `plugins/emberdoor-core/lib/` changed since the last tag, review the diff, then regenerate and check:

   ```bash
   git -C "$REL" diff "v<previous>"..HEAD -- 'plugins/*/hooks/' plugins/emberdoor-core/lib/
   node "$REL/scripts/hook-integrity.mjs" --write
   node "$REL/scripts/hook-integrity.mjs"            # expect: ok ... match for every plugin with hooks
   ```

   `--write` is a statement that the hook code was read; never run it only to turn the validator green.
   Merging two branches that both touched hook code leaves the manifest stale: regenerate after the
   merge.
7. Commit: `git -C "$REL" commit -am "chore(release): prepare X.Y.Z"`.
8. Write what the release touches, who let it out and the way back (flow F06). It comes after the commit
   of the bump, because it compares `HEAD` with the last published tag:

   ```bash
   (cd "$REL" && node scripts/release-records.mjs --standing <YYYY-MM-DD> --given-by maintainer --security <yes|no> --cannot-undo "<text, or nothing>")
   ```

   `--standing` takes the day on which the maintainer gave the standing instruction to release without a
   yes each time, and `--given-by` the role of who gave it. The record then says "authorised in advance by
   the maintainer, standing instruction of" that day. Only when the maintainer said yes to **this** release,
   write `--approved-by maintainer --approved-on <YYYY-MM-DD>` in place of both. A yes from
   before the day of the last release is refused, because nothing says which version it was for. Add
   `--named <X.Y.Z>` only when the maintainer named this version that day; if not, ask again. Never write a
   yes to one release as `--standing`. **Never write an approval that nobody gave: without either, stop here
   and ask.** Do not change these words in the file: `--check` accepts only the ones that the script writes.
   `--security yes` is for a release that repairs a security fault: the way back then says that the earlier
   version has the fault. In `--cannot-undo` name what a user keeps after going back, for example a
   state file in a newer format. Days are those of your computer's clock, not UTC.

   Read the two files in `docs/records/releases/vX.Y.Z/` and commit them. They hold for the files of
   `plugins/` as they are in that commit: after any later change there, `--check` ends with 1 until you
   run the command again.

### 4. Local gates, from a clean tree

`git -C "$REL" status --porcelain` must print nothing first. Then, with `REL` as the working directory
(use a subshell: `(cd "$REL" && ...)`, never a bare `cd`):

```bash
(cd "$REL" && node scripts/validate-assets.mjs)
(cd "$REL" && node scripts/rename/rename.mjs --check)
(cd "$REL" && node --test --test-timeout=600000 'plugins/*/test/*.test.mjs' </dev/null)
(cd "$REL" && node scripts/gen-plugin-readmes.mjs --check)
(cd "$REL" && node scripts/release-tags.mjs --check)
(cd "$REL" && node scripts/release-records.mjs --check)
(cd "$REL/site" && npm ci && npm run gen && npm run gen:check && npm run build && npm run check:links)
```

Expected, in order:

- `validate-assets`: "All assets conform to AUTHORING.md", no errors.
- `rename.mjs --check`: "rename check: clean". Exit 1 lists each former name left behind.
- Unit tests: `fail 0`. At 0.3.1 the count was 2669 passing; it only grows. The figure is typed by hand in `README.md`, `README.it.md` and the two `start/why-emberdoor` pages, and `npm run gen` fails until they match `npm run refresh:tests` (found on 0.3.1).
- `gen-plugin-readmes --check`: exit 0. If it fails, run it without `--check`, commit, run again
  (two test files fail until the READMEs are regenerated).
- `release-tags --check`: "<number> plugins, marketplace and CHANGELOG agree on X.Y.Z (working tree)".
  Exit 1 names the offending file; exit 2 means nothing could be read.
- `release-records --check`: "the impact, the approval and the way back of X.Y.Z are written". Exit 1 names
  the record that is absent; exit 2 means that the tags are not here (`git fetch --tags`).
- Site: `npm run gen` runs 32 generators; `gen:check` ends clean; the build ends with "Complete!". The
  build runs `check-meta` as part of it; `check:links` is the separate last command and exits 0.

Generators read review dates from git history, and the bump edits generator inputs such as
`marketplace.json`. So after the `chore(release)` commit, run `npm run gen` in `site/` again, commit
the drift, and repeat until `npm run gen:check` is clean **on a clean tree** (trap 10).

**Two runs that reproduce what CI sees and a development machine hides.** Run each once before the
push.

The whole suite in a bare environment, with no `claude` on `PATH` (a CI runner has none) but with `npm`
(a CI runner has it, from `setup-node`; trap 44):

```bash
BARE=$(mktemp -d); mkdir "$BARE/bin" "$BARE/home"; ln -s "$(command -v node)" "$BARE/bin/node"; ln -s "$(command -v npm)" "$BARE/bin/npm"
(cd "$REL" && env -i HOME="$BARE/home" PATH="$BARE/bin:/usr/bin:/bin:/sbin" TMPDIR="${TMPDIR:-/tmp}" sh -c \
  "if command -v claude; then echo 'claude is on PATH: not bare'; exit 2; fi; node --test --test-timeout=600000 'plugins/*/test/*.test.mjs'" </dev/null)
```

`/sbin` is on that `PATH` because macOS keeps `sha256sum` there, and the deploy template tests need it, as
on a runner. `TMPDIR` is passed on because `env -i` would move the temporary folder to `/tmp`, which is not
where a macOS account or runner keeps it.

Expected: exit 0, `fail 0`. Exit 2 means `claude` is still reachable and nothing was measured. A test
that fails only here depends on your machine: fix the test or the code. (The whole suite
passed in this wrapper on 2026-12-25, 9115 of 9115, while 0.3.7 was being prepared.)

Coverage, exactly as the Linux job of `.github/workflows/validate.yml` runs it (copy the floors from
that file if they differ):

```bash
(cd "$REL" && node --test --test-timeout=600000 \
  --experimental-test-coverage --test-coverage-lines=96 \
  --test-coverage-branches=82 --test-coverage-functions=94 'plugins/*/test/*.test.mjs' </dev/null)
```

Expected: exit 0. Under 96% of lines it fails even with `fail 0` (trap 33).

Credential scan, **carried over, not exercised on 0.3.0**: run the exact command of the `secrets` job
in `.github/workflows/validate.yml` against the tree, with no pipe in front of the exit code (trap 13).

**Gate 2.** Every command above is green. A local pass does not replace the pull request matrix
(trap 7); it keeps the matrix from finding what you could have found.

### 5. Push the branch and open the pull request

Write the body to a file first: the shell gates false-block on some texts in inline bodies.

```bash
git -C "$REL" push -u origin "release/$VERSION"
gh pr create --repo "$REPO" --base main --head "release/$VERSION" --title "chore(release): Emberdoor $VERSION" --body-file <path to body file>
```

Expected: the pull request URL; note its number as `PR`. The body lists what ships (the changelog
bullets), the fixed issues, and the gate results. Release pull requests are the only place the full
OS and Node matrix runs before `main`: a push to a non-main branch does not trigger it.

### 6. Wait for every check, then read the table, then merge

```bash
gh pr checks "$PR" --repo "$REPO" --watch --interval 30
gh pr checks "$PR" --repo "$REPO"
```

The second command is the one that counts: read it. At 0.3.0 the green state was **18 pass and
2 skipping** (the two skips are by design). Anything `fail`, `cancel` or `pending` stops here.

- A `cancelled` job with no steps is a runner outage: trap 3. Re-run only that job, do not merge.
- A direct push to `main` is refused by the ruleset. Do not use the admin bypass to merge a red table.
- A failure on the Windows legs only: trap 4.
- `gh run view <id> --log-failed` prints nothing while the run is still in progress.

**Gate 3.** Merge only when the final table has no failing, cancelled or pending row.

```bash
gh pr merge "$PR" --repo "$REPO" --merge
```

One merge into `main` at a time: `validate.yml` cancels the run in progress when another commit lands
on the same branch, and the tag needs a finished, green run.

Merge commit, never squash and never rebase: the tag must sit on the commit CI built. (The `gh` hint
about `gh event listen` that follows is noise.)

### 7. Wait for `Validate` on the merge commit

Merging starts three workflows on `main`: `Documentation` (deploys Pages), `Validate`, `Roadmap sync`.

```bash
git -C "$MAIN" fetch origin
SHA=$(git -C "$MAIN" rev-parse origin/main)
gh run list --repo "$REPO" --branch main --commit "$SHA" --json databaseId,name,status,conclusion
gh run watch --repo "$REPO" <RUN_ID of Validate>
```

Use the **full** SHA: a short one makes `gh run list --commit` return an empty list. Expected: `Validate`
`success`. `Documentation` should also be `success`.

**Gate 4.** Do not tag until `Validate` is `success` on this exact commit. If a macOS leg was
cancelled, trap 3; the aggregate check then fails too. Re-run it and wait again. If it is red for a
real reason, fix it through a new pull request and tag the **new** merge commit, the one with the green
run (0.3.5 was tagged on `8f2d671f`, the merge of the fix in #378, not on the merge of the release
pull request #376).

`Roadmap sync` may be red or refusing at this point: it is handled in step 11 and does not block the tag.

### 8. Verify the published site

```bash
for p in / /en/ /it/ /en/project/roadmap/ /en/project/mission/; do
  printf '%s ' "$p"; curl -s -o /dev/null -w '%{http_code}\n' "$PAGES_URL$p"
done
```

Expected: `200` on all five. Pages deploys at merge, so the site already says "$VERSION" before the tag
exists: that window runs from the merge until step 9 and should be short (trap 5). A `404` just after
`Documentation` succeeds usually clears within five minutes. A `404` on `/` alone: the redirect page
`site/public/index.html` is missing (see `first-publication`, trap 3).

### 9. Tag

```bash
git -C "$MAIN" fetch origin
git -C "$MAIN" tag -a "$TAG" -m "Emberdoor $TAG" origin/main
git -C "$MAIN" push origin "$TAG"
```

Expected: `* [new tag] vX.Y.Z -> vX.Y.Z`. Annotated, on `origin/main`, which is the merge commit whose
`Validate` you read. **Never move or delete a pushed tag**; see Rollback.

### 10. Watch the `Release` workflow

The tag push starts `.github/workflows/release.yml`.

```bash
gh run list --repo "$REPO" --workflow release.yml --limit 3
gh run watch --repo "$REPO" <RUN_ID>
gh run view  --repo "$REPO" <RUN_ID> --json conclusion,jobs --jq '.conclusion, (.jobs[] | "\(.name): \(.conclusion)")'
```

Expected: five jobs, all `success`:

| Job name | What it did |
|---|---|
| Tag, manifests and changelog agree | `release-tags.mjs --check --tag`, annotated tag, ancestor of `main`, a successful `Validate` on that commit |
| Per-plugin tags | one annotated `<plugin>--vX.Y.Z` tag for each plugin on the same commit |
| Source, list of parts and attestation | `emberdoor-X.Y.Z.tar.gz`, `emberdoor-X.Y.Z.cdx.json` and the signed statement of where they were built; it cannot write to the repository |
| GitHub release with this version's notes only | the release with those files, notes cut from the `[X.Y.Z]` section, then the three `check-result-*.json` of the commit |
| Smoke install of the tag in a clean Claude Code config | `marketplace add fedcal/emberdoor#vX.Y.Z`, install `emberdoor-core` and `emberdoor-dev`, both report X.Y.Z |

Then check the results themselves:

```bash
git ls-remote --tags origin "*--v$VERSION" | grep -cv '\^{}'          # the tags that are there
git ls-tree -r --name-only "$TAG" plugins | grep -c '/\.claude-plugin/plugin\.json$'   # the plugins: the same number
gh release view "$TAG" --repo "$REPO" --json url,name,isDraft --jq '.url'
gh release view "$TAG" --repo "$REPO" --json assets --jq '.assets[].name'   # the three emberdoor-* files, three check-result-*
dir=$(mktemp -d) && gh release download "$TAG" --repo "$REPO" --pattern 'emberdoor-*' --dir "$dir"
gh attestation verify "$dir/emberdoor-$VERSION.tar.gz" --repo "$REPO"
gh attestation verify "$dir/emberdoor-$VERSION.cdx.json" --repo "$REPO"
```

The `parts` job and the check results have not run on GitHub yet (written on 2026-12-31). Read both with
care at the first release that has them, and write the outcome in the changelog of this runbook.

Keep the results where flow F04 looks for them, on the maintainer's machine. What code scanning found is
asked for here and not in a workflow, because the logs and files of a public repository are public. The
folder is not in git; never commit the file or attach it to anything:

```bash
KEPT="$MAIN/.foundry/blackboard/release-$VERSION"
gh release download "$TAG" --repo "$REPO" --pattern 'check-result-*' --dir "$KEPT" --clobber
GITHUB_REPOSITORY="$REPO" GITHUB_SHA=$(git -C "$MAIN" rev-parse "$TAG^{commit}") \
  node "$MAIN/scripts/keep-check.mjs" codeql --out "$KEPT" 5 /language:actions /language:javascript-typescript
```

Exit 1 there means that an alert is open: read the Security tab. Exit 2 means that the analysis of this
commit is not there yet.

At 0.3.5: 14 `<plugin>--v0.3.5` tags and `https://github.com/fedcal/emberdoor/releases/tag/v0.3.5`. A job that failed
is run again as Rollback says. A red `smoke-install` cannot be fixed by moving the tag: publish the next
patch (Rollback).

### 11. Roadmap sync

The merge started `Roadmap sync` through its push trigger, whose ceiling is a fixed number of writes.
When the plan is larger it **refuses** and exits with "could not measure: the plan has N writes, which
exceeds --max-writes". Read the run:

```bash
gh run list --repo "$REPO" --workflow roadmap-sync.yml --limit 3
gh run view --repo "$REPO" <RUN_ID> --log | grep -E "WRITES|DRIFT|exceeds"
```

- It printed `WRITES: N (ceiling M)` and `DRIFT ... : 0`: done.
- It refused with "plan has N writes": run it by hand on `main`, with a ceiling of N or a little more:

  ```bash
  gh workflow run roadmap-sync.yml --repo "$REPO" --ref main -f max_writes=<N or a little more>
  gh run list --repo "$REPO" --workflow roadmap-sync.yml --limit 1
  gh run watch --repo "$REPO" <RUN_ID>
  ```

  Read the log line `WRITES: N (ceiling M)` and `DRIFT ... : 0`. On 0.3.0 it took two runs: 62 writes,
  then 85 (5 milestone retitles and 80 issue bodies).

The push-trigger ceiling is 300 (raised from 60 in 0.3.1): a run that fits applies by itself, and a
run that does not is re-run by hand with `max_writes`, which takes at most 300. Afterwards, confirm there is nothing left:

Run it on the `ROADMAP.md` of the released tree, by its own path. `$MAIN` is not fast-forwarded until step 14, so its
file is the earlier one. A copy saved under another file name shows every issue as changed: each issue body links the
file by its name. These commands were not run as written.

```bash
git -C "$REL" diff --quiet "$TAG" -- ROADMAP.md                     # exit 0: $REL holds the released roadmap
node "$REL/scripts/github-roadmap-sync.mjs" "$REL/ROADMAP.md"       # expect "Nothing to change", exit 0
```

For drift (exit 1), a failed write, or the rules of the tool, see `sync-roadmap-to-github`.

### 12. Fill the Projects board

`Roadmap sync` does not touch the Projects v2 board. Fill it with the tracked script, dry run first.
The token needs the `project` scope (`gh auth refresh -s project,read:project`).

```bash
node "$MAIN/scripts/project-fill.mjs" 36            # dry run: lists what it would add and set
node "$MAIN/scripts/project-fill.mjs" 36 --apply    # writes
```

`36` is the board `users/fedcal/projects/36`. A value already set on the board is kept, an empty one is
filled, so re-running resumes a failed run. Exit 1: a write failed. Exit 2: the board or a list could
not be read in full, and nothing was written. **Gate:** read `NO PHASE OPTION`: a revision whose
`Rev 2x` option does not exist on the board is added without a Phase. Add the option in the board
settings and run again. Tests: `plugins/emberdoor-core/test/project-fill.test.mjs`. The dry run was run
against board 36 on 2026-12-24; `--apply` of this script has not been run.

### 13. Confirm the fixed issues are closed

```bash
gh issue view <n> --repo "$REPO" --json state --jq .state     # once per bug issue the release fixes; expect CLOSED
```

Close by hand (`gh issue close <n> --reason completed`, **unverified**) any that stayed open, citing the
release.

### 14. Update the local machine

```bash
git -C "$MAIN" merge --ff-only origin/main
git -C "$MAIN" fetch --tags origin              # the per-plugin tags were made by the Release workflow
claude plugin marketplace update emberdoor
claude plugin update <plugin>@emberdoor          # once per installed plugin, e.g. emberdoor-core@emberdoor
```

**Do this only when no agent or session is using the plugins.** A marketplace added from a folder is
read live: moving that checkout to a new version (here the fast-forward) removes the hooks that running
sessions are using. Wait until no agent is running, update, then restart Claude Code. On a machine
that added the marketplace before the rename to Emberdoor, it is still registered under the earlier
name: `claude plugin marketplace list` shows it. Use that name in these commands (`site/src/content/docs/en/start/updating.md`). This step was **not run**
for 0.3.5 on the day of the release, for this reason.

After a change of plugin names, `claude plugin update` is not enough: install each plugin under its new name and switch
it on by hand, as `<plugin>@<marketplace>` with the marketplace name in use on that machine. `claude plugin list` shows
what is installed and on.

Expected: the fast-forward succeeds; the update prints the new version for each plugin (12 went
0.2.10 to 0.3.0 on 2026-12-08). A plugin reported as "not installed" is not an error. Restart Claude
Code to apply it.

Trap (issue #255, cause found on 0.3.2): when the marketplace source is this checkout (a `directory`
source), Claude Code resolves the verticals' `emberdoor-core` range against the checkout's **local** tags.
The `<plugin>--vX.Y.Z` tags are created on GitHub by the Release workflow, after any earlier
fetch, so without `fetch --tags` the kernel stays one version behind: `already at the latest version
satisfying ^0.3.0 (0.3.1 …)`. Check with `claude plugin list --json`: the kernel's `installPath` must
end in the new version.

Local note, not a release step and not part of the product: on the maintainer's machine a turn-limit
override is re-applied to the plugin cache after each update, with
`.foundry/scratch/2026-12-08/set_turns.py` (gitignored scratch).

If you work from an integration branch, merge `main` back into it and push (**carried over from the
previous runbook, not exercised on 0.3.0**).

### Fallbacks (not exercised on 0.3.0)

- **Per-plugin tags by hand**, from the tagged commit: `node scripts/release-tags.mjs --create --dry-run`
  first, then `node scripts/release-tags.mjs --create --push --commit <sha>`. It skips tags already on
  that commit and exits 1 on a tag on another commit.
- **GitHub release by hand**, notes from that version's section only; `--notes-file CHANGELOG.md`
  publishes the whole file and is a trap:

  ```bash
  awk -v v="$VERSION" 'index($0,"## ["v"]")==1{f=1;next} /^## \[/{f=0} f' CHANGELOG.md > "$TMPDIR/notes.md"
  test -s "$TMPDIR/notes.md"        # empty means the heading did not match: stop
  gh release create "$TAG" --repo "$REPO" --title "Emberdoor $TAG" --notes-file "$TMPDIR/notes.md"
  ```
- **Retroactive tag** (a release merged but never tagged, e.g. `v0.2.0` at `35e9c37`):

  ```bash
  git show 35e9c37:CHANGELOG.md | grep -n '^## \[0.2.0\]'          # section exists
  git show 35e9c37:plugins/emberdoor-core/.claude-plugin/plugin.json | grep '"version"'
  git merge-base --is-ancestor 35e9c37 origin/main && echo ancestor
  git tag -a v0.2.0 35e9c37 -m "Emberdoor v0.2.0"
  git push origin v0.2.0
  ```

  Notes come from the `[0.2.0]` section as above; use `--latest=false` when a newer version exists.
  Confirm the commit is the one CI built (`gh run list --commit <full sha>`) before tagging.
- **Interactive install check**, once in a real session: `/plugin marketplace add fedcal/emberdoor`,
  `/plugin install emberdoor-core@emberdoor`. It proves what the smoke install cannot: that the plugins
  load in a session.

## Gates

Stop, and do not go on, unless the stated condition holds.

1. **Before the bump commit:** `VERSION` follows the rule of step 1 and is greater than the newest tag.
2. **Before the push (step 5):** step 4 green on a clean tree, including the bare-environment run and
   the coverage run; `gen:check` clean after the last commit. The same four checks gate every merge
   into `main`.
3. **Before `gh pr merge` (step 6):** the final `gh pr checks` table, read, has no failing, cancelled
   or pending row (18 pass + 2 skipping at 0.3.0). A watch that ended is not that table.
4. **Before the tag (step 9):** `Validate` is `success` on the merge commit, and the site URLs of step 8
   return 200.
5. **Before announcing:** the five `Release` jobs are `success`, and there is one per-plugin tag for each plugin
   (the two numbers of step 10 are the same).

## Rollback

| Where you are | Undo |
|---|---|
| Release branch or worktree, before merge | Close the pull request; `git worktree remove "$REL"`; `git branch -D "release/$VERSION"` (a branch checked out in a worktree is skipped by `git branch -d`: remove the worktree first). Nothing left the machine except the branch, which `git push origin --delete "release/$VERSION"` removes. |
| Pull request open, a check red | Fix forward on the branch and push; the matrix re-runs. Re-run a cancelled leg with `gh run rerun <id> --failed`. |
| Merged, not tagged | A new commit on `main` through a new pull request. Do not rewrite `main`. If the number was wrong (trap 5), a second pull request renumbers it before the tag. |
| Bad Pages deploy | Fixed by a new commit on `main`: `Documentation` runs again on the push. Nothing to roll back by hand; the previous deploy is replaced, not restored. |
| Tag pushed, a `Release` job red or the release is bad | **A pushed tag is never moved or deleted**: consumers pin tags and dependency ranges resolve against `<plugin>--vX.Y.Z`. Withdraw the release by publishing the next patch, and say in its changelog entry which version is withdrawn and why. A tag on the wrong commit makes `release-tags.mjs --create` and the workflow fail on purpose. A failed `smoke-install` is the same case: fix forward, do not retag. |
| `parts` red: the tags are there and the release is not | Installs work, because they need only the tags. Read the log. When the cause is GitHub or the network: `gh run rerun <RUN_ID> --repo "$REPO" --failed`. When it is in the tagged tree, or in the workflow of the tag: the next patch, as above. |
| `release` red after the release was created: files are missing | Compare `gh release view "$TAG" --repo "$REPO" --json assets --jq '.assets[].name'` with step 10, then `gh run rerun <RUN_ID> --repo "$REPO" --failed`. It leaves the notes alone and attaches the files again. "expected 3 check results": read the `Validate` run of the push to `main`, run its failed jobs again, then this one. |
| The run is too old for GitHub to run it again | `gh workflow run release.yml --repo "$REPO" --ref "$TAG" -f version="$TAG"`. **Always with `--ref`**: the attestation names the commit of the run, and without it that is the head of `main`. `parts` stops when the two differ. |
| Roadmap sync wrote the wrong thing | The roadmap wins: fix `ROADMAP.md`, merge, re-run the sync (see `sync-roadmap-to-github`). Never edit issue bodies by hand. |
| Local machine | `claude plugin update` again after the fix release; nothing to undo locally. |

**Point of no return: pushing the tag (step 9).** Before it, everything is reversible with a commit.
After it, assume the version is permanent: the per-plugin tags follow within minutes and users start
resolving against them. Merging to `main` is already public (the marketplace is `main`'s
`marketplace.json`), but a fix is a commit; a tag is not.

## Known traps

Each: symptom, cause, remedy. The first group was met on 2026-12-08, the second earlier.

### Met on 2026-12-08

1. **Merged before reading the final checks (PR #168).** Cause: `gh pr checks --watch` ended and was
   taken for green, while one macOS leg had been cancelled. Remedy: read the final `gh pr checks "$PR"`
   table before `gh pr merge` (Gate 3). A merged pull request cannot be un-merged; the fix is another
   commit.
2. **Noise is not a failure.** The `gh` message about `gh event listen` is noise in command output;
   it is not an error and needs no action.
3. **macOS runners out of capacity.** Symptom: after about 15 minutes a job ends `cancelled` with zero steps and the
   annotation "The job was not acquired by Runner of type hosted even after multiple attempts"; the
   aggregate check "Unit tests pass on every OS and Node line" then fails with "an upstream job ended
   as 'abandoned'". It happened four times in one day (PR #184, `main` after #184, PR #211, `main` after
   #211). Diagnose:

   ```bash
   gh api repos/fedcal/emberdoor/check-runs/<job id>/annotations --jq '.[] | .message'
   gh api repos/fedcal/emberdoor/actions/jobs/<job id> --jq '"\(.conclusion) steps=\(.steps|length)"'
   ```

   `cancelled steps=0` is the capacity outage, not a test failure: GitHub had no machine. To find every
   job to check (the aggregate job fails as a consequence and is left out):

   ```bash
   gh api --paginate "repos/fedcal/emberdoor/actions/runs/<run id>/jobs?per_page=100" \
     --jq '.jobs[]|select(.conclusion!="success" and .conclusion!="skipped")|select(.name|startswith("Unit tests pass on every")|not)|"\(.id) \(.runner_name)"'
   ```

   Run again only when **every** listed job has an empty runner name and the "not acquired by Runner"
   annotation. One job without it is a real failure: read its log first. A maintainer's own Mac can
   stand in (`docs/maintainers/mac-runner.md`). Remedy, once the run has ended:
   `gh run rerun <run id> --failed`, which re-runs only the failed and cancelled jobs, then wait
   again. Keep one pull request in the queue for macOS runners at a time: do not push or re-run a
   second one until the first has its runners. Never merge or tag on it. `gh run view --log-failed` returns nothing
   while the run is still in progress, so wait for the end before concluding there is no log.
4. **Windows-only test failures (PR #184, 4 tests on all three Windows legs).** Two causes. Temp
   directories are handed out under the 8.3 short name (`RUNNER~1`), so a test comparing with the long
   path the server prints fails: compare through `fs.realpathSync.native`. And a 3 s budget for a test
   that pushes tags was exceeded on a loaded runner: it is now 15 s. Local macOS runs cannot catch
   either; the pull request matrix is the gate. Do not tighten a budget back.
5. **Wrong version number.** The release was merged as `0.2.11` and renumbered `0.3.0` with a second
   pull request (#211) before tagging. Renumbering touches the manifests, the 12 ranges, the READMEs,
   the status data, the changelog, the roadmap and the site. Decide the number from step 1 before the
   bump commit. Visible consequence: for a while the published site said "0.3.0, tagged 2026-12-08"
   before the tag existed, because Pages deploys at merge and the tag waits for `Validate`. That window
   is real; keep it short and do not announce before step 10.
6. **A shallow clone breaks the site build in CI.** The generators read review dates from git history.
   Every job that builds the site needs `fetch-depth: 0` (the `site` job of `Validate` lacked it once).
   Rehearse in a fresh full clone, not in the worktree.
7. **Windows and macOS legs find what local runs cannot.** See traps 3 and 4 and, from earlier
   releases, 21 to 24. The only place the matrix runs before `main` is the release pull request.
8. **A literal fake AWS key in docs trips the secret scan.** A synthetic `AKIA...` key written into a
   quickstart to demonstrate the gate matches the scan. Use an obviously non-secret example, such as a
   database URL with a password, and never add to the `examples` filter: every entry there is a
   permanent blind spot.
9. **Changelog bullets re-added by merges (fact-0029; hit at 0.2.5, 0.2.9 and again at 0.3.0).**
   Symptom: the new `[X.Y.Z]` section repeats a line that an earlier `[A.B.C]` section already carries,
   or conflicting `## [Unreleased]` sections. Cause: a bullet that was already released and edited
   later on a work branch looks new after `main` is merged in. Remedy: merge conflicting Unreleased
   sections by heading; before tagging, compare the new section with every earlier released section,
   delete each bullet already released from `CHANGELOG.md`, run `npm run gen` in `site/`. The release
   notes are cut from this section, so a missed duplicate is published as news. Merging `main` into a
   branch can also move the branch's `[Unreleased]` bullets under the section `main` just cut,
   with no conflict: rebuild the section from `main`'s file.
10. **A page generated from commit dates goes stale in the release commit itself.** The bump edits
    `marketplace.json`, an input of the agents, skills and packs pages, so their `last_reviewed` moves.
    After the `chore(release)` commit run `npm run gen` in `site/`, commit the result, and run
    `npm run gen:check` again from a clean tree until it is clean (the generators read dates from git,
    so committing changes what they print).
11. **Sub-agents with `isolation: worktree` ignore the worktree they are told to use** and commit on
    `worktree-agent-<id>` branches. Collect the commit from the branch they report, merge it into the
    release branch, and delete nothing until it is merged (agent outputs in gitignored paths vanish
    with the worktree).

### Met in earlier releases

12. **A local validator newer than the CI pin hides a strict-mode failure.** 0.2.1 passed
    `claude plugin validate --strict` on the maintainer's 2.1.332 but failed `Validate` in CI, which
    pinned 2.1.259 and rejected `PreSkillShellCommand` as an unknown hook event. Compare
    `claude --version` with the pin in `.github/workflows/validate.yml` and move the pin when the tree
    starts using something newer (2.1.352 since 2026-12-17). A red `Validate` on `main` blocks tagging.
13. **Run the CI credential scan locally, with the workflow's exact patterns, and without a pipe.**
    `git grep` behind a pipe loses its exit code: `if git grep -q ... | head -5; then` always
    succeeds. `--cached` must come before the pattern, and before the first commit it reads the index.
    Two strings tripped it that are not secrets: a synthetic `AKIA...` key in a hook test and the
    PKCS#8 `PRIVATE KEY` header quoted in a reference document. Assemble test credentials at runtime so
    no literal appears in the file; document a header as a regex that covers both the typed and untyped
    forms without being a literal match.
14. **Grep for local paths before a first push of research or benchmark output** (`/Users/`, scratch
    directories): generated results carried them.
15. **`git branch -d` skips branches checked out in a worktree** (marked `+` in `git branch`). Remove
    the worktree first (`git worktree remove`) or leave the branch.
16. **`node --test <dir>` does not work like a glob.** Use `node --test 'plugins/*/test/*.test.mjs'`;
    passing the directory reports `MODULE_NOT_FOUND`.
17. **`base` matters for Pages project sites.** With `base: ''`, every internal link must
    include it. A link written as `/en/start/` 404s in production while working in `astro dev`.
18. **Some official sources block automated checks** (403 from `hhs.gov`). A 403 is not a
    dead link, but it is also not verification: annotate it rather than claiming the URL was checked.
    The ISO site is never opened by a program and never linked: name a standard by its number, and take
    its edition and dates from ISO Open Data (decided by the maintainer on 2026-12-31).
19. **Writing the documentation from the source is a code review.** Drafting the reference pages
    against the implementation surfaced seven defects the test suite did not: an expired override still
    suppressing a gate, facts that failed their own schema, an index that exceeded the budget it
    reported staying inside, an MCP env var nobody read, a profile path that only resolved in one
    layout, and two gates silently disabled by `enforcement: warn`. Budget for fixes after the docs
    pass, not before it.
20. **A documentation agent can be confidently wrong.** One reported that
    `${CLAUDE_PLUGIN_ROOT}/scripts/fanout.mjs` did not exist and wrote that claim into the published
    site in both languages. It exists. Verify every "this does not exist" claim against the tree before
    it ships.
21. **A macOS Node 22 leg failed only because Node could not write the coverage report; every test had
    passed.** Symptom: red leg with `# fail 0` in the log ("coverage file is empty", "Unexpected end
    of JSON input"). Fix: `gh run rerun <id> --failed`, not a code change. Coverage is measured on Linux
    only since 0.2.7. Read the log first; rerun only when it shows `# fail 0`.
22. **Subprocess-spawning tests flaked at a 500 ms wall budget** (runners took 540-660 ms). The budget
    is 3 s; for a test that pushes tags it is 15 s (trap 4). Do not tighten it back.
23. **Windows CLI output prints `.foundry\config.json`.** A test that matches a printed path must accept
    both separators; Windows runners also keep the temp dir on C: and the checkout on D:, so
    `path.relative` returns an absolute path (check `path.isAbsolute(rel)`); and a test that sets
    `GIT_CONFIG_GLOBAL` must point at an empty file, never `os.devNull`.
24. **Windows checkout converted files to CRLF.** `.gitattributes` forces LF for everything except the
    fixtures that must stay CRLF. A new fixture that depends on CRLF needs its own exception there.
25. **`gh run list --commit <short-sha>` returns `[]`.** Use the full SHA, or look the run up by id.
26. **Merging `main` into a milestone branch conflicts on the three CHANGELOG files** (diff3 style)
    when `main` re-dated the released section: keep the branch's `[Unreleased]` body and take `main`'s
    heading line. A milestone agent may also skip the site changelog mirrors; they are now generated, so
    run `npm run gen`.
27. **The `emberdoor` MCP server writes memory into the main checkout even when the work happens in a
    worktree**, so facts written during release work got ids that already existed on the integration
    branch. Write facts from the checkout that holds the newest memory, or move and renumber them and
    run `emberdoor memory index`.
28. **`claude plugin validate plugins/emberdoor-core --strict` fails on `bin/`** (claude.ai refuses it).
    It matters only for Anthropic's directory, which Emberdoor is not listed in; it is not a release gate.
29. **`0.2.0` predates lockstep**: at its commit the verticals are still `0.1.1`. That is a fact of
    the history, not something to rewrite or to "fix" with a retroactive tag.
30. **Release tags are protected since 2026-12-24** (ruleset `release-tags`: `v*`, `*--v*`,
    `desktop-v*`): GitHub refuses to move or delete one. A tag on the wrong commit stays there, so
    check the commit before the push. `main` takes changes only through a pull request; read its
    checks before the merge.

### Met releasing 0.3.5, on 2026-12-24

31. **A test child cut the coverage file (0.3.5).** Symptom: the three Linux legs red, the run ending
    in an error although every test passed. Cause: a test that limits the disk space of its child ran it
    with coverage on, and the child left a truncated coverage file. Fix in `f5ab1c1b`: pass
    `NODE_V8_COVERAGE: ''` in the child's `env`. In the log: `Could not report code coverage.
    SyntaxError: Unterminated string in JSON`, with `# pass 5217` and `# fail 0`.
32. **Removing `NODE_V8_COVERAGE` from `env` does not switch coverage off.** Node passes the variable on
    to a child when it is missing from `env`. Set it to an empty string (checked on 2026-12-24).
33. **A pull request reached CI under the coverage floor.** On 2026-12-24 the Linux job measured
    95.96% of lines, under the 96% floor. Run the coverage command of step 4 before the push; add
    tests, never lower the floor.
34. **Code-scanning alerts are closed one at a time, after reading each one**, as `false positive` or
    `used in tests`, with a written reason. Never dismiss in bulk or without a comment. List them:

    ```bash
    gh api repos/fedcal/emberdoor/code-scanning/alerts --paginate \
      --jq '.[]|"\(.number) \(.state) \(.dismissed_reason) \(.dismissed_comment)"'
    ```

### Met releasing 0.3.6, on 2026-12-25

35. **GitHub's machines were 5 to 6 times slower than the maintainer's Mac.** Tests that measured
    absolute time passed locally and failed in the matrix. Judge steps or growth in a test, not
    seconds, and try the changed hooks on a slowed machine before the push.
36. **A newer Node can change what a child process prints.** The matrix takes the latest release of
    each Node line, which can be newer than the local one. Run the hook tests with it before the push.
37. **Any commit that adds tests makes the published count stale.** `gen:check` stays green, because
    it compares the pages with the recorded count, not with a new run. After the last test commit, run
    step 3.5 again; the pull request's own logs show the real number.
38. **Generated pages take their day from commits.** After a commit under `lib/` or `hooks/`, run
    `npm run gen` and commit until `gen:check` is clean, and read its exit code without a pipe before
    the push.
39. **A job stopped by its own time limit reads as `cancelled`, like a job without a machine.** Tell them
    apart by the annotation: "exceeded the maximum execution time", with steps, is the limit. Count
    the `not ok` lines in the log first. If there are none, compare the time with earlier runs and
    raise `timeout-minutes` when the suite has grown to it; a rerun only passes by luck.

### Met preparing 0.3.7, on 2026-12-25

40. **A first push publishes the whole history of a branch, not only its last state.** A sentence that was
    replaced later, the name of a branch that is not public or an internal review id is still in the
    earlier commits. Before the first push, search every file version and every commit message from the
    merge base, not only the working tree. If something has to go, rebuild the commits while they are
    still local, compare the two final trees, and move the branches that stood on the old commits. After
    a push, that history is public.
41. **The syntax step can be red locally and green in CI.** The job of `validate.yml` runs it on Node 22,
    where it passed for 0.3.6. Node 26 rejects the three workflow scripts, which use `return` at the top
    level. Read this step with the Node version of the job. A lasting fix, that the step reads those scripts
    as the workflow tool does, is proposed and not made.
42. **On macOS the coverage report counts some files twice.** While 0.3.7 was being prepared, 28 scripts
    appeared a second time under a path that differs only in letter case, and the total read lower than it was. Write
    down both figures, the raw one and the one with each real file counted once, and say which is which.
    The floor is measured by the Linux job. Cause and fix (0.3.9, where it took the run under the floor:
    93.90% of lines against 96%): a test started scripts by their name in capital letters. Where letter case
    does not count, V8 reports each as a second file, barely run. That child now gets
    `NODE_V8_COVERAGE: ''` (trap 32). If rows such as `FLEET-LINT.mjs` come back, look for a new child
    started that way; never lower the floor.
43. **On macOS a test that gives a large input to `spawnSync` can stay asleep.** The child is not woken and the job
    hangs until its time limit. Give a large input through a file. Do not raise the limit, and do not run the job again
    without having found the test that stopped.
44. **The bare run failed on `npm: command not found` (0.3.9).** The wrapper linked only `node`, so it
    was barer than CI, where `setup-node` provides `npm`. It links `npm` too since 2026-12-31. The run is
    there to hide `claude`, not the Node toolchain.

## Definition of done

A release is done when every box holds:

- [ ] The pull request's checks were all green and the final `gh pr checks` table was read (18 pass,
      2 skipping at 0.3.0).
- [ ] It was merged with a merge commit (not squashed).
- [ ] `Validate` is `success` on the merge commit (full SHA).
- [ ] `/`, `/en/`, `/it/`, `/en/project/roadmap/` and `/en/project/mission/` return 200 on `$PAGES_URL`,
      and the raw `marketplace.json` on `main` shows `X.Y.Z`.
- [ ] The annotated tag `vX.Y.Z` is on `origin/main`'s merge commit.
- [ ] `release.yml` ran five jobs, all `success`.
- [ ] The release carries its source, its list of parts, the attestation and the three check results, and
      `gh attestation verify` accepts the first two.
- [ ] The two records of step 3 are in the tagged tree. They name a yes to this release, or the standing
      instruction, whichever somebody gave.
- [ ] `git ls-remote --tags origin "*--vX.Y.Z"` lists one tag for each plugin, on the commit of `vX.Y.Z`.
- [ ] The GitHub release exists with this version's notes only, and `CHANGELOG.md` matches the tag; its
      new section holds no bullet an earlier section already carries.
- [ ] The roadmap sync was applied with `DRIFT ... : 0`; a dry run says "Nothing to change".
- [ ] The Projects board `users/fedcal/projects/36` holds the new roadmap issues.
- [ ] The bug issues the release fixes are closed.
- [ ] The local checkout is fast-forwarded to `origin/main` and the installed plugins are updated
      (Claude Code restarted).
- [ ] The release report lists what shipped: version, changelog bullets, tag, release URL.
- [ ] This runbook's own changelog has a dated line for the release, with any new trap.

## Changelog

- 2026-12-31 - `release.yml` has a fifth job, `parts`, and attaches three check results of the commit (#434, #435);
  what code scanning found stays on the maintainer's machine. Step 3 writes the impact, the approval and the way back
  (#436). A run is started again with `gh run rerun` or with `--ref "$TAG"`, because the attestation names the commit
  of the run. The number of plugins is read and no longer written. No new job has run on GitHub yet.
- 2026-12-31 - Local gates of 0.3.9, nothing published: the bare-environment wrapper now links `npm` (trap 44) and
  the capital-letters test no longer counts in coverage (trap 42).
- 2026-12-25 - Released 0.3.7 (pull request #395, tag on its merge commit `4da9f8a5`): `Validate`, `Documentation`
  and `Roadmap sync` (no drift) green on that commit, the four jobs of the `Release` workflow green, 30 plugin tags:
  there are thirty plugins now, not fifteen. Added trap 43, the roadmap of the released tree in step 11 and the change
  of plugin names in step 14.
- 2026-12-25 - Released 0.3.6 (pull request #394, tag on its merge commit `311f4522`): `Validate`,
  `Documentation` and `Roadmap sync` green on that commit, the `Release` workflow green, 15 plugin tags,
  roadmap sync with no writes and no drift; by the record of the release, the board had nothing to change.
  `lastVerified` set to that day: it covers steps 6, 7 and 9 to 12. Step 14 was not run with the release. Added while 0.3.7 was being prepared:
  traps 40 to 42, and the first run of the whole suite in the bare environment.
- 2026-12-25 - Preparing 0.3.6: the bare-environment wrapper gets `/sbin` and `TMPDIR` (9 tests failed only
  because the wrapper lacked them or put `HOME` in a temporary folder); fifteen plugins and tags.
  Traps 35 to 39.
- 2026-12-24 - Revised after releasing 0.3.5 (release pull request #376, fix #378, tag on `8f2d671f`,
  `Validate` green on it, four `Release` jobs green, 14 plugin tags, roadmap sync with no writes, board
  with nothing to change); `lastVerified` set to that day. The date covers the tag, the `Release`
  workflow, the roadmap sync and the board (steps 9 to 12). Steps 2 to 6 were not followed as written
  for this release, and step 14 was not run. Added: the rules on
  where the three checks run, exit codes of `git merge-tree`, job logs through the API, merge commit
  before `gen`, the bare-environment and coverage runs before a push, one merge into `main` at a time,
  the live folder marketplace, traps 31 to 34, and how to recognise a macOS job that never got a
  machine. Fourteen plugins and tags, not thirteen. No script was added for re-running macOS jobs: the
  commands are in trap 3.
- 2026-12-24 - Added the GitHub protections; `gen` moved before `refresh:tests` in step 3.5; trap 3
  now says to re-run only the failed jobs, one pull request at a time; trap 30 replaced. The
  protections were read with `gh api`; no release has been run under them yet.
- 2026-12-08 - Restructured so the routine release is the main, numbered path (steps 1-14, gates,
  rollback, traps, a checklist for done), written from the record of releasing 0.3.0 the same day
  (PRs #184 and #211, the `Release` workflow's first fully recorded run, roadmap sync of 62 then 85
  writes). The first-publication procedure (git init, repository creation, Pages enablement) moved to
  the separate runbook `first-publication`; "Subsequent releases" and its flow for 0.2.4-0.2.9 were
  folded into the steps; the old trap list moved into "Known traps" and extended with the traps met
  that day. Step 3.3 dropped the by-hand mirroring of the site changelog pages: they are generated.
  Unverified, marked where they appear: the tag-listing command in step 1, `gh project item-add` and
  `gh issue close` in steps 12 and 13, the hook-integrity and credential-scan steps, the fallbacks,
  and the merge-back into an integration branch (carried over from the earlier runbook, not run on
  0.3.0). The roadmap sync ceiling is documented for both 60 and the announced 300.
- 2026-12-07 - Marketplace publication made a checked part of the release. Added
  `scripts/release-tags.mjs` (`--check` gate, also in `Validate`; `--create [--push]` for the
  thirteen `<plugin>--vX.Y.Z` tags, never moving one), `.github/workflows/release.yml` (verify,
  plugin tags, release notes from one section, smoke install), a rollback row, and the guides
  `start/updating` and `project/releasing` (EN, IT). Fixed "twelve plugins" to thirteen in step 9
  and the Definition of done. Executed by the lead on 2026-12-07: the retroactive 0.2.9 per-plugin
  tags (thirteen `<plugin>--v0.2.9`, on `fd2d38d`). Verified locally: marketplace add, install and
  `plugin list --json` work with no login in an empty `CLAUDE_CONFIG_DIR` on Claude Code 2.1.332,
  against `fedcal/emberdoor#v0.2.9`. Not yet executed: the workflow itself (it first runs on the next
  `vX.Y.Z` tag). Traps: a short SHA makes `gh run list --commit` return nothing, so the workflow
  uses the full SHA; `claude plugin validate plugins/emberdoor-core --strict` fails on `bin/` (claude.ai
  refuses it; from Claude Code 2.1.346 this is a note and `--strict` passes, checked on 2.1.352),
  which only matters for Anthropic's directory; no tag ruleset exists yet.
- 2026-08-27 — Written while preparing the 0.1.0 release. `lastVerified` stays `null` until the
  steps have actually been executed end to end.
- 2026-08-27 — Added four traps found while writing the documentation site against the source:
  the docs pass behaves as a code review, agents can assert a file is missing when it is not,
  piped `git grep` hides its exit code, and `--cached` is empty pre-commit.
- 2026-09-03 — Executed end to end for 0.1.0; `lastVerified` set. Three traps added, all hit
  during the run: the step order makes the first `Documentation` run fail because Pages is
  enabled after the push, `gh repo create --source` rejected a valid repository, and Starlight
  left the site root unbuilt so the advertised homepage 404'd. The Definition of done now
  checks `$PAGES_URL/` as well. Step 9 stays unverified by the maintainer's own hand: `/plugin`
  is an interface command, so the automated path can only confirm that the manifest resolves
  over raw.githubusercontent and that all twelve `plugin.json` files return 200.
- 2026-11-29 - Added "Subsequent releases (repository already exists)": gates, release branch to
  main, tag, release notes cut from one CHANGELOG section (whole-file `--notes-file` is a trap),
  workflow watch, Pages check, lockstep checklist, retroactive tagging, and the policy of
  patch-per-milestone with lockstep versions. The gates were run for 0.2.1 and the awk extraction
  was tested against `[0.2.1]` and `[0.2.0]`; push, tag and release were not executed, so
  `lastVerified` is unchanged.
- 2026-11-29 - Executed the "Subsequent releases" section for 0.2.1 and the retroactive v0.2.0:
  fast-forward and push of `main`, annotated tags, `gh release create` with per-version notes
  (v0.2.0 with `--latest=false` and a note that the verticals were 0.1.1), Pages `/`, `/en/`,
  `/it/` all 200, and the marketplace manifest over raw.githubusercontent listing 13 plugins at
  0.2.1. `lastVerified` set for those steps. The first push turned `Validate` red (CI validator
  pinned at 2.1.259); two traps added. Step 9 (`/plugin install`) remains unverified by hand.
- 2026-11-29 - M02 trap: the security pages carried "Emberdoor is at 0.1.0" through 0.2.1 and the
  0.2.2 bump; the new counts gate caught it. Lockstep step 4 now names those pages.
- 2026-11-30 - Executed "Subsequent releases" for 0.2.2 (tag on `e6ffbef`, `--latest=false`) and 0.2.3
  (tag on `ed43368`, fast-forwarded from `release/0.2.3`). Both `Validate` and `Documentation` were
  green before each tag; Pages `/`, `/en/`, `/it/` returned 200 and the security page showed 0.2.3.
  Traps hit: `gh run list --commit <short-sha>` returns `[]`, so use the full SHA or look up the run
  by id; merging `main` into the milestone branch conflicts on the three CHANGELOG files (diff3
  style) because main re-dated the released section, so keep the branch's `[Unreleased]` body and
  take main's heading line; build the release branch in a separate `git worktree` so the main
  checkout stays on `main` for the fast-forward. Install check (step 9) still not done by hand.
- 2026-11-30 - M07: lockstep step 6 regenerates `hooks/integrity.json` with
  `node scripts/hook-integrity.mjs --write` after reviewing the hook diff; `validate-assets` now
  fails on a stale manifest. Not yet executed in a release, so `lastVerified` is unchanged.
- 2026-12-05 - Executed "Subsequent releases" five times in one session: 0.2.4 (M03), 0.2.5 (waves
  1-3 + Linux/Windows fixes), 0.2.6 (M68 part 2), 0.2.7 (M14 + CI coverage change), 0.2.8 (M17,
  roadmap 2c, outcome eval harness). Each release branch was cut from the integration commit where
  that milestone landed, then `main` was merged in. Traps hit:
  - **Merging `main` into a release branch silently moves the branch's `[Unreleased]` bullets under
    the section `main` just cut** (the 0.2.5 merge put every wave entry under `[0.2.4]` with no
    conflict). Rebuild each of the three changelogs from `main`'s file: new section = the branch's
    `[Unreleased]` bullets that do not already appear verbatim anywhere in `main`'s file. A bullet
    edited by a later milestone reappears as "new": drop it and let the later entry say what changed.
  - **A milestone agent may skip the site changelog mirrors** (M68 part 2 wrote only `CHANGELOG.md`).
    Check all three files have the section before committing; write the Italian entry by hand.
  - **macOS runners intermittently write an empty V8 coverage file** ("coverage file is empty",
    "Unexpected end of JSON input") and fail a leg where every test passed. 0.2.7 moved the coverage
    floor to the Linux legs; macOS and Windows run every test without coverage. Rerun with
    `gh run rerun <id> --failed` only after reading the log shows `# fail 0`.
  - **Windows runners keep the temp dir on C: and the checkout on D:**, so `path.relative` returns an
    absolute path; any "is this inside the repo?" check must also test `path.isAbsolute(rel)`
    (0.2.8 failed 24 tests on this).
  - Release PRs are the only place the Validate matrix runs before `main`: a push to a non-main branch
    does not trigger it. Open the PR, wait for every leg, then fast-forward.
- 2026-12-06 - Revised from the record of releases 0.2.4-0.2.9 (executed 2026-12-05;
  the `lastVerified` frontmatter edit to 2026-12-05 was refused by the permission layer and is
  still 2026-11-29: update it by hand). Added the release flow as performed, the standing
  authorization (maintainer, 2026-12-06: release once CI is green, report still lists what shipped),
  and five traps: already-released changelog bullets reappearing (0.2.5 and 0.2.9), macOS Node 22
  coverage-write failure fixed by `gh run rerun <id> --failed`, the 3 s budget for subprocess
  tests, Windows `\` path separators in printed output, and CRLF checkout conversion governed by
  `.gitattributes`. Definition of done extended. The changelog cut script's path was not in the
  record and is left to be filled in.
- 2026-12-08 - Executed "Subsequent releases" for 0.2.10 (PR #138, merge commit `566c133`, tag on it):
  `Validate`, `Documentation` and `Roadmap sync` green on the PR and on `main`; the `Release` workflow
  ran for the first time and all four jobs passed (verify, thirteen per-plugin tags, release notes,
  smoke install); Pages `/`, `/en/`, `/it/` returned 200 and the raw marketplace shows 0.2.10. Traps hit:
  - **A page generated from commit dates goes stale in the release commit itself.** The version bump
    edits `marketplace.json`, an input of the agents, skills and packs pages, so their
    `last_reviewed` moves. After the `chore(release)` commit run `npm run build` (its prebuild
    regenerates) or `npm run gen` in `site/`, and commit the result before pushing; `gen:check`
    compares against the working tree, so run it again from a clean tree.
  - **Any job that builds the site needs `fetch-depth: 0`.** The prebuild runs the generators and they
    read review dates from history; the `site` job of `Validate` had a shallow checkout and would
    have failed. Rehearse in a fresh full clone, not in the worktree.
  - **Bump the plugin READMEs with the version**: `node scripts/gen-plugin-readmes.mjs`, then
    `--check`. Two test files fail until they are regenerated.
  - **A new test that sets `GIT_CONFIG_GLOBAL` must point at an empty file, never `os.devNull`**: on
    Windows git fails every command with "unable to access". Sixteen tests failed on the three
    Windows legs only, on code merged a day earlier that had never run there.
  - **Run the exact `secrets` command before pushing docs.** A fake `AKIA…` key written into a
    quickstart to demonstrate the gate matches the scan; use an example the scan does not match
    (a database URL with a password) rather than touching the examples filter.
  - **Grep for local paths before a first push of research or benchmark output** (`/Users/`,
    scratch directories): generated results carried them.
  - **The `emberdoor` MCP server writes memory into the main checkout even when the work happens in a
    worktree**, so facts written during release work got ids that already existed on the
    integration branch. Write facts from the checkout that holds the newest memory, or move and
    renumber them and run `emberdoor memory index`.
  - The Projects v2 board is not updated by `Roadmap sync`; run `scripts/project-fill.mjs` (step 12).
