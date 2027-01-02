---
title: Emberdoor app privacy
description: What the Emberdoor desktop app keeps on your computer, which programs it runs, and what reaches the network.
last_reviewed: "2027-01-02"
---

This page is about the first preview of the desktop app (version 0.1.0, preview 1), for Linux and Windows. It does not cover
this website, or the plugins when you use them in Claude Code.

## Who publishes it

Federico Calò, as a private person, is the controller of the data. Write to
[info@federicocalo.dev](mailto:info@federicocalo.dev).

Via Italia 292, 73010 Soleto (LE), Italy

## Usage data

The app collects and sends no usage data. It has no statistics and sends no crash reports. It does
not ask you for an account, a password or a token.

The app's window cannot reach the network. The app's own code makes one kind of request: it looks
for a newer version, as [Downloading and newer versions](#downloading-and-newer-versions) says.
Programs that the app starts are separate: see [Programs on your computer](#programs-on-your-computer).

## What stays on your computer

The app saves its data in one folder, `~/.config/dev.federicocalo.emberdoor`, or under
`$XDG_CONFIG_HOME` if you set it. On Windows the data folder is under AppData, not under `~/.config`.
The app saves there:

- your settings;
- the window's size, place and zoom, and whether it was maximised or full screen;
- the last operations, 200 at most: when, which operation, and how it ended;
- your two choices about updates, and the date of the newest list of versions it has seen;
- a random name made for updates. It decides when this copy is told about a version that goes to
  some copies first, and it is never sent;
- if you save one, the draft of a project: the idea, the names of its people as you wrote them, and
  the path of its folder. To remove it, empty both fields and save.
- while it runs, a small file named `running`, taken away when it closes in the usual way. One that
  is left behind holds at most why that run ended, as an error or an exit code, and its time.

Electron and Chromium, on which the app is built, keep files of their own in the same folder.

## How to erase it

To delete the list of operations, press **Delete this list** on the About page. To erase the rest,
close the app and delete the folder. If you remove the Linux package, the folder stays. On Windows we
have not measured what stays after you uninstall the app.

What you install or remove with the app’s plugin buttons stays that way in Claude Code even after you uninstall the app.

## In your projects

From the folder you open, the app reads the project's delivery file. It also looks at whether the
project has an `.emberdoor` folder, or a `.foundry` folder from before the change of name.

The app writes the delivery file only after you confirm, and creates its folder if it is not there.
Then it asks the installed plugin to check the file.

The checks run the installed plugin in the project. In our trials with the plugins 0.3.5 and 0.3.6,
they changed no file in the project.

The commands that you confirm for this project, on the Plugins page, are run by Claude Code, and can
make it change its settings in that project, in the `.claude` folder.

## Programs on your computer

When you open a folder, the app runs:

- your login shell, with your start-up files, to read `PATH` and where Claude Code keeps its files.
  It takes nothing else from the shell. On Windows the app does not run a login shell;
- `node --version` and `claude --version`, for the version number;
- `claude plugin list --json`, in the folder you opened, for the list of plugins: which are
  installed, their version, whether they are on, and where they are.

The Plugins page runs the shell, `claude --version` and the list of plugins too. Without a project,
it asks from your home folder. The app does not save the list.

When you press a button:

- **Run the checks**, and the check of the delivery file, ask for the versions and the list again,
  then run the plugin's program. That program can start `node`, `claude` and the plugin's own
  local server;
- **Read from GitHub** runs `gh`, with your sign-in;
- **Check now**, in Connections, runs `gh auth status` or `glab auth status`;
- **Install for this project**, **Turn on**, **Update**, **Update all**, **Remove** and **Look for newer
  versions**, on the Plugins page, run `claude plugin marketplace list --json`, then show you each
  command and ask for a yes. After a yes the app runs `claude plugin install`, `enable`, `update`,
  `uninstall` or `marketplace update`, and reads the list of plugins again. For this Claude Code can
  download files from where the marketplace is;
- **Open Claude Code in this folder** asks your system to open it. The app sends it no message.

The programs get a short list of environment variables. Keys and tokens in the app's own environment
are not passed on. The app asks `claude` to cut non-essential traffic, and `gh` to send no
telemetry. It sends no prompt to Claude.

What your shell, `gh`, `glab` and `claude` themselves write, send and keep is up to them, to your
settings and to your accounts. This page does not cover it.

## Links

The buttons that open a page open it in your browser. From there, that site's rules apply.

## Downloading and newer versions

If you download the app from GitHub, GitHub receives your browser's request. If you download the app
from the Microsoft Store, Microsoft receives the download request.

When it looks for a new version, this app asks `emberdoor.federicocalo.dev` for a signed list of
versions, and nothing else: it downloads no update. The site that answers sees your internet address,
the time, that this is Emberdoor, and which file is asked for. The app sends no identifier, no data
about you or your projects, and no statistics.

It is on when you install the app. A downloaded copy looks about half a minute after it opens, and
then every four hours while it is open. To stop this, open **About** and, at **Look for updates by
itself**, choose **No, only when I ask**. It then asks only when you press **Check now** in **About**. A copy that
comes from an app store does not ask: the store keeps it up to date.

## Reporting a problem

A report is made on GitHub, needs an account and is public. The app does not fill it in for you.
Before you send it, remove passwords, names and paths you do not want to show.

When the problem is solved, the report is closed and stays public. If it holds personal data, write
to [info@federicocalo.dev](mailto:info@federicocalo.dev) to have it removed.

## Writing an e-mail

Federico Calò receives your address and what you write. Nobody else reads it, and it is used to
answer you. The mailbox is on a server run by Federico Calò. Messages are deleted 12 months after
the last one, except those about a security problem still open.

## Why data is used

The data that the app saves on your computer stays there: Federico Calò does not receive it. What
follows is about the data that reaches Federico Calò, in an e-mail or in a report, and about the
request for a newer version.

- **E-mail messages.** The legal basis is the legitimate interest in answering who writes and in
  handling security reports, to protect the people who use the app (Article 6(1)(f) of the
  [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj)).
- **Reports on GitHub.** The legal basis is the legitimate interest in correcting problems of the app
  and in keeping their outcome public (same article, same point).
- **The request for a newer version.** The legal basis is the legitimate interest in telling the
  people who use the app that there is a newer version, with its corrections, security ones included
  (same article, same point). You can switch the request off, as above.

You are not obliged to write or to report. Without an address of yours, no answer can reach you by
e-mail.

## Who receives the data

For messages, the company that hosts the server. Reports on GitHub are public: anyone can read them,
and GitHub hosts them. The request for a newer version goes to the project's site, hosted on GitHub
Pages: GitHub [logs the visitor's IP address](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) and stores it for security purposes. Federico
Calò does not receive those logs.

GitHub, GitLab and Anthropic handle the data they receive under their own privacy statements:
[GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [GitLab](https://about.gitlab.com/privacy/), [Anthropic](https://www.anthropic.com/legal/privacy).

## Your rights

Write to [info@federicocalo.dev](mailto:info@federicocalo.dev) to:

- learn whether there is data about you, see it and get a copy (Article 15);
- correct it or complete it (Article 16);
- have it erased, where the law provides for it (Article 17);
- restrict its use, where the law provides for it (Article 18);
- object to its use, on grounds relating to your particular situation (Article 21). It is then no
  longer used, unless there are compelling legitimate grounds that override yours, or it is needed to
  establish, exercise or defend legal claims.

Data portability (Article 20) applies to data processed on the basis of consent or of a contract.
Neither basis is used here, so it does not apply.

You get an answer within one month of your request. If the request is complex or there are many, the
period can be extended by two more months: you are then told within the first month, with the reasons.

You can lodge a complaint with the Italian data protection authority, the Garante per la protezione
dei dati personali, or with the supervisory authority of the country where you habitually live, work,
or where you think the infringement happened (Article 77).
