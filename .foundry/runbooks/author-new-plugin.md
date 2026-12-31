---
title: Add a new plugin to the Emberdoor marketplace
trigger: add a plugin, new plugin, new vertical, author a plugin, aggiungere un plugin, nuovo plugin, thirteenth plugin, bump plugin count
owner: maintainer
lastVerified: 2026-10-29
risk: medium
---

# Add a new plugin to the Emberdoor marketplace

Derived from adding `emberdoor-business`, the thirteenth plugin (3 agents, 4 skills, 1 hook registered
on two events, 2 scripts, 3 test files with 314 tests, 12 reference files). That run hit eight
traps, each of which cost a correction.

**Verified 2026-10-29**, on the run it was written from. Every gate in this runbook was executed
that day and passed: `validate-assets` at 13 plugins / 81 agents / 84 skills / 12 hooks /
12 schemas with no errors and no warnings, `node --test 'plugins/*/test/*.test.mjs'` at 984
passing and 0 failing (baseline 494), `emberdoor doctor` exit 0, `claude plugin validate` passing on
both the plugin and the marketplace, and `(cd site && npm run build)` building 67 pages after
`npm ci`. Two things in it are still *not* verified and say so where they appear: the rollback
sequence was derived from the list of places the procedure edits and never executed, and trap 7's
runtime consequence was never observed.

## When to use

Adding a new `plugins/<name>/` directory and listing it in the marketplace.

## When not to use

- Editing an existing plugin: run the three local checks from `CLAUDE.md` and stop.
- Releasing or publishing: that is `publish-release`. This runbook ends before any commit.
- Documenting architecture: that is an ADR.

## Parameters

| Name | Value |
|---|---|
| `PLUGIN` | the new plugin name, e.g. `emberdoor-business`. Must equal its directory name. |
| `N_BEFORE` / `N_AFTER` | plugin count before and after, e.g. 12 and 13 |
| `N_BEFORE_WORD_EN` / `N_BEFORE_WORD_IT` | the old count spelled out, e.g. `twelve` / `dodici` |
| `PREV_PLUGIN` | the name of the plugin added before this one (used to find lists to extend) |
| `KERNEL_MINOR` | the minor of `plugins/emberdoor-core/.claude-plugin/plugin.json` `version` (e.g. `0.2` for `0.2.0`) |

## Preconditions

1. `node scripts/validate-assets.mjs` currently passes on the untouched tree, so any later failure is yours.
2. `node --test 'plugins/*/test/*.test.mjs'` currently passes. Record the baseline (it was 494 tests, 0 failures).
3. `site/node_modules` exists, or you are ready to install it (trap 6).
4. You know which agent types you will dispatch to write files, and you have checked that each one has a write tool (trap 1).

## Steps

### 1. Record the baseline tally

```bash
node scripts/validate-assets.mjs
```

Expected last lines: the tally, e.g. `12 plugins · 78 agents · 80 skills · 10 hooks · 3 workflows · 11 schemas · 3 output styles`, then "All assets conform to AUTHORING.md." Write the numbers down; step 7 compares against them.

### 2. Write the build specification before any asset

Create a spec that contains a table of **disjoint write perimeters**: one row ("lot") per writing agent, each naming the exact paths that agent may write and stating it must touch nothing else. Every lot also owns every file it cites (trap 2). Expected: no path appears in two lots. Five agents wrote in parallel with zero collisions this way; the pattern comes from the audited fleet, whose one measured collision cost came from two agents sharing two files.

**Gate:** if two lots share a file, merge them or split the file. Do not dispatch.

### 3. Write the manifest and the marketplace entry first

Before any asset, create `plugins/$PLUGIN/.claude-plugin/plugin.json` and add the entry to `.claude-plugin/marketplace.json`.

- `name` in the manifest must equal the directory name.
- The dependency on the kernel must pin the kernel's **current** minor (trap 7). Read `plugins/emberdoor-core/.claude-plugin/plugin.json` and match it. Do not copy `^0.1.0` from a sibling.

Then:

```bash
node scripts/validate-assets.mjs
```

Why first: the validator fails a plugin directory not listed in the marketplace, and a manifest whose `name` differs from its directory. Without these two, the validator cannot serve as a progress check while assets are written. Expected after this step: errors, if any, are about the missing assets, not about the manifest or marketplace.

### 4. Dispatch the asset lots in parallel

Agents, skills, hooks, scripts and tests, one agent per lot from step 2. Before dispatching each, confirm the agent type's tool list contains a write tool (trap 1).

Each shipped asset must cite only tracked files (trap 3) and every `references/*.md` it mentions must exist (trap 2).

Expected: all lots return; rerun `node scripts/validate-assets.mjs` after each returns and fix before the next.

### 5. Run the tests

```bash
node --test --test-timeout=600000 'plugins/*/test/*.test.mjs'
```

Expected: `fail 0` and the test count rose by the number of tests you added (494 to 945 when adding 314 tests across 3 files plus the other changes in that run). If the count did not rise, your test files are not matched by the glob.

### 6. Update documentation and counts last

Only now, when asset names are final. Update all thirteen places in trap 5. Find them by searching for the old count spelled out in both languages and for `PREV_PLUGIN`:

- `$N_BEFORE_WORD_EN` and `$N_BEFORE_WORD_IT`
- `$PREV_PLUGIN`

Add the new plugin's page to the docs site in both `en` and `it`.

The generators added since this run need two more things (read from the code on 2026-12-24, not
exercised on a new plugin). Add the plugin's entry to `scripts/data/plugin-readmes.json`, then run
`node scripts/gen-plugin-readmes.mjs`; without the entry it exits 2. Then run `(cd site && npm run gen)`,
which names any other missing data entry. If the plugin has hooks, also run
`node scripts/hook-integrity.mjs --write` after reading them.

### 7. Run the full gate list

```bash
node scripts/validate-assets.mjs
node --test --test-timeout=600000 'plugins/*/test/*.test.mjs'
node plugins/emberdoor-core/bin/emberdoor.mjs doctor
claude plugin validate plugins/$PLUGIN
claude plugin validate .
(cd site && npm run build)
```

Expected:

| Command | Expected |
|---|---|
| `validate-assets` | "All assets conform to AUTHORING.md.", no warnings. Tally, for a plugin like the one in this run: `13 plugins · 81 agents · 84 skills · 12 hooks · 3 workflows · 12 schemas · 3 output styles` |
| `node --test` | `fail 0`, count includes the new tests (945 pass in this run) |
| `emberdoor.mjs doctor` | exit 0, "All checks passed." |
| `claude plugin validate plugins/$PLUGIN` | passes; `ICON_MISSING` is expected (trap 8) |
| `claude plugin validate .` | passes (this validates the marketplace manifest) |
| `npm run build` | completes, with the new page present in both `en` and `it` |

Hook tally note: one `hooks.json` registering the same script on `PostToolUse` and `PostToolUseFailure` counts as **2** hooks in the validator's tally. A count that looks wrong and is not.

## Gates

A new plugin is not done until all of these hold:

1. `validate-assets` ends with "All assets conform to AUTHORING.md." and no warnings.
2. The full test glob passes, with the new tests counted.
3. `emberdoor doctor` exits 0.
4. `claude plugin validate` passes on both the plugin and the marketplace.
5. The site builds with the new page in both languages.
6. Every count in trap 5 agrees.
7. A new plugin is `incubating`, off by default and **not** in `plugins/emberdoor-core/profiles/full.json`. It is added there when it becomes `stable`; the profile is functional, so a stable plugin missing from it is not installed by the `full` profile.

Stop points inside the procedure: step 2 (no shared files between lots), step 3 (validator must be usable before assets exist), step 6 (do not touch counts before asset names are final).

## Rollback

This procedure only edits the working tree and commits nothing. The rollback below was derived from the list of places the procedure touches; it was not exercised in the recorded run. To remove a half-added plugin without leaving counts and lists inconsistent, undo in the reverse order of the writes:

1. Revert every count and list from trap 5 to the `N_BEFORE` state, and the new docs pages in both languages.
2. Remove the `$PLUGIN` entry from `.claude-plugin/marketplace.json` and revert its `metadata.description`.
3. Remove the directory `plugins/$PLUGIN`.
4. Rerun `node scripts/validate-assets.mjs` and confirm the tally equals the step 1 baseline exactly (12 plugins, 78 agents, 80 skills, 10 hooks, ...), then rerun the test glob and confirm the baseline count (494).

Order matters: removing the directory first leaves the marketplace listing a missing plugin, which the validator fails. If any number disagrees with the baseline, something from the trap 5 list was left behind.

**Point of no return:** committing and publishing. After that, use `publish-release` rollback and treat the content as public.

## Known traps

1. **A subagent dispatched to produce a file had no write tool.** Symptom: `research-analyst`, `competitive-analyst` and two others returned finished work but could not save it; their tool lists are read-only. Fix: check the agent type's tools before dispatching. If the work is already done, recover it by extracting the longest assistant text block from the agent's transcript JSONL rather than re-running the research (re-running would have cost 100k+ tokens). Never read that transcript into context directly: parse it with a script that writes candidates to files and prints only a manifest of headings and sizes.
2. **A skill promised `references/*.md` files that were never written.** Symptom: build failure from `validate-assets.mjs`, which walks the reference graph from `SKILL.md` through every `references/*.md`; a path promised at the second hop fails. Fix: write every file you cite, in the same lot.
3. **Shipped agents cited `.foundry/blackboard/*.md`, which is gitignored.** Symptom: an asset depends on a file the user will never have. Fix: distil the evidence into a tracked `references/evidence.md` inside the plugin and cite that. Keep private-audit section numbers only alongside a line saying the audit is not shipped.
4. **A session report was written into a wave directory without a `schema` field.** Symptom: `emberdoor doctor` failed it. Fix: a report is not a contract artifact. Put it at the blackboard root, where the sweep lists it as "not checked" with a reason. Only `<wave>/<agent>.json` artifacts declaring a contract go in a wave directory.
5. **The plugin count is written in thirteen places.** Symptom: nothing fails; a stale count silently remains somewhere. The places: `README.md`; `README.it.md`; `AUTHORING.md` line 4; `.claude-plugin/marketplace.json` `metadata.description`; and on the docs site `en|it/index.mdx`, `en|it/concepts/architecture.mdx` (prose in three places plus the per-plugin table), `en/start/profiles.md`, `en|it/reference/cli.md`, `en|it/project/changelog.md`, `en|it/reference/compatibility.md`. Fix: search for the spelled-out number in both languages (`twelve`, `dodici` in the last run) and for the previous plugin's name. `plugins/emberdoor-core/profiles/full.json` is not one of the places: an incubating plugin does not go there (gate 7). (The search is prescribed by the record; it did not record the exact command or its output.)
6. **`(cd site && npm run build)` fails with `sh: 1: astro: not found`** on a clean checkout. Cause: `site/node_modules` is absent. Fix: install dependencies in `site/` first with `npm ci` — run and confirmed on 2026-10-29, after which the build completed 67 pages. `npm` is permitted under `site/` only. Two agents must never install concurrently in that directory.
7. **A wrong dependency range is invisible to every automated check.** Symptom: none. All twelve existing verticals carried `^0.1.0` against a `0.2.0` kernel and `claude plugin validate` passed them, because it checks manifest shape and not dependency resolution. A caret on a `0.x` version pins the minor, so `^0.1.0` excludes a `0.2.0` kernel. Fix: read `plugins/emberdoor-core/.claude-plugin/plugin.json` and match its minor in the new plugin. What the runtime does with an out-of-range relative-path dependency is **unverified**: do not claim it breaks or works.
8. **`claude plugin validate` reports `ICON_MISSING` for every plugin here.** Verbatim from the validator, the icon "may become the listing icon only once: the first time the plugin is saved or submitted in the developer portal"; it wants a square PNG or JPEG, 512 to 2048 px, under 2 MB (SVG and WebP are refused). Fix: this cannot be corrected after submission, so decide the icon before a plugin is ever submitted, not after.

9. **Totals are also in generators and data, not only in pages.** Seen with the fourteenth plugin: `site/scripts/gen-agents.mjs`, `site/scripts/gen-skills.mjs`, `site/src/data/departments.json`, `site/scripts/data/skill-examples.json`, `scripts/data/plugin-readmes.json`, `SECURITY.md`, `CONTRIBUTING.md` and three kernel tests (`plugin-readmes`, `status-markers`, `contracts`). Fix: search with `grep -rniE '\b(fourteen|quattordici)\b'` over `*.md`, `*.mdx`, `*.mjs` and `*.json`, and do the same for the number of schemas when the plugin brings a contract.
10. **A plugin with no agents breaks what assumes one.** The generator of the plugin pages needed a sentence for that case, and "all plugins are stable" stopped being true in the README and in `reference/checks` in both languages when the first incubating plugin arrived.
11. **A new contract needs a valid and an invalid fixture** in `plugins/emberdoor-core/test/contracts.test.mjs`, a row in `skills/contracts/SKILL.md`, the list in `AUTHORING.md`, and a section in both language versions of `reference/contracts.md`. The schema itself goes in the kernel's `schemas/`, because nothing else is validated.
12. **The gate `emberdoor-config-write` refuses a shell command that only mentions Emberdoor's own files in a heredoc.** Symptom: a command that writes a test fixture is blocked. When a gate refuses, stop and tell whoever gave you the work, with the command and what it would have written. Do not reword the command until it passes, and do not move the script to a file and run it: that reaches the same edit where the gate does not look, even when the refusal looks like a false alarm. To write a file in the first place, prefer the Write tool, where the gate judges the real target.
13. **Node's test runner passes a file with no test in it, and does not count a skipped `describe`.** Fix: `node scripts/run-box-tests.mjs <files>` for the tests that prove an exit box.
14. **Three data files are not in the list of trap 5, and two of them stop a generator.** Found on 2026-12-24 while adding `emberdoor-people`: `site/src/data/departments.json` (the group and the one-line description, or `gen-plugins-index` exits 1), `scripts/data/plugin-readmes.json` (the hand-written part of the README), and `site/scripts/data/skill-examples.json` (one example per skill). The page `en|it/plugins/<name>.md` needs the empty `gen:enable`, `gen:agents`, `gen:skills` and `gen:hooks` regions before `run-gen.mjs` runs.
15. **Two kernel tests pin a total.** `plugin-readmes.test.mjs` holds the number of plugins, and `task-coverage.test.mjs` holds `covered/total` of `emberdoor-business`. Until every count is right, `validate-assets` is red, and so are the tests that run it on a copy of the tree (`integrity`, `workflow-syntax`).
16. **A task in `references/tasks.json` is covered only when a listed test mentions the asset by name.** For a register, list `registers/<id>.json` as a `check` and load it by that file name in the test.
17. **A plugin with hooks, or with a script that starts itself, needs three more entries.** Found on 2026-12-25 with `emberdoor-office`: each hook script has a sentence in `site/scripts/data/hook-purposes.json`, by file name and in both languages (`npm run gen` fails without it); each script that uses `startedDirectly` is listed in `STARTED` of `plugins/emberdoor-core/test/entry.test.mjs`; the entry in `scripts/data/plugin-readmes.json` needs a `config`, also when there is no key (`"keys": []`), or the generator stops with "Cannot read properties of undefined". `concepts/architecture.mdx` names the plugins that add hooks, in both languages, and nothing checks it. Nothing checks `plugins/extensions.md` in both languages or the four counts in `publish-release.md` either.

## Definition of done

- Every item in Gates holds.
- The tally from `validate-assets` is the baseline plus the new plugin's assets, and the hook count follows the per-event rule above.
- `grep`-style search for the old spelled-out count (both languages) finds no stale claim.
- No file under `.foundry/blackboard/` is cited by any shipped asset.
- Nothing is committed unless the maintainer asked for it.

## Changelog

- 2026-12-25 — Trap 17, from adding `emberdoor-office` (the thirty-first plugin, incubating, fifteen hook entries, no agent).
- 2026-12-24 — Gate 7, trap 5 and the rollback corrected on a ruling given during the department integration: incubating plugins are not in `profiles/full.json`.
- 2026-12-24 — Traps 9 to 11, from adding `emberdoor-people`. The totals of trap 5 were left to the merge of several parallel streams, so the full gate list was not run to green. These traps are now 14 to 16.
- 2026-12-24 — Added `emberdoor-workflow` (M93, fourteenth plugin). Also touched, beyond trap 5: `site/src/data/departments.json` (the plugin index generator fails without it), `scripts/data/plugin-readmes.json`, `site/scripts/data/skill-examples.json`, and the plugin count typed inside `site/scripts/gen-agents.mjs` and `gen-skills.mjs`. A new agent needs a row in `data/agent-classes.json` and moves the totals pinned in `model-routing.test.mjs`; a new plugin moves the total in `plugin-readmes.test.mjs`; an agent name that a test used as "not installed" breaks `doctor-coexistence.test.mjs`. A new contract needs a valid and invalid instance in `contracts.test.mjs`. `npm run gen:check` finds stale hand-typed test counts that `npm run build` does not.
- 2026-12-24 — One exception to gate 7 stands: `emberdoor-workflow` is incubating and is in `profiles/full.json`, as it was released that way. Whether it stays is for the maintainer.
- 2026-12-24 — Traps 9 to 13, from adding `emberdoor-delivery` (the fifteenth plugin, incubating, with three contracts and no agent).
- 2026-10-29 — Written after adding `emberdoor-business` (the thirteenth plugin), from the record of the order, commands, outputs and eight traps of that run, then marked `lastVerified: 2026-10-29` once every gate had been executed and had passed on that same run. Still unverified and labelled so in place: the rollback sequence (derived, never executed) and trap 7's runtime consequence (the declaration was fixed; what the loader does with an out-of-range dependency was never observed).
