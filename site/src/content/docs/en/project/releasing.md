---
title: Release process
description: "How an Emberdoor release reaches users: lockstep bump, gates, release tag, per-plugin tags, GitHub release, smoke install, and Anthropic's directory."
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

This page is for maintainers. The authoritative, step-by-step procedure is the `publish-release`
runbook (`.foundry/runbooks/publish-release.md`); this page explains the shape of it and why each
step exists. For what a user does with a release, see [Update Emberdoor](/en/start/updating/).

## What "published" means here

`fedcal/emberdoor` is itself the marketplace: `.claude-plugin/marketplace.json` lists 35 plugins
under `plugins/`, all at one version. Users read `marketplace.json` from the default branch, so
**pushing it to `main` publishes it**; there is no separate upload. Two further things make a
release usable and checkable, and both are now automated:

- A user's `claude plugin update` installs a new copy only when `version` in `plugin.json` changed,
  so every release bumps all 35 plugins.
- A dependency range such as `emberdoor-core ^0.3.0` resolves against git tags named
  `<plugin-name>--v<version>` on this repository, so every release also carries one for each of the 35 plugins.

Sources: [publish](https://code.claude.com/docs/en/plugins/publish) and
[plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies), retrieved 2026-12-07.

## How versions are numbered

Numbering rolls over after patch 10: `0.2.9`, `0.2.10`, `0.3.0`, `0.3.1` … `0.3.10`, `0.4.0` …, so
a minor holds at most eleven releases and there is no `0.2.11`. A version number does not mark a
roadmap phase; phases are named in the roadmap. Because a caret on `0.x` pins the minor, **every
release that starts a new minor rewrites every `emberdoor-core` range in the same commit** (`^0.3.0`
now, `^0.4.0` at the next minor), and users update the kernel and the verticals together
(`ADR-0007`, `docs/adr/`). Work out the number from this rule before the bump commit.

## The flow

1. **Lockstep bump** on a `release/X.Y.Z` branch: `version` in every
   `plugins/*/.claude-plugin/plugin.json`, `metadata.version` in the marketplace, and the changelog
   cut (`## [Unreleased]` becomes `## [X.Y.Z] — DATE` in `CHANGELOG.md`; then run `npm run gen` in `site/` and commit, because both site changelog pages are generated from that file and `npm run gen:check` fails otherwise).
2. **Gates**, locally and in CI: `validate-assets`, the unit tests, the site build, and
   `node scripts/release-tags.mjs --check`. The last one fails, naming the file, when a
   `plugin.json`, the marketplace version, an entry name or the changelog heading disagree. It runs
   in the `Validate` workflow on every pull request, so a half-bumped release cannot reach `main`.
3. **Merge the pull request** with a merge commit (never a squash: the tag must sit on the
   commit CI built), and wait for `Validate` to pass on `main`.
4. **Tag** that commit, annotated, and push the tag:

   ```bash
   git tag -a "vX.Y.Z" -m "Emberdoor vX.Y.Z"
   git push origin "vX.Y.Z"
   ```

5. **The `Release` workflow** (`.github/workflows/release.yml`) starts on that tag push and runs five
   jobs. It can also be started by hand with a version input, to re-run any of it.

   | Job | What it does | Fails when |
   |---|---|---|
   | `verify` | Runs `release-tags.mjs --check --tag vX.Y.Z` on the tagged commit. | The tag is lightweight, malformed or off `main`; the manifests, marketplace and changelog disagree; no `Validate` run succeeded on that commit. |
   | `plugin-tags` | Creates and pushes the `<plugin>--vX.Y.Z` annotated tags, one for each of the 35 plugins, on the same commit (`contents: write`, this job and `release` only). | A tag of that name exists on a different commit. |
   | `parts` | Makes the source archive and the list of its parts, and signs a statement of where they were built. It cannot write to the repository. | A plugin has another version or no licence, or brings packages that the list would not name. |
   | `release` | Creates the GitHub release if it does not exist, with those files and with notes cut from `[X.Y.Z]` only. Then it adds the check results of the commit. | That section is empty, or only some of the four check results are there. |
   | `smoke-install` | In an empty configuration directory: adds `fedcal/emberdoor#vX.Y.Z`, installs `emberdoor-core` and `emberdoor-dev`, and checks that `claude plugin list --json` reports X.Y.Z for both. | An install fails or reports another version. |

   Re-running skips tags that already sit on the same commit and leaves an existing release alone.
   Nothing in it moves or deletes a tag.
6. **Read the run.** A red `smoke-install` means a user installing that tag gets something other than
   the release. It cannot be fixed by moving the tag: publish the next patch.

The script can be used alone:

```bash
node scripts/release-tags.mjs                      # list the tags it would create
node scripts/release-tags.mjs --create --dry-run   # what would be created, skipped or refused
node scripts/release-tags.mjs --create --push      # create and push; skips same-commit tags, exit 1 on a tag elsewhere
```

It uses plain `git`, so it needs no `claude` binary. `claude plugin tag --push` from each plugin
directory creates the same tags; use the script because it does all 35 plugins and refuses to move one.

The job table above mirrors the five jobs in `.github/workflows/release.yml` (`verify`, `plugin-tags`, `parts`, `release`, `smoke-install`). The step-by-step procedure is the `publish-release` runbook: read it with the `runbook_get` tool of the `emberdoor` MCP server, name `publish-release`.

## What a release carries

The first release made by a workflow that has the `parts` job is the first to carry these files. Earlier
releases have none of them.

| File | What it is |
|---|---|
| `emberdoor-X.Y.Z.tar.gz` | The source at the tag. |
| `emberdoor-X.Y.Z.cdx.json` | The list of its parts, in [CycloneDX 1.5](https://cyclonedx.org/docs/1.5/json/): each plugin with its version, its licence and the plugins it needs. The plugins bring no third-party package, and a plugin that did would stop the job. The packages that build this site and the desktop app are not in it. |
| `emberdoor-X.Y.Z.provenance.sigstore.json` | The signed statement that this repository's workflow built the two files above, and from which commit. |
| `check-result-*.json` | Four results for the tagged commit: the tests, the search for credentials, the search for known weaknesses in the dependencies, and code scanning. |

To check that the files come from this repository:

```bash
gh release download vX.Y.Z --repo fedcal/emberdoor --pattern 'emberdoor-*'
gh attestation verify emberdoor-X.Y.Z.tar.gz --repo fedcal/emberdoor
gh attestation verify emberdoor-X.Y.Z.cdx.json --repo fedcal/emberdoor
```

This says where a file was built and that it has not changed since. It does not say that the code is free
of defects.

## What the smoke install does and does not prove

It was run locally on 2026-12-07, with Claude Code 2.1.332 (the version `validate.yml` pinned then) and an
empty `CLAUDE_CONFIG_DIR`, with no login: `plugin marketplace add`, `plugin install` and
`plugin list --json` all work unauthenticated. So the job needs no secret. It proves that the tag is
a valid marketplace, that a kernel and a vertical install from it, and what version they report. It does **not**
start a session, so it does not prove a hook fires or the MCP server answers; the runbook keeps the
interactive check as a manual step.

## Rolling back

Never delete or move a published tag: consumers pin tags and digests, and the history is the audit
trail. Withdraw a bad release by publishing the next patch, and say in its changelog entry which
version is withdrawn and why. Users who already updated receive the patch the way they received the
release.

## What GitHub enforces

Since 2026-12-24 the repository has these protections. A release has to pass through them.

- A change reaches `main` only through a pull request with green checks, the unit test matrix
  included. The repository admin role can bypass this rule on a pull request only, and `main` cannot
  be force-pushed or deleted by anyone.
- Tags matching `v*`, `*--v*` and `desktop-v*` cannot be moved or deleted, with no bypass. A tag on
  the wrong commit stays: publish the next patch.
- Only actions owned by GitHub may run, each pinned by full commit SHA.
- Workflows from any outside contributor wait for a maintainer to approve them.
- GitHub deletes a branch when its pull request is merged.

## Anthropic's directory

Anthropic's directory is a **separate channel** from this marketplace. It is the catalog people
browse on claude.ai and in Cowork; a plugin added there reaches Claude Code through account sync.
What the official documentation says (retrieved 2026-12-07):

- You submit at [claude.ai/directory/manage](https://claude.ai/directory/manage), and submitting
  requires a paid claude.ai plan.
- `claude-plugins-official` does not take submissions through that portal, and the repository's
  README says pull requests there are not monitored. There is no pull request route to it.
- The portal applies directory rules that `claude plugin validate` does not check, and also runs a
  safety scan and policy review, so a clean local run does not guarantee acceptance.

**Emberdoor is not listed in Anthropic's directory today.** Nothing has been submitted. What is known
about whether it could be:

- `claude plugin validate plugins/emberdoor-core --strict` passes on Claude Code 2.1.358 (run
  2026-12-24), with one directory-check warning, a missing icon, and a note about `bin/`: *"Claude Code
  loads plugins with files in bin/, but claude.ai refuses them. To publish there, move the files
  elsewhere and run them by path."* `emberdoor-core` ships its CLI there (`bin/emberdoor.mjs`). Claude Code
  is unaffected; the directory is. Moving it is a decision about the `emberdoor` command on the path, and
  has not been taken. No other plugin has a `bin/` directory.
- Which components load outside Claude Code is a question this project has **not answered**. The
  official [component support table](https://claude.com/docs/plugins/platform-support#compare-component-support-by-app)
  lists it per app; it has not been compared against Emberdoor's hooks, MCP server and workflows, which
  carry the gates. A plugin whose gates only run in Claude Code would reach claude.ai users without
  them.

Until both are answered, this marketplace is the only supported way to install Emberdoor.
