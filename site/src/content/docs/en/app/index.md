---
title: "Emberdoor, the desktop app"
description: "What Emberdoor does in its first preview, what it does not do yet, and where to start."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

Emberdoor is a desktop window on a project that uses Foundry. It runs on your computer, on your project folder, with your own accounts. It is free, open source under the Apache License 2.0, and made by a private person.

The first preview is for **Linux only**, as a `.deb` package for Debian and Ubuntu, 64-bit. A macOS version comes later. There is no Windows download.

## What it does

- Opens a project folder and shows whether Claude Code, the Foundry plugin and Node.js are on your computer.
- Runs `foundry doctor` and shows each line of the result.
- Keeps a configuration of the project: tenant, environments, approvers, tools.
- Shows guides for connecting your own platforms.
- Opens your own Claude Code in the project folder.
- Speaks English and Italian, in a light or dark window.

## What it does not do yet

- **The Approvals page is a demo.** Its versions, tasks and people are invented. A decision there deploys nothing and stops nothing.
- It does not move a task through a delivery cycle. That cycle is not connected.
- It does not read the state of GitHub, Jira, Slack, GitLab or Linear. It can check only Foundry itself.
- It has no chat with agents and no terminal.
- It does not install updates by itself.
- It does not remember which project was open. You choose the folder again at each start.

You do not need Emberdoor to use Foundry. The plugins work in Claude Code without it.

## Where to go next

- [Install, check and remove it](/foundry/en/app/install/)
- [Start it for the first time](/foundry/en/app/first-start/)
- [Privacy: what stays and what leaves](/foundry/en/app/privacy/)
- [Problems and answers](/foundry/en/app/problems/)
