---
title: "Open a project and run the Foundry checks"
description: "See what is installed, open Claude Code in the project folder and read the result of foundry doctor."
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Use the **Project** page to learn whether a project is ready. You need a project folder.

## Open or change the project

1. Press **Open a project folder**, or **Open another project folder**.
2. Choose the folder.

The app shows the folder's name and full path. If you have unsaved changes in Configuration, the app tells you first. Press the button again to leave without saving them.

## See what is on your computer

Under **On this computer**, one card each for Claude Code, the Foundry plugin and Node.js shows its state.

| State | Meaning |
|---|---|
| Found | The program answered. Its version is beside it. |
| Not found | The app did not find it. The card says what to do. |
| Too old | Node.js is older than version 22. |
| Not known | It is there or may be there, but the app could not ask it. |

Press **Look again** after you install something.

The card of the plugin names the marketplace it came from. A warning appears when that name is not `foundry`. Check that you trust where the plugin comes from. A matching name is a hint, not a proof.

## Open Claude Code in the project

1. In the card of Claude Code, press **Open Claude Code in this folder**.
2. Your system opens Claude Code in a terminal, in the project folder.

The app sends no prompt. If your system does not yet know how to open Claude Code, start Claude Code once in a terminal, send it any message and try again.

## Run the checks

1. Under **Foundry checks**, press **Run the checks**.
2. Wait. The app stops the checks after one minute.

The app runs `foundry doctor` from the installed plugin, not from a copy inside your project. It looks at your folder, or at the nearest folder above it that has Foundry or Git in it.

## Read the result

| The app says | Meaning |
|---|---|
| All checks passed | Every check ran and passed. |
| Some checks failed | At least one check failed. Failed lines are listed first. |
| Nothing failed, but some checks could not measure | This is not a pass. Read the lines marked **Not measured**. |
| The result could not be read | It does not count as passed. The installed Foundry may be newer than the app. |
| The checks did not run | The message says why. See [problems and answers](/foundry/en/app/problems/#the-checks-did-not-run). |

The lines of the checks are written by Foundry, in English.
