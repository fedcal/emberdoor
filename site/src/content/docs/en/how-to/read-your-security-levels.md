---
title: Read your security levels
description: See on one screen what Foundry denies, asks about and misses in a project, category by category, and which setting decided it.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page to answer "what does Foundry stop here, and what does it not?" without reading the
configuration.

Run `foundry security` in the project. It changes nothing.

```text
category    level    origin  what Foundry does                            label    does NOT catch
shell       standard team    destructive commands: denies                 partial  child processes
git         standard team    commands that lose history: denies           partial  run-time text
network     standard team    a download piped to a shell: denies          partial  sockets, DNS
fileWrites  standard team    protected paths: asks; unread files: asks    enforced child processes
```

The first four of six rows are shown; `secrets` and `connectors` follow.

## Read the screen

- **level**: `relaxed`, `standard`, `strict` or `locked`, from the least to the most restrictive.
- **what Foundry does**: `denies` stops the call, `asks` waits for a person, `records` only writes it down.
- **label**: `enforced` means a hook decides every call it is given. `partial` means the same, for a
  pattern that can be written another way. `advisory` means nothing stops the call.
- **does NOT catch**: the shortest honest answer. `foundry security --explain git` gives the full one.

Below the table are the protections no level can lower, the overrides in force, your own rules and how
often gates fired. A line that starts with `FLOOR OFF` names a setting that removed one of those
protections.

The network category reads command text only, not an egress firewall: it stops a download piped to a
shell, and a program that opens its own connection is not seen.

## Where the level comes from

Today the levels follow `enforcement`: `gate` is `standard` everywhere, `warn` makes `shell`, `git` and
`network` `relaxed`. The gates read that setting, not the level, and no setting changes one category
alone. A `securityLevels` key in the configuration is shown as read by no gate, and the command exits `1`,
so that nobody relies on it. The reasons are in the [decision record](https://github.com/fedcal/foundry/blob/main/docs/adr/0005-security-levels-as-category-decisions.md).

`foundry security --table` prints every category at every level. Where two levels decide the same, it says so.

## Verify

The command exits `0` when it printed the state, `1` when a key nobody reads is set and `2` when it could
not measure. A test in the repository sends several hundred calls through the real hooks and compares each
answer with this table, so the screen and the gates cannot drift apart unseen. How often a level stops
harmless work has not been measured, and the command says so.
