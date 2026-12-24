---
title: "Privacy: what stays on your computer and what leaves it"
description: "What Emberdoor stores, which programs it starts, which requests can leave your computer, and what was not measured."
sidebar:
  order: 8
last_reviewed: "2026-12-24"
---

Emberdoor has no account, no statistics and no crash reporting of its own. This page describes what its code does. Its network traffic has not been recorded from the outside.

## What stays on your computer

The app stores its data in `~/.config/dev.federicocalo.foundry`, or under `XDG_CONFIG_HOME` if you set it. The files it writes there are readable only by your account.

| What | Content |
|---|---|
| Settings | language and theme |
| Project configurations | what you save on the Configuration page, and the path of the project folder |
| What the app did | time, operation and outcome of the last 200 entries |
| Update files | your two update choices, the date of the last update information seen, and a random name |

The random name decides which share of installations is offered a new version first. It is never sent.

The window of the app, built on Chromium, may keep its own files in the same folder.

The window itself cannot reach the network. It loads only the files inside the app, and it is refused every permission, such as camera or location. Spell checking is off, so no dictionary is downloaded.

## What the app reads and runs

The app looks at your computer when you open a project, press **Look again** or run the checks.

- It starts your login shell to learn your `PATH` and where Claude Code keeps its files. Your shell's start-up files run, as in a new terminal.
- It asks `node` and `claude` for their versions.
- It asks Claude Code for the list of installed plugins.
- It runs `foundry doctor` when you press **Run the checks**.
- It opens Claude Code when you press the button, with the folder and no prompt.

The checks start other programs in turn. `foundry doctor` asks `claude` for its version and starts the MCP server of the Foundry plugin. Whether `claude --version` and `claude plugin list` use the network was not measured.

The programs the app starts directly receive a short list of environment variables. Keys and tokens in the app's own environment are not passed on to them. Claude Code opened with the button is started by your system, from a link, so this list does not apply to it. The app opens no file that holds a credential.

## What leaves your computer

### The update check of the app

A release without update keys makes no update request.

A release with update keys asks `fedcal.github.io` for a signed list of versions. It asks shortly after the start, every four hours and when you press **Check now**. A beta version reads both the stable and the beta list. The preview downloads no package.

GitHub sees your internet address, the time, that the request comes from Emberdoor, and which file is asked for. [GitHub Pages logs the visitor's address](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). The app sends no identifier, no data about you or your projects, and removes the language header.

In a release with keys, to switch it off, choose **No, only when I ask** in About, or [switch it off for the whole computer](/foundry/en/app/install/#switch-updates-off-for-a-whole-computer). The first choice still checks when you press the button.

### Links you press

A link opens in your own browser. The site you open sees what any visit shows it.

### Claude Code and the other programs

The app starts Claude Code, which is Anthropic's program and has its own network use. Claude Code sends your prompts and the model's answers to the service that runs the model. It can also send usage metrics and error reports, and it has its own settings to turn them off. This app does not set or change them.

Read [Claude Code's data usage page](https://code.claude.com/docs/en/data-usage) (read on 2026-12-24). It says what is sent, how long it is kept and how to opt out.

The commands in the connection guides are run by you. Their requests go from your computer to the platform, under its rules. See [Integrations](/foundry/en/integrations/).

## Delete your data

Delete the list of operations on the [About page](/foundry/en/app/about/#see-and-delete-what-the-app-did). To delete everything, [remove the data folder](/foundry/en/app/install/#remove).
