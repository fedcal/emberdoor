---
title: "Install, check, update and remove Emberdoor on Linux"
description: "Download the .deb package, verify it, install it, keep it up to date and remove it."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Use this page on Debian or Ubuntu, 64-bit (amd64). There is no package for other systems.

## Before you start

- An account that can use `sudo`.
- To check where the file was built: the [GitHub CLI](https://cli.github.com/), `gh`.

The app itself needs no other program to open. Its checks need [Claude Code, the Foundry plugin and Node.js 22 or later](/foundry/en/app/first-start/#before-you-run-the-checks).

## Download

1. Open the [releases of the app](https://github.com/fedcal/foundry/releases?q=desktop-v). Their tags start with `desktop-v`. The other releases are Foundry's plugins.
2. From one release, download `emberdoor_<version>_amd64.deb` and `SHA256SUMS` into the same folder.

A beta version has `-beta.` in its number.

## Check what you downloaded

In the folder that holds both files, run:

```bash
sha256sum -c SHA256SUMS --ignore-missing
```

Each file you downloaded must show `OK`. This says that the file is the one in the release.

Then ask GitHub which workflow built it:

```bash
gh attestation verify emberdoor_<version>_amd64.deb --repo fedcal/foundry \
  --signer-workflow fedcal/foundry/.github/workflows/desktop-release.yml
```

The command must report that the verification succeeded. The package carries no signature of its own, so do both checks.

If either check fails, delete the file and [report it](https://github.com/fedcal/foundry/issues). Do not switch off a protection of your system to install it.

## Install

```bash
sudo apt install ./emberdoor_<version>_amd64.deb
```

The package puts the app in `/opt/emberdoor`, adds the command `emberdoor` and adds an entry to the applications menu, under development tools. `apt` installs the system libraries it depends on.

Check it: open **Emberdoor** from the applications menu. A window opens on the Project page.

The installation sets one file, `/opt/emberdoor/chrome-sandbox`, to run with administrator rights. Chromium uses it to keep the window of the app isolated from your system. Do not start the app with `--no-sandbox`.

## Update

The preview never downloads or installs an update. What it can do depends on how its release was made.

| The release | What the app does |
|---|---|
| has update keys | Looks for a newer version after the start and every four hours. The About page shows its number and notes. |
| has no update keys | Looks for nothing. The release notes say so, and you check the releases page. |

To update:

1. In **About**, press **Open the download page**, or open the releases yourself.
2. Download and [check](#check-what-you-downloaded) the new package.
3. Install it over the old one with the same `sudo apt install` command.

Your settings stay. They are not part of the package.

In a release with update keys, **About**, under **Updates**, also has **Check now**, the choice between **Stable** and **Beta**, and the choice to turn the automatic check off. A release without keys shows only the reason and **Open the download page**.

### Switch updates off for a whole computer

An administrator creates `/etc/emberdoor/policy.json` with this content:

```json
{"updates":"disabled"}
```

The file can only switch updates off. If it exists and cannot be read or understood, updates are off too.

## Remove

Remove the program:

```bash
sudo apt remove emberdoor
```

Your settings, project configurations and the list of what the app did stay in your home folder. To delete them too, delete this folder:

```bash
rm -r ~/.config/dev.federicocalo.foundry
```

If you set `XDG_CONFIG_HOME`, the folder is under it instead of `~/.config`. Removing the app changes nothing in your projects and nothing in Claude Code.
