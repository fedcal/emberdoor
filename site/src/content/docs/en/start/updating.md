---
title: Update Emberdoor
description: How to receive a new Emberdoor release, turn on auto-update, pin the marketplace to a tag, and what the per-plugin tags mean for dependency ranges.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Emberdoor is a git-hosted Claude Code marketplace. Publishing a release means pushing it to
`fedcal/emberdoor`; there is no separate upload. What reaches you, and when, is decided on your side.
Every command below is from the official Claude Code documentation
([publish](https://code.claude.com/docs/en/plugins/publish),
[host a marketplace](https://code.claude.com/docs/en/plugins/host-marketplace),
[plugin dependencies](https://code.claude.com/docs/en/plugins/dependencies); retrieved 2026-12-07),
and the add, install and list commands were also run against the 0.2.9 tag with Claude Code 2.1.332
in an empty configuration directory.

## Add and install

```bash
claude plugin marketplace add fedcal/emberdoor
claude plugin install emberdoor-core@emberdoor
claude plugin install emberdoor-dev@emberdoor     # optional; every vertical needs enabling, see Install Emberdoor
```

The same can be typed inside a session as `/plugin marketplace add fedcal/emberdoor` and
`/plugin install emberdoor-core@emberdoor`. See [Install Emberdoor](/en/start/installation/) for
what to install and enable.

## Update

If you added the marketplace when the project was called Foundry, type `foundry` wherever these commands say `emberdoor` after `@` or after `marketplace update` ([why](/en/start/upgrade/)).

An update is not automatic. Run, in your shell:

```bash
claude plugin update emberdoor-core@emberdoor
claude plugin update emberdoor-dev@emberdoor     # one command per installed plugin
```

Claude Code installs a new copy **only when the `version` in that plugin's `plugin.json` changed**.
Emberdoor bumps every plugin to the release number on every release, so every installed
plugin has a new version after each release. If you run the command and get
`... is already at the latest version`, you already have it.

There is no command that updates every plugin at once. To update everything you installed from the
marketplace in one go, open `/plugin`, go to the **Marketplaces** tab, select `emberdoor` and choose
**Update marketplace**. Without that, `/plugin marketplace update emberdoor` refreshes the listing in
a session. Restart Claude Code or run `/reload-plugins` to load the new version.

## Turn on auto-update

Auto-update is **off by default for third-party marketplaces**, and Emberdoor is one. The marketplace
file has no field that turns it on; you do it:

1. In a session, run `/plugin` and open the **Marketplaces** tab.
2. Select `emberdoor`.
3. Turn on auto-update.

From then on, after a session starts, Claude Code refreshes the marketplace and updates the plugins
you installed from it, and tells you with `Plugin updated: <name> · Run /reload-plugins to apply`.
An administrator can set `"autoUpdate": true` on the marketplace's `extraKnownMarketplaces` entry
in managed settings instead. See
[Keep plugins updated](https://code.claude.com/docs/en/plugins/discover-plugins#keep-plugins-updated)
and [Turn on auto-update](https://code.claude.com/docs/en/plugins/host-marketplace#turn-on-auto-update).

Think before turning it on for a tool whose hooks block tool calls: a release can change what is
blocked. The [changelog](/en/project/changelog/) says what each release changed.

## Pin the marketplace to a release

Append `#<ref>` to the marketplace source to pin it to a branch or tag:

```bash
claude plugin marketplace add fedcal/emberdoor#v0.4.1
```

You then read the catalog as it stood at that tag, and install the versions it lists. Emberdoor's own
release workflow does exactly this after each release, in an empty configuration directory, to prove
that the tag installs. To change the pin, remove the marketplace with
`claude plugin marketplace remove emberdoor` and add it again with the new ref.

## What the per-plugin tags are for

Every plugin but the kernel declares a dependency on the kernel with a version range:
`emberdoor-core` `^0.4.0`. Claude Code resolves a range against git tags named
`<plugin-name>--v<version>` on the repository that hosts the plugin. Emberdoor's plugins use
relative-path sources, so those tags live in `fedcal/emberdoor`, beside the release tag `vX.Y.Z`:

| Tag | Meaning |
|---|---|
| `vX.Y.Z` | The release of the whole repository. The identity of a release; never moved. |
| `emberdoor-core--vX.Y.Z` (and one for each of the 35 plugins) | The same commit, named so a dependency range can find it. |

What the documentation says happens, and why the tags matter:

- With a matching tag, the install resolves the range to the **highest matching tag**, for example
  the newest `emberdoor-core--v0.3.*`.
- With no matching tag and a relative-path source, the install falls back to the marketplace's
  current copy and checks the range when the plugin loads. If that copy is outside the range, the
  dependent plugin stays disabled and `claude plugin list` shows `Requires "emberdoor-core@emberdoor" ...`.
- `claude plugin list` shows a tag-resolved dependency with a 12-character commit suffix on its
  version, such as `2.1.0-8713c5b11005`.

The tags exist from release 0.2.9 onward (with the present names from 0.3.5), created by the release workflow (see
[Release process](/en/project/releasing/)); the 0.2.9 tags were created by hand after the
release. Releases before 0.2.9 have no per-plugin tags, and so fall under the second case.

**Across a minor, update the kernel and the verticals together.** Numbering rolls over after patch
10 (`0.2.10`, then `0.3.0`), and every range is rewritten at each minor: a vertical that still
declares `^0.2.0` does not accept kernel `0.3.0`, and the other way round. Update every Emberdoor
plugin you have installed in one go (`claude plugin marketplace update emberdoor`, then
`claude plugin update` for each plugin); updating only the kernel leaves the verticals disabled with
`Requires "emberdoor-core@emberdoor"`, and the fix is to update them.

To check what you have:

```bash
claude plugin list
git ls-remote --tags https://github.com/fedcal/emberdoor.git 'emberdoor-core--v*'
```

## Repair or remove a local install

This applies only to installs made with `node scripts/install.mjs --mode local`, which copy files into `.claude/` and record them, with their sha256, in `.emberdoor/install-state.json`. A marketplace install copies no files. `emberdoor repair` and `emberdoor uninstall` act on that record and on nothing else. Both are a dry run unless you pass `--apply`. See [`emberdoor uninstall` and `emberdoor repair`](/en/reference/cli/#emberdoor-uninstall-and-emberdoor-repair) for the verbs and exit codes.

Precondition for `emberdoor uninstall --apply`: set `"enforcement": "off"` and `"lateralStrike": "off"` in every `.emberdoor/config.json` that governs the project, in your editor. The command refuses while any gate is still on, and no flag bypasses that. `repair --apply` has no such precondition: it restores deleted files and never overwrites a modified one (`drift`).

The capture below runs against a throwaway project installed with `--mode local --plugins emberdoor-core`. One skill file is deleted and another is edited between the first and second `repair`. `emberdoor` stands for `node /path/to/plugins/emberdoor-core/bin/emberdoor.mjs`.

<!-- gen:repair -->
```text
$ emberdoor repair
Emberdoor repair (dry run: nothing is changed; pass --apply to act), 28 recorded file(s), mode local
  Install matches its record.
$ echo $?
0

$ emberdoor repair
Emberdoor repair (dry run: nothing is changed; pass --apply to act), 28 recorded file(s), mode local
  restore .claude/skills/emberdoor-init/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.
$ echo $?
1

$ emberdoor repair --apply
Emberdoor repair (apply), 28 recorded file(s), mode local
  restore .claude/skills/emberdoor-init/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  note: drift means modified since install; repair never overwrites it. Delete it and repair again to reset it.
Restored 1 file(s).
$ echo $?
1

$ emberdoor uninstall
Emberdoor uninstall (dry run: nothing is changed; pass --apply to act), 28 recorded file(s), mode local
  remove .claude/agents/context-broker.md
  remove .claude/agents/emberdoor-orchestrator.md
  remove .claude/agents/memory-curator.md
  remove .claude/agents/runbook-author.md
  remove .claude/skills/analyse-task/references/cases.json
  remove .claude/skills/analyse-task/references/the-document.md
  remove .claude/skills/analyse-task/scripts/begin.mjs
  remove .claude/skills/analyse-task/scripts/check.mjs
  remove .claude/skills/analyse-task/scripts/measure.mjs
  remove .claude/skills/analyse-task/SKILL.md
  remove .claude/skills/audit-agent-surface/references/hardening.md
  remove .claude/skills/audit-agent-surface/references/threat-model.md
  remove .claude/skills/audit-agent-surface/SKILL.md
  remove .claude/skills/contracts/SKILL.md
  remove .claude/skills/develop-task/scripts/approved.mjs
  remove .claude/skills/develop-task/scripts/proofs.mjs
  remove .claude/skills/develop-task/scripts/start.mjs
  remove .claude/skills/develop-task/scripts/stored.mjs
  remove .claude/skills/develop-task/SKILL.md
  remove .claude/skills/diagnose-session/SKILL.md
  remove .claude/skills/emberdoor-init/SKILL.md
  remove .claude/skills/handoff/SKILL.md
  remove .claude/skills/memory/SKILL.md
  remove .claude/skills/orchestrate/references/playbook-format.md
  remove .claude/skills/orchestrate/SKILL.md
  remove .claude/skills/request-sign-off/SKILL.md
  remove .claude/skills/token-budget/SKILL.md
  drift .claude/skills/runbook/SKILL.md
  edit settings.json: remove SessionStart hook
  edit settings.json: remove SessionStart hook
  edit settings.json: remove UserPromptSubmit hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreToolUse hook
  edit settings.json: remove PreSkillShellCommand hook
  edit settings.json: remove PreSkillShellCommand hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUse hook
  edit settings.json: remove PostToolUseFailure hook
  edit settings.json: remove SubagentStart hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove SubagentStop hook
  edit settings.json: remove Stop hook
  edit settings.json: remove PreCompact hook
  edit settings.json: remove SessionEnd hook
  edit settings.json: remove PostModelSwitch hook
  edit settings.json: remove PermissionDenied hook
  edit .mcp.json: remove server "emberdoor"
  note: drift means modified since install, so kept; review it and delete it yourself.
Left in place:
  - CLAUDE.md: the "## Emberdoor" section (yours to edit)
  - .emberdoor/ project state (memory, runbooks, config): your data, never removed
$ echo $?
1

$ emberdoor uninstall --apply
Refusing `emberdoor uninstall --apply`: it would switch off Emberdoor gates that are still on:
  - .emberdoor/config.json: enforcement is "gate"
Set "enforcement": "off" (and "lateralStrike": "off") in each of those config.json files yourself,
in your editor, then run `emberdoor uninstall --apply` again. `emberdoor uninstall` alone shows what it would remove.
$ echo $?
1
```
<!-- /gen:repair -->

Note that `repair --apply` exits `1` after restoring the deleted file, because the edited file is still `drift`. Exit `0` means the install matches its record.

## When an update does not arrive

| Symptom | Cause | Action |
|---|---|---|
| `already at the latest version` but the repository has a newer release | The marketplace is pinned to a tag with `#ref` | Re-add it with the newer ref, or without a ref to follow the default branch |
| The version did not change after an update | The plugin loads in place from a local-path marketplace; `version` does not control that | Use the git source `fedcal/emberdoor` |
| Installing a vertical fails or is disabled with `Requires "emberdoor-core@emberdoor"` | The kernel version is outside the `^0.4.0` range | Update `emberdoor-core` to the same release |
| Clone fails over SSH | No GitHub SSH key | Set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` |
