# Contributing to Emberdoor

Emberdoor is a set of Claude Code plugins. The bar for what goes in is high on purpose: an agent or
skill that could apply to any project unchanged adds noise and cost to every session that loads it.

## Read this first

[`AUTHORING.md`](./AUTHORING.md) is **normative**. It defines the frontmatter schemas, model and
effort routing, the memory model, the I/O contracts and the quality bar. CI enforces most of it
mechanically; a reviewer enforces the rest. A pull request that has not been checked against it
will be sent back for that reason alone.

## The quality bar, in short

An asset ships only if all of these hold:

- [ ] It names **concrete** things: real file paths, real commands, real config keys, real thresholds.
- [ ] It states **when not to use it** and what it deliberately does not cover.
- [ ] Its exit criteria are **measurable** — numbers, not adjectives.
- [ ] It declares `model:` and `effort:` per the routing table.
- [ ] Agents declare `## Input contract` and `## Output contract`.
- [ ] `SKILL.md` is under 500 lines; depth lives in `references/`.
- [ ] It degrades gracefully when an optional dependency is missing.
- [ ] It cites the standard it enforces, where one exists (WCAG SC, OWASP ASVS id, RFC, ISO clause).

The commonest reason a contribution is rejected: it reads like it could apply to any project. If
removing the domain words would leave a generic template, it is not ready.

## Before you open a pull request

Use Node.js 22 or later. CI runs the unit tests on every supported Node LTS line (listed in `scripts/data/node-lts.json`) on Linux, macOS and Windows.

```bash
node scripts/validate-assets.mjs                    # every asset against AUTHORING.md
node scripts/rename/rename.mjs --check          # no former product name left behind
node --test 'plugins/*/test/*.test.mjs'  # unit tests, every plugin
cd site && npm ci && npm run build                  # documentation site
```

All four must exit `0`. `validate-assets.mjs` exits `1` on an error; it also prints warnings, which
do not fail the run. `rename.mjs --check` exits `1` when a tracked file holds a former product name outside
history and compatibility code. `node --test` exits non-zero on any failing test. If you changed kernel
behaviour, add a test that fails without your change.

If you changed documentation, see [Contributing documentation](#contributing-documentation).

## What GitHub does with your pull request

- If you are not a maintainer of this repository, the workflows on your pull request do not start
  until a maintainer approves them. Expect no check results before that.
- `main` accepts changes only through a pull request with green checks, the unit tests on every
  operating system and Node line included. A macOS job can end as `cancelled` when GitHub has no
  runner free; a maintainer re-runs it, you do not need to push again.
- Only actions owned by GitHub may run in a workflow, each pinned by full commit SHA with the version
  in a trailing comment. A third-party action is refused.
- GitHub deletes the branch in this repository when the pull request is merged. A branch in your fork
  is yours to delete.

## Contributing documentation

The site in `site/` is English (`site/src/content/docs/en/`) and Italian (`site/src/content/docs/it/`).
Reference pages are generated, so do not edit them by hand: the generators in `site/scripts/gen-*.mjs`
read the plugins, hooks, schemas and `AUTHORING.md`, and write the pages.

```bash
cd site
npm ci
npm run gen          # regenerate every generated page
npm run gen:check    # exit 1 if a committed generated page differs from the generator output
npm run build        # build the site into site/dist
npm run check:links  # exit 1 on a broken internal link or fragment; 2 if site/dist is missing
```

Run `npm run gen` after you change an asset, a hook, a schema or `AUTHORING.md`, and commit the
regenerated pages. Italian pages keep the English filename and `sidebar.order`; a missing Italian page falls back to
the English one (see `site/README.md`). To fix a wrong or missing page without writing it yourself, open a
documentation issue.

## What to work on

- **A new agent or skill in an existing vertical** — the easiest useful contribution. Open an issue
  first describing what it does and, importantly, what it will not do.
- **A jurisdiction pack** in `plugins/emberdoor-legal/packs/` — packs are data, so a new country is a
  new file, not a new prompt. State the instrument and the obligation in general terms; do not
  invent article numbers, thresholds or deadlines, and set `unverifiedCitation: true` where a
  citation could not be confirmed.
- **A new contract version** — never edit a published `vN` schema. Add `vN+1` and migrate consumers.
  The only exception is a schema whose description starts with `[experimental]`
  ([`AUTHORING.md`](./AUTHORING.md) §4). Freeze a new one with its hash, as that section says.
- **Translations** — the documentation site is English and Italian. Assets themselves stay English.

## Pull requests written by an agent

A pull request drafted or opened by an AI agent is held to the same bar as any other, and the
contributor who submits it is accountable for it.

- State in the description that an agent wrote or substantially edited the change, and name the
  contributor who reviewed it line by line before opening it.
- Run the four local checks in "Before you open a pull request" and paste their real output. An agent's claim that they pass
  is not evidence.
- Keep the change to one milestone or one defect. An agent that finds an unrelated problem opens
  an issue instead of widening the pull request.
- Generated text must be original (rule 2 of `AUTHORING.md`); the agent must not paste content
  from other repositories.
- A pull request that cannot be explained by the contributor who opened it is closed.

## What will not be merged

- Vendored or copied content from other projects, in any form. Everything here is original and
  Apache-2.0.
- Assets that require, invoke or detect another plugin. Emberdoor is self-contained: its
  engineering disciplines are its own requirements (`AUTHORING.md` §0 rule 3 and §7).
- References to `gsd-*`, the command and agent prefix of a separate third-party tool family. The
  repository does not record why `AUTHORING.md` §0 rule 4 excludes it; it is a standing rule.
- Runtime dependencies. The kernel is Node standard library only, and stays that way.
- Version numbers, prices, action SHAs or legal citations that the author did not verify.
- Working exploit code. Security assets are defensive: classes of vulnerability, detection,
  remediation.

## Commits and releases

Conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). Versioning is
SemVer, and all plugins and the marketplace move in lockstep: one release number and one tag
`vX.Y.Z` ([ADR-0001](./docs/adr/0001-lockstep-versioning.md), head of `CHANGELOG.md`). Do not bump a
single plugin; maintainers bump all of them in a release. A change that alters an existing contract, gate behaviour or a frontmatter
requirement is breaking, even when no code changes.

## How a contribution is recognised

Reports and translations count as code does. Contributors are listed on the
[Contributors](https://emberdoor.federicocalo.dev/en/project/contributors/) page, from
[`scripts/data/contributors.json`](./scripts/data/contributors.json). The list holds your public GitHub
login; a name or a personal link appears only if you give it, and you can ask to be left out. The page
says how.

The maintainer updates the list with `node scripts/contributors.mjs`: it prints what it would add and writes
only with `--apply` (exit 0 nothing to change or written, 1 a difference not written, 2 GitHub or the file
could not be read). For an opt-out, run `node scripts/contributors.mjs --leave-out <login> --apply`: it removes
the entry and notes the login in `scripts/data/contributors.leave-out`, which Git ignores. Keep that file, and
do not name the person in the commit message; the removal itself stays visible in the history. Add
design work, and reviews with no line comment, by hand. Then run `npm run gen` in `site/`.

## Reporting problems

Bugs, wrong or missing documentation, and new asset proposals: GitHub issues, using the templates.
Questions: [GitHub Discussions](https://github.com/fedcal/emberdoor/discussions); see
[`SUPPORT.md`](./SUPPORT.md). Security: see [`SECURITY.md`](./SECURITY.md) — do not open a
public issue for a vulnerability.
