---
title: Contributing
description: The quality bar for an Emberdoor asset and the four checks to run locally before opening a pull request.
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Contributions are welcome. Two documents govern them:

- [`AUTHORING.md`](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) — **normative**, and
  enforced by CI. Read it first. A readable walkthrough is at
  [Authoring assets](/en/reference/authoring/).
- [`CONTRIBUTING.md`](https://github.com/fedcal/emberdoor/blob/main/CONTRIBUTING.md) — the process:
  branches, commits, pull requests, review.

Who has contributed, and how a contribution is recognised, is on [Contributors](/en/project/contributors/).

## The four local checks

Run all four before opening a pull request. They are the same checks CI runs. CI runs the unit tests on every supported Node LTS line (listed in `scripts/data/node-lts.json`) on Linux, macOS and Windows. The oldest line is the floor, so use 22 or later.

```bash
node scripts/validate-assets.mjs                    # every asset against AUTHORING.md
node scripts/rename/rename.mjs --check          # no former product name left behind
node --test 'plugins/*/test/*.test.mjs'  # unit tests, every plugin
cd site && npm ci && npm run build                  # the documentation site
```

| Check | What it catches |
|---|---|
| `validate-assets.mjs` | A marketplace entry with no plugin directory, a `plugin.json` whose name does not match its directory, missing agent or skill frontmatter, a `model` or `effort` outside the allowed enum, a `SKILL.md` body over 500 lines, and Italian text leaking into an asset. |
| `rename.mjs --check` | A former product name in a tracked file, outside history and compatibility code. |
| `node --test` | Regressions in the kernel: path resolution, the memory store, the index builder, the JSON Schema validator, token accounting. |
| `npm run build` | Invalid frontmatter and any page that does not compile. It does not check links. |
| `npm run gen:check` (in `site/`) | A generated page (changelog, profiles, troubleshooting) that differs from what its generator produces. Fix with `npm run gen`. |
| `npm run check:links` (in `site/`, after the build) | Broken internal links and anchors in the built site; exit 1 on any. |

Only the site build needs `npm`. The other three use the Node.js standard library, because Emberdoor itself
has zero runtime dependencies and the tooling holds itself to the same rule.

## What GitHub does with your pull request

- If you are not a maintainer of the repository, the workflows on your pull request do not start
  until a maintainer approves them. Expect no check results before that.
- `main` accepts changes only through a pull request with green checks, the unit tests on every
  operating system and Node line included. A macOS job can end as `cancelled` when GitHub has no
  runner free. A maintainer re-runs it; you do not need to push again.
- Only actions owned by GitHub may run in a workflow, each pinned by full commit SHA with the version
  in a trailing comment. A third-party action is refused.
- GitHub deletes the branch in this repository when the pull request is merged. A branch in your fork
  is yours to delete.

## The quality bar

An asset ships only if all of these hold. This is the checklist reviewers work from.

- [ ] It names **concrete** artifacts: real file paths, real commands, real config keys.
- [ ] It states **when not to use it** and what it deliberately does not cover.
- [ ] It defines **measurable** exit criteria — thresholds, counts, gates — not "make it good".
- [ ] It declares `model:` and `effort:` and respects the routing table.
- [ ] It declares input and output contracts (agents), or progressive disclosure (skills).
- [ ] It degrades gracefully when an optional capability — an MCP server, a CLI such
      as `gh` — is absent: detect, announce, continue.
- [ ] The body is 500 lines or fewer; longer material lives in `references/`.
- [ ] It cites the standard it enforces where one exists: a WCAG 2.2 SC number, an OWASP ASVS
      control id, an ISO clause, a GDPR article, an RFC number.

The rule that catches most first contributions is **no generic filler**. An asset that would apply
unchanged to any project is a defect, not a starting point.

## Rules that are not negotiable

| Rule | Consequence if broken |
|---|---|
| English only inside plugins | `validate-assets.mjs` warns on Italian markers (exit 0); it fails only with `--strict`, which CI does not pass |
| No vendored third-party content | PR rejected; everything here is original Apache-2.0 work |
| Do not require, invoke or detect another plugin | PR rejected. Emberdoor is self-contained; the validator fails on an asset that names one |
| Zero runtime dependencies | PR rejected; standard library only |
| Cross-platform hooks, exec form only | PR rejected; no shell pipelines |
| Never edit a `*.v1` schema in a breaking way | Add `*.v2` instead |

## Where things go

| Contribution | Location |
|---|---|
| A new agent | `plugins/emberdoor-<vertical>/agents/<domain>-<role>.md` |
| A new skill | `plugins/emberdoor-<vertical>/skills/<verb>-<object>/SKILL.md` |
| Reference material for a skill | `references/` beside the `SKILL.md`, loaded on demand |
| A new contract | `plugins/emberdoor-core/schemas/<noun>.v<major>.schema.json` |
| A new jurisdiction | `plugins/emberdoor-legal/packs/<id>.json` — see the pack format in [emberdoor-legal](/en/plugins/legal/) |
| Documentation | `site/src/content/docs/{en,it}/…`, both languages |

Documentation is bilingual EN/IT and lives in `site/`, never inside a plugin. Italian pages keep
identical filenames and `sidebar.order`; only the content is translated.

## Issue templates

The repository ships seven files under `.github/ISSUE_TEMPLATE/`: `bug.yml`, `asset.yml` (an asset proposal), `jurisdiction.yml` (a jurisdiction pack proposal), `docs-wrong.yml` and `docs-missing.yml` (documentation), `tester-feedback.yml` (feedback from someone trying Emberdoor) and `config.yml`, which routes anything else.

Use the jurisdiction template for a compliance pack: it asks, per control, whether the citation was
confirmed against an official text — which is the question that decides whether
`unverifiedCitation` stays `true`.

Expected exit codes of the four local checks: `node scripts/validate-assets.mjs` exits `0` when clean (warnings, including Italian markers, still exit `0`; only `--strict` fails on them) and non-zero on an error; `rename.mjs --check` exits `0` when clean and `1` when a former name is left; `node --test` exits `0` when every test passes and `1` otherwise; `npm run build` exits `0` and prints `Complete`. `npm run gen:check` and `npm run check:links` exit `1` on drift or a broken link.

## Licence

Apache-2.0. By contributing you agree your contribution is licensed under it. See
[`LICENSE`](https://github.com/fedcal/emberdoor/blob/main/LICENSE) and
[`NOTICE`](https://github.com/fedcal/emberdoor/blob/main/NOTICE).
