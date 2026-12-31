---
title: Publish Emberdoor to a new GitHub repository for the first time
trigger: first publication, initial publication, create the github repository, git init emberdoor, enable github pages, publish to a new repository, republish from scratch
owner: maintainer
lastVerified: 2026-09-03
risk: high
---

# Publish Emberdoor to a new GitHub repository for the first time

This is the procedure that put `fedcal/emberdoor` on GitHub for 0.1.0 (executed 2026-09-03). It
**never happens again** for this repository, which exists, is public and has Pages enabled. It is kept
because a fork, a mirror or a rebuilt repository needs it, and because its traps are real.

**Every release of the existing repository is the `publish-release` runbook, not this one.** Read
that with `runbook_get`, name `publish-release`.

## When to use

- The target repository does not exist yet, or was deleted, and `git init` plus `gh repo create` are
  needed.
- GitHub Pages is not enabled for the repository (`gh api repos/$REPO/pages` returns 404).

## When not to use

- `gh repo view "$REPO"` succeeds: use `publish-release`.
- Documentation-only edits: they deploy through `.github/workflows/docs.yml` when their pull request
  is merged into `main`.

The direct pushes below apply to a new repository, which has no protections yet. `fedcal/emberdoor` has
had them since 2026-12-24 (see `publish-release`): it takes no direct push to `main`, and it refuses
to move or delete a release tag.

## Parameters

| Name | Value |
|---|---|
| `REPO` | `fedcal/emberdoor` (or the fork being created) |
| `VERSION` | the tag of the first release, e.g. `v0.1.0` |
| `PAGES_URL` | `https://emberdoor.federicocalo.dev` |

Set them in every shell that runs a step; shell state does not carry between tool calls:

```bash
REPO=fedcal/emberdoor; VERSION=v0.1.0; PAGES_URL=https://emberdoor.federicocalo.dev
```

## Preconditions

Each must be independently confirmed before step 1.

1. `gh auth status` reports an authenticated account with `repo` and `workflow` scopes.
2. `node scripts/validate-assets.mjs` exits 0 with **zero errors**.
3. `node --test 'plugins/*/test/*.test.mjs'` passes every test.
4. `(cd site && npm ci && npm run build)` completes.
5. `git status --porcelain` shows only files you intend to publish.
6. The CI credential scan is clean. Run the exact command from the `secrets` job of
   `.github/workflows/validate.yml` against the staged tree, not an approximation of it: a
   different pattern set proves nothing about whether the push goes red.

## Steps

### 1. Confirm the gates pass

```bash
node scripts/validate-assets.mjs
node --test --test-timeout=600000 'plugins/*/test/*.test.mjs'
(cd site && npm ci && npm run build)
```

Expected: validation prints "All assets conform to AUTHORING.md", tests report `fail 0`, and the
site build ends with "Complete!". If any of the three fails, stop (Gate 1).

### 2. Initialise the repository and commit

```bash
git init -b main
git add -A
git commit -m "feat: Emberdoor 0.1.0 — senior-engineering stack for Claude Code"
```

Expected: the commit lists roughly 400+ files. Check `git show --stat HEAD | tail -1`.

### 3. Create the remote

```bash
gh repo create "$REPO" --public --source=. --remote=origin \
  --description "The senior-engineering stack for Claude Code: agents, skills, hooks, MCP, governed memory and deploy practice." \
  --homepage "https://emberdoor.federicocalo.dev"
```

If it fails with "is not a git repository", see trap 2. If the repository already exists, do not
force anything: `gh repo view "$REPO"` first (Gate 2).

### 4. Enable GitHub Pages (before the push: trap 1)

```bash
gh api -X POST "repos/$REPO/pages" -f build_type=workflow || \
gh api -X PUT  "repos/$REPO/pages" -f build_type=workflow
```

Expected: JSON containing `"build_type": "workflow"`. The first call fails with 409 if Pages is
already configured; the second call then updates it.

### 5. Push (point of no return)

```bash
git push -u origin main
```

Expected: the branch is created and tracked. From this point the content is public and may be cached
by third parties.

### 6. Watch the workflows

```bash
gh run list --repo "$REPO" --limit 5
gh run watch --repo "$REPO" "$(gh run list --repo "$REPO" --limit 1 --json databaseId --jq '.[0].databaseId')"
```

Expected: `Validate` and `Documentation` both succeed (Gate 3).

### 7. Verify the published site

```bash
curl -sS -o /dev/null -w "%{http_code}\n" "$PAGES_URL/"
curl -sS -o /dev/null -w "%{http_code}\n" "$PAGES_URL/en/"
curl -sS -o /dev/null -w "%{http_code}\n" "$PAGES_URL/it/"
```

Expected: `200` three times. A `404` immediately after the workflow succeeds usually resolves within
five minutes. A `404` on `/` alone is trap 3.

### 8. Tag and release

```bash
git tag -a "$VERSION" -m "Emberdoor $VERSION"
git push origin "$VERSION"
gh release create "$VERSION" --repo "$REPO" --title "Emberdoor $VERSION" --notes-file CHANGELOG.md
```

Whole-file `--notes-file CHANGELOG.md` was acceptable for the very first release only, when the file
held one version. Afterwards, notes come from one section (see `publish-release`). Once
`.github/workflows/release.yml` exists in the tree, pushing the tag also starts it; read its result as
in `publish-release` step 10.

### 9. Verify the marketplace installs

In a Claude Code session, in a scratch directory:

```
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
```

Expected: the marketplace lists thirteen plugins and `emberdoor-core` installs. This is the only step
that proves the artifact works for a user, and the one most likely to be skipped. It was not done by
hand for 0.1.0: `/plugin` is an interface command, so the automated check only confirmed that the
manifest resolves over raw.githubusercontent and that all twelve `plugin.json` files return 200. Since
2026-12-07 the `smoke-install` job of `release.yml` does the non-interactive equivalent.

## Gates

1. After step 1: all three commands green, otherwise do not publish a repository whose own CI would go
   red on the first push.
2. Before step 3: the repository must not already exist. If it does, this is the wrong runbook.
3. After step 6: a red `Validate` on the first push means the repository is publishing something its
   own rules reject. Fix and push again before announcing anything.

## Rollback

| Step | Undo |
|---|---|
| 2 | `git reset --soft HEAD~1` |
| 3 | `gh repo delete "$REPO"` (asks for confirmation) |
| 4 | `gh api -X DELETE "repos/$REPO/pages"` |
| 5 | Nothing reliable. The content is public. |
| 8 | `gh release delete "$VERSION"`, `git push --delete origin "$VERSION"`. First release only, and only before anyone fetched it; for any later release a tag is never moved or deleted (see `publish-release`). |

**Point of no return: step 5.** Once pushed, assume the content is permanent: forks, clones, caches
and archives all copy it within minutes. A secret pushed here must be rotated, not deleted.

## Known traps

1. **Enable Pages BEFORE the push, not after, or the first run is red.** A push triggers
   `Documentation` immediately, and `actions/configure-pages` fails with *"Get Pages site failed.
   Please verify that the repository has Pages enabled"* if Pages is not enabled yet. Observed on the
   0.1.0 release: the first run failed in 8 seconds. The step order above enables Pages first. If it
   happened anyway, re-run (`gh run rerun <id> --repo "$REPO"`), which succeeds unchanged. `Validate`
   is unaffected.
2. **`gh repo create --source=<absolute path>` can refuse a valid repository.** It reported
   *"/path is not a git repository. Run `git -C "/path" init`"* while `git -C /path rev-parse
   --is-inside-work-tree` returned `true`: `gh` resolves `--source` against its own working
   directory. Create the repository without `--source`, then attach the remote yourself:
   `git -C "$ROOT" remote add origin git@github.com:$REPO.git`. Avoid `cd` for this: a `cd` in a
   compound command makes the permission layer unable to determine which directory a later relative
   path reads, and it prompts even under a bypass mode. Use absolute paths throughout.
3. **Starlight emits no page at the site root, so the repository homepage 404s.** Every locale is
   prefixed, the default one included, so `dist/index.html` is never generated and `$PAGES_URL/`
   (the exact URL passed to `--homepage`) returns 404 while `/en/` and `/it/` return 200. The
   definition of done missed this for a whole release because it only checked the two locale roots.
   Fix: `site/public/index.html`, copied verbatim by Astro, holding
   `<meta http-equiv="refresh" content="0; url=/en/">`; the base path belongs in that URL
   like in every other internal link. The file exists in the tree today; if `/` 404s, check it first.
4. **Astro Starlight 0.39 or later changed the sidebar API.** Autogenerated groups must be
   `{ label, items: [{ autogenerate: { directory } }] }`; the older `{ label, autogenerate }` shape
   fails the build with "Did not match union". Symptom: `AstroUserError: Invalid config passed to
   starlight integration`.
5. **`git` writes to stderr in an empty repository.** Any hook shelling out to `git log` must pass
   `stdio: ['ignore', 'pipe', 'ignore']`, or the error text leaks into the session on first run.

## Definition of done

- `Validate` and `Documentation` are green on `main`.
- `$PAGES_URL/`, `$PAGES_URL/en/` and `$PAGES_URL/it/` all return 200. The bare `$PAGES_URL/` is the
  one advertised as the repository homepage and the one a static-site generator is most likely to
  leave unbuilt: check it first, not last.
- `/plugin marketplace add fedcal/emberdoor` lists thirteen plugins in a real session.
- The tag exists on `origin`, and the release exists with notes.

## Changelog

- 2026-12-08 - Split out of `publish-release`, which had grown to 535 lines with this first-publication
  procedure on top and the routine release buried under "Subsequent releases". Content, rollback table
  and the five first-publication traps moved here unchanged in substance; step order now enables
  Pages before the push (trap 1 describes why; the previous order was the one that produced the red
  run). `lastVerified` stays at the date this was last executed end to end (0.1.0, 2026-09-03); the
  reordering of Pages before the push was not re-executed.
- 2026-09-03 - Executed end to end for 0.1.0 (history of `publish-release`): the three first-run
  traps were hit and recorded. Step 9 stayed unverified by hand.
