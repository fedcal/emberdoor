# Privacy policy of Foundry Desktop

> **DRAFT, not published.** Written on 2026-12-24 from the code of branch `work/desktop-stores`.
> Not reviewed by a lawyer. Fill the bracketed fields. Before publishing: record the network traffic
> of the built app on the three systems, and check this text against the release that ships. An
> updater or an agent chat makes this text false.

**Who publishes the app:** Federico Calò, <https://federicocalo.dev>. Contact: [contact e-mail].

## In short

Foundry Desktop has no account, no advertising, no analytics and no crash reporting. The publisher
receives no data from the app.

## What the app keeps on your computer

| What | Where |
|---|---|
| Your language and theme | a settings file in the app's data folder |
| For each project you configure: the folder path, the tenant name and id, addresses of your tools and environments, channel names, the **names and contacts of approvers** you type, and the **names** under which credentials are kept | one file per project in the app's data folder |
| A copy of a configuration file the app could not read | beside that file |
| Files that the browser engine inside the app creates for itself | the app's data folder |

The app is built to refuse values that look like passwords or tokens; this is a help, not a guarantee.
The data folder is normally: macOS `~/Library/Application Support/Foundry Desktop`, Windows
`%APPDATA%\Foundry Desktop` (a Store installation may keep it elsewhere), Linux
`~/.config/Foundry Desktop`. The files stay until you delete them; removing the app may leave them.

The app reads the name of your computer account and shows it in the confirmation of a decision. In
this version decisions are invented demonstration data and are not saved.

## What the app does on your computer

To find your tools, on macOS and Linux it starts your login shell and reads two values, `PATH` and
`CLAUDE_CONFIG_DIR`. Your shell runs its own start-up files. The app starts Node.js and Claude Code to
ask their versions, asks Claude Code for its list of plugins, and runs `foundry doctor` in the folder
you chose. It passes them a fixed list of environment variables, not your keys or tokens.

## Network

The app's window cannot make network requests. When you press a link, your own browser opens it. When
you ask to open Claude Code, your system opens it in your terminal. The programs named above follow
their own rules and their publishers' privacy policies, and may connect to the network; Claude Code is
made by Anthropic, which is not the publisher of this app.

## Your rights and choices

Your data is on your computer: you can read, change and delete it there. The publisher holds none of
it. If you write to the publisher or open an issue on GitHub, that message is processed to answer you;
GitHub has its own policy. For any question: [contact e-mail]. You may also complain to your data
protection authority.

## Changes

Changes are published here with their date. Date of this version: [date].
