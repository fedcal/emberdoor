---
title: Install, update and remove the desktop app
description: How to get Foundry Desktop on macOS, Windows and Linux, check what you downloaded, keep it up to date or stop it updating, and remove it. The app is not available yet.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

:::caution[Not available yet]
No version of Foundry Desktop has been released. There is nothing to download, the store pages do not
exist and the signatures described here have not been made. This page says how it is meant to work.
:::

Use this page to install the app, to check a download, and to decide how it updates. The app is free and
needs no account of its own. You do not need it to use Foundry's plugins.

## Get it

| System | Where | What you should see |
|---|---|---|
| macOS (Apple silicon) | later: it comes when the app is signed and notarised by Apple | nothing to download yet |
| Windows | the Microsoft Store | the Store installs it |
| Linux (Debian, Ubuntu, 64-bit) | `foundry-desktop_<version>_amd64.deb` from the release page | installed with your package manager |

When there is a macOS version: open the zip and move **Foundry Desktop** to the Applications folder. On Linux:

```bash
sudo apt install ./foundry-desktop_<version>_amd64.deb
```

The releases of the app are those whose tag starts with `desktop-v`. The others are Foundry's plugins.

**If your system refuses to open it, or calls it unsafe, do not switch the protection off.** Delete the
file, check where it came from, and [report it](https://github.com/fedcal/foundry/issues).

## Check what you downloaded

Each release has a `SHA256SUMS` file and a record, made by GitHub, of the workflow that built each file.
In the folder where you downloaded:

```bash
shasum -a 256 -c SHA256SUMS --ignore-missing     # Linux: sha256sum -c SHA256SUMS --ignore-missing
gh attestation verify <file> --repo fedcal/foundry \
  --signer-workflow fedcal/foundry/.github/workflows/desktop-release.yml
```

The first says that the file is the one in the release. The second says that it was built by this
repository's workflow; it needs the [GitHub CLI](https://cli.github.com/). On macOS you can also ask the
system, after installing:

```bash
spctl --assess --type execute -vv "/Applications/Foundry Desktop.app"
```

## Update it

The first preview versions only tell you that there is a newer one: **About** shows its number and notes,
and **Open the download page** takes you to it. Automatic download and installation, described below, come
when the releases are signed. A preview can be released without the update keys: it then says nothing about
newer versions, its notes say so, and you look at the release page.

On macOS and Linux the app looks for a new version when it starts and every four hours. It downloads it in
the background and checks it against a signature that is built into the app. **It never restarts on its
own**, and it never goes back to an earlier version.

- **macOS:** open **About** and press **Restart to update** when it suits you. The button does nothing
  while something is running or while you have unsaved changes. The app has to be in the Applications
  folder: from a disk image or a read-only place it cannot be replaced, and it says so.
- **Linux:** the app downloads the package and verifies it. Press **Show the downloaded file**, then
  install it with `sudo apt install ./<file>`.
- **Windows:** the Microsoft Store updates it. The app does not look for updates itself.

In **About** you can press **Check now**, choose the **Stable** or **Beta** versions, and turn the automatic
check off.

### On computers you manage

An administrator can switch the updates off for everyone with a file that holds `{"updates":"disabled"}`:

| System | File |
|---|---|
| macOS | `/Library/Application Support/Foundry Desktop/policy.json` |
| Windows | `%ProgramData%\Foundry Desktop\policy.json` |
| Linux | `/etc/foundry-desktop/policy.json` |

The file can only switch updates off. If it is there and cannot be read or understood, updates are off too.
Store updates on Windows are governed by your Store policy, not by this file.

### When an update fails

The installed version stays as it is. The message says why: no connection, not enough disk space, an
interrupted or damaged download (removed, tried again later), or update information without a valid
signature (ignored).

## What is sent

To look for a version the app asks `fedcal.github.io`; to download, `github.com`, which hands the download
to `release-assets.githubusercontent.com`. GitHub sees your internet address, the time, that the request
comes from Foundry Desktop, and which file is asked for.
[GitHub Pages logs the visitor's address](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).
The app sends no identifier, nothing about you or your projects, and no statistics.

## If it no longer starts

Quit it, download the latest version from the release page and install it over the old one. Your settings
are kept: they are not part of the app. Check the releases for a note saying that a version was withdrawn.

## Remove it

| System | The app | Its settings, its list of what it did, downloaded updates |
|---|---|---|
| macOS | move it from Applications to the Bin | `~/Library/Application Support/dev.federicocalo.foundry` |
| Windows | Settings, Apps, Installed apps, Uninstall | removed with the Store package |
| Linux | `sudo apt remove foundry-desktop` | `~/.config/dev.federicocalo.foundry` |

Removing the app changes nothing in your projects and nothing in Claude Code.
