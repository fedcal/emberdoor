---
title: "Add Emberdoor to an existing project"
description: "The steps to add Emberdoor to a project you already have, check that it works and remove it."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

You add the plugin to Claude Code, then create Emberdoor's state folder in your project. Your source code is not changed: a few lines are added to `.gitignore`, `CLAUDE.md` and the project's Claude Code settings, which you can review. Connecting a platform comes afterwards, one at a time.

## Before you start

- Claude Code, with your own access to Claude.
- Node.js 22 or newer: run `node --version`.
- A project folder, ideally under git with no uncommitted changes, so you can see what was added.

If you added the marketplace when the project was called Foundry, type `@foundry` where a command below says `@emberdoor`: [why](/en/start/upgrade/).

## Steps

1. Open a terminal in the project folder and start Claude Code.

   ```bash title="Terminal"
   claude
   ```

2. Add the Emberdoor marketplace. Source: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Claude Code prompt"
   /plugin marketplace add fedcal/emberdoor
   ```

3. Install the kernel. Typed this way it is installed for you, in all your projects (Claude Code 2.1.339 or later). To choose another scope, type `/plugin install emberdoor-core` and pick it in the panel. Source: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Claude Code prompt"
   /plugin install emberdoor-core@emberdoor
   ```

4. For the tracker and Slack instructions, install the PMO plugin and enable it. Source: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Claude Code prompt"
   /plugin install emberdoor-pmo@emberdoor
   /plugin enable emberdoor-pmo@emberdoor
   ```

5. Load the new plugins. If Claude Code warns and leaves them pending, run `/reload-plugins --force`, which costs one uncached request. Source: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Claude Code prompt"
   /reload-plugins
   ```

6. Create the project's state. The skill looks at your project, creates the `.emberdoor` folder and asks you how strict the gates must be. Read each change it proposes to `CLAUDE.md` and `.claude/settings.json` before accepting it. It writes Emberdoor into the shared `.claude/settings.json`: once you commit that file, the plugins are enabled for your colleagues too.

   ```text title="Claude Code prompt"
   /emberdoor-core:emberdoor-init
   ```

## Check that it works

In Claude Code, ask:

```text title="Claude Code prompt"
Run the Emberdoor doctor for this project and show me its output.
```

**Expected answer.** The output ends with "All checks passed." A line marked FAIL names what to fix.

## Remove it

1. Uninstall the plugins. If the shared `.claude/settings.json` turns one on, Claude Code asks: "Disable for me" switches it off only for you, "Uninstall for everyone" removes it from that file for the whole project. Source: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Claude Code prompt"
   /plugin uninstall emberdoor-pmo@emberdoor
   /plugin uninstall emberdoor-core@emberdoor
   ```

2. Delete the `.emberdoor` folder if you no longer want the project's memory, and remove what Emberdoor added to `CLAUDE.md`, `.gitignore` and `.claude/settings.json`.

3. If you no longer use any Emberdoor plugin, remove the marketplace. Source: [Claude Code: install and manage plugins](https://code.claude.com/docs/en/discover-plugins).

   ```text title="Claude Code prompt"
   /plugin marketplace remove emberdoor
   ```

## Not verified

- The install commands were read in Claude Code's documentation and not run for this guide. The state creation and the doctor check were run on an empty project.

## Next

Connect a platform from the [integrations overview](/en/integrations/).

This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.
