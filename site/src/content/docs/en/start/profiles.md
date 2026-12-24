---
title: Profiles
description: What each of the five profiles selects, exactly what applying one changes on disk, and how to write your own.
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

A profile answers one question: for this kind of project, which plugins, which permission rules and
which enforcement level? It is a single JSON file, applied with one command.

```bash
emberdoor profile              # list
emberdoor profile oss-library  # apply
```

## The five profiles

`angular-spring-enterprise`, `full`, `oss-library`, `pa-italia` and `startup-mvp`. Their plugin sets,
`enforcement` level, `indexTokenBudget`, protected paths and permission rules are in the generated
[Profiles reference](/en/reference/profiles/), built from `profiles/*.json` on every site
build, so it cannot disagree with the files. Choose by what must not change silently:

- `angular-spring-enterprise`: CI, database migrations and production config.
- `oss-library`: `LICENSE` and `NOTICE`, because changing them has legal consequences downstream.
- `pa-italia`: an audit trail; accessibility statements and ADRs are protected.
- `startup-mvp`: speed, asking for `enforcement: "warn"`; leaked secrets and destroyed history still stop you.
- `full`: every stable plugin and `emberdoor-workflow`, for exploring Emberdoor; the other incubating ones are enabled one by one. A narrower profile keeps routing cheaper.

`protectedPaths` do not deny a write; they escalate it to you for confirmation. The built-in default
list has about 40 globs: workflows, lockfiles, `db/migrations/**`, Emberdoor's own
`.emberdoor/{config,overrides,approvals}.json`, and the lint, formatter and coverage-threshold configs
(`DEFAULT_PROTECTED_PATHS`, `lib/emberdoor.mjs`).

:::note[What warn actually softens]
`warn` softens the Bash rules from a denial to a prompt, and nothing else. At `warn`,
`startup-mvp` still hard-denies secret writes, still escalates protected paths, still verifies
completion claims and still enforces the subagent context firewall — the last two are governed by
`verifyOnStop` and `handoffSummaryTokenBudget`, not by the enforcement level. The exact matrix is
in [Gates](/en/concepts/gates/).
:::

## Scale: solo, SME, enterprise

The five profiles above answer *what kind of project*. A second, independent axis answers *how big
an organisation stands behind it*. Pick one with `--scale`:

```bash
emberdoor profile startup-mvp --scale solo
emberdoor profile angular-spring-enterprise --scale enterprise
```

The scale is stored as `scale` in `.emberdoor/config.json`. The matrix is data, not code:
`profiles/scales.json`, rendered in the [Profiles reference](/en/reference/profiles/#scales).
The scale axis is not a context profile, so `emberdoor profile` never lists or applies it. Allowed ids:
`solo`, `sme`, `enterprise`.

What a scale does today, and what it does not:

- **It writes `scale` and nothing else** into `config.json`. It never changes `enforcement`,
  `verifyOnStop` or any other gate's own setting. `startup-mvp --scale enterprise` keeps
  `enforcement: "warn"`.
- **`sme` and `enterprise` also enable `emberdoor-business`**, because that plugin writes the action
  ledger these scales make mandatory. `emberdoor doctor` fails when such a scale is set and the ledger
  is off (`business.actionLedger: false`, `enforcement: "off"` or the plugin disabled).
- **The two-person rule applies to MCP connector calls.** Under `enterprise`, the
  [connector gate](/en/reference/gates/connector/) denies an `outward` or `irreversible` call
  unless an approval record names an approver different from the preparer. The record is an
  attestation in the approvals file under `.emberdoor/`: the hook receives no user identity, so it cannot
  prove who wrote it.
- The other six dimensions are resolved from the key and shown by `emberdoor doctor`. The verticals
  named in the last column read them once they ship.
- **An unset scale** resolves to `solo`, which is what Emberdoor did before scales existed, and
  `doctor` says so in a `note`. **An unknown scale** (a typo) is treated as `enterprise`, the
  strictest, and `doctor` fails until it is fixed.
- `scales.json` may carry a per-scale `models` block that overrides a work class's model and effort.
  None ships. No entry may touch the adversarial-verification class: `emberdoor models audit` exits `1`
  and `doctor` fails if one does. See [Models and routing](/en/reference/models/).

## What applying a profile actually changes

`emberdoor profile <id>` touches exactly two files.

**`.claude/settings.json`** — merged, never replaced:

- `extraKnownMarketplaces.emberdoor` is set to the GitHub source `fedcal/emberdoor`, unless the project
  has an entry of that name.
- `enabledPlugins` gains `<plugin>@emberdoor` for each plugin in the profile, as a set union. A plugin
  that the project switched off stays off and is named. One that you switched off in
  `.claude/settings.local.json` is still written for the others, and the output says so. One that is off in
  your user settings is on in this project, because the project file wins: the output names it, with the
  lines to add to `.claude/settings.local.json` if you want it off here. On a
  computer that has the marketplace under the former marketplace name, both the ids and the marketplace are
  written under both names, so the project works on other computers too. From
  Claude Code 2.1.349 this enables a plugin but does not install it: see
  [Installation](/en/start/installation/).
- `permissions.ask` and `.deny` gain the profile's entries, as set unions.
- `permissions.allow` is never changed, and `permissions.defaultMode` is set only when the profile's
  is strictly stricter than the one already there; the rest is printed for you to add yourself.

**`.emberdoor/config.json`** — rewritten as the current effective configuration merged with the parts
of the profile's `emberdoorConfig` that tighten or are neutral, plus `scale` when `--scale` is given
and it is not lower. A lower `enforcement` (the `warn` of `startup-mvp`, say) is printed, never
written: a fresh project starts at `gate`. Keys the profile does not mention keep their current
values, including an existing `scale`. See
[the CLI reference](/en/reference/cli/#emberdoor-profile-name) for the full rule.

Then it prints the plugin list and reminds you to restart or run `/reload-plugins`.

### What a profile never does to a stricter project

`emberdoor profile` never lowers a gate or widens permissions, in any project. Applying `startup-mvp`
(`enforcement: "warn"`) to a fresh project printed this, captured from a real run:

```text
Applied profile "startup-mvp".
  plugins:  emberdoor-core, emberdoor-dev, emberdoor-economics, emberdoor-research
  settings: .claude/settings.json
  + ask: Bash(git push:*)
  + deny: Read(./.env)
  + deny: Read(./.env.*)
  config:   .emberdoor/config.json (enforcement: gate)
  Not applied: `emberdoor profile` never lowers a gate or widens permissions, in any project,
  whoever runs it:
    - enforcement "gate" kept (the profile asks for "warn")
    - protectedPaths kept ... (the profile's list leaves them out)
    - allow rules not added: Bash(npm:*), Bash(npx:*), Bash(git:*), Read(**), Glob(**), Grep(**), Write(**), Edit(**)
    - defaultMode not set (the profile suggests "acceptEdits")
```

(The `protectedPaths kept` line lists about 40 globs in the real output; it is shortened here.) The
command then prints the exact JSON to paste into `.emberdoor/config.json` and `.claude/settings.json`
yourself. So the `enforcement` and `defaultMode` columns in the
[Profiles reference](/en/reference/profiles/) are what a profile asks for, not always what
it writes. `protectedPaths` in a profile cannot remove a built-in default.

### What it does not do

- It does not install or download plugins. It records which plugins should be enabled; the
  marketplace still has to be reachable.
- It never removes anything. Permissions and enabled plugins are merged in, so switching from
  `full` to `startup-mvp` leaves the other nine plugins enabled. To narrow, edit <!-- count-exempt -->
  `.claude/settings.json` by hand.
- `emberdoor profile <id>` applies `plugins`, `permissions` and `emberdoorConfig`, then prints
  `notes`, `recommendedMcpServers` and `jurisdictionPacks` for you to act on. Those three are
  advice, not automation: no MCP server is installed and no jurisdiction pack is enabled for you.

## Write your own

Profiles are JSON files in a `profiles/` directory. `emberdoor profile` uses the first of these that
exists (`profilesDir()` in `bin/emberdoor.mjs`):

1. `$EMBERDOOR_PROFILES_DIR`, when set. It pins the directory outright.
2. `profiles/` inside the plugin.
3. `profiles/` at the root of an Emberdoor checkout.
4. `./profiles` in the current project.

In a project that already has a `.emberdoor/` directory, options 1 and 4 are ignored and the command
prints `EMBERDOOR_PROFILES_DIR is ignored in an initialised project; using the profiles shipped with
Emberdoor.` Inside an initialised project no caller chooses what a profile is. Apply a custom profile
before `emberdoor init`, or add it to the plugin's or a checkout's `profiles/`. If no directory exists
the command prints `No profiles directory found next to this installation.`, exits `1`, and the fix
is to set `EMBERDOOR_PROFILES_DIR` or create `./profiles/` in a project that has not run `emberdoor init`.

Create `profiles/data-platform.json`:

```json
{
  "id": "data-platform",
  "name": "Data platform",
  "description": "Batch and streaming pipelines: schema changes are the risk, not the UI.",
  "plugins": ["emberdoor-core", "emberdoor-dev", "emberdoor-quality", "emberdoor-ops"],
  "emberdoorConfig": {
    "enforcement": "gate",
    "indexTokenBudget": 3500,
    "protectedPaths": [
      ".github/workflows/**",
      "**/*.lock",
      "dbt/models/**/schema.yml",
      "airflow/dags/**"
    ]
  },
  "permissions": {
    "allow": ["Bash(dbt:*)", "Bash(python -m pytest:*)", "Read(**)", "Glob(**)", "Grep(**)"],
    "ask": ["Bash(dbt run:*)", "Bash(airflow dags trigger:*)", "Bash(git push:*)"],
    "deny": ["Read(./.env)", "Read(./.env.*)"],
    "defaultMode": "default"
  }
}
```

`id`, `description` and `plugins` are the three fields the CLI requires: `id` and `description` are
printed by `emberdoor profile` with no argument, and `plugins` is mapped over unconditionally, so a
profile without it throws rather than failing cleanly. `emberdoorConfig` and `permissions` are
optional.

Apply and verify:

```bash
emberdoor profile data-platform
emberdoor doctor
```

Two rules worth holding to when you design one. Put a path in `protectedPaths` when a wrong change
is expensive but sometimes correct — the gate asks, it does not refuse. Put a command in
`permissions.ask` when the action is irreversible outside the repository: publishing, tagging,
deploying, applying infrastructure.
