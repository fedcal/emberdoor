---
title: "Problems and answers"
description: "What to do when Emberdoor does not install, start, find a program or run the checks."
sidebar:
  order: 9
last_reviewed: "2026-12-24"
---

Find your problem below. If it is not here, [open an issue](https://github.com/fedcal/foundry/issues). You see the whole text before you send it, so remove what you do not want to share. Report a security problem as the [security page](/foundry/en/project/security/) says.

## The package does not install

Check that your computer is 64-bit x86: `dpkg --print-architecture` must print `amd64`. Install with `sudo apt install ./<file>`, with `./` in front, so that `apt` also installs the libraries.

## The app does not start

Run `emberdoor` in a terminal and read what it prints. A line such as `refused: --no-sandbox` means that you started it with an option. The installed app accepts none of them. Start it with no options.

## The app no longer starts after an update

Download the latest release, check it and install it over the old one. Your settings stay. Read the releases for a note about a withdrawn version.

## Claude Code, Node.js or the plugin is "Not found"

The app reads the `PATH` of your login shell. Open a new terminal and run `claude --version` and `node --version`. If both answer there, press **Look again**. If they do not, install the program first.

## The Foundry plugin is "Not known"

Claude Code is missing, stopped with an error or did not list its plugins. Run `claude plugin list` in the project folder and read what it says. Update Claude Code, then press **Look again**.

## The checks did not run

| The app says | What to do |
|---|---|
| the plugin was not found | [Install foundry-core](/foundry/en/start/installation/). |
| this version of the plugin is too old | Update the plugin in Claude Code, to a version newer than 0.3.4. |
| Node.js is too old, or was not found | Install Node.js 22 or later. |
| did not finish within a minute | Run `foundry doctor` from Claude Code to see where it stops. |
| printed too much | Run `foundry doctor` from Claude Code and read the whole output. |

## Claude Code does not open

If the app says that your system does not know how to open it, start Claude Code once in a terminal, send it a message and try again. If the folder cannot be opened from a link, run `claude` there from a terminal.

## The app cannot read my configuration

A damaged file is kept. Saving writes a new one beside it. A configuration saved by a newer version of the app is not read or changed: update the app.

## "There is no update information to read yet"

The app found no published list of versions. Check the [releases](https://github.com/fedcal/foundry/releases?q=desktop-v). Other update messages say that nothing was installed. The installed version stays as it is.
