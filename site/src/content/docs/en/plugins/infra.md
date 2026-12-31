---
title: emberdoor-infra
description: "Backups that count only after a tried restore, and what is missing on a Linux host, read from output a person saved."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`emberdoor-infra` is `incubating` and off by default. It never connects to a host. A person runs the commands on their own
servers and brings back the output.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-infra@emberdoor
/plugin enable emberdoor-infra@emberdoor
```
<!-- gen:enable:end -->

## Prove your backups

Run `/emberdoor-infra:prove-backups`. It keeps one row for each backup in `.emberdoor/registers/backups.json`. First choose
how old a restore and the newest copy may be: `maxRestoreAgeDays` and `maxCopyAgeDays` under `infra.backups` in your project
configuration. There is no default. Then:

```bash
emberdoor.mjs register check backups
```

| Finding | Meaning |
|---|---|
| `never-restored` | nobody ever tried to restore it. A job that says it succeeded does not change this |
| `restore-too-old` | the last restore is older than your limit |
| `restore-failed`, `restore-not-looked-at` | the restore failed, or it started and nobody compared the data |
| `restore-without-record` | a date with nobody's name, place, duration or file behind it |
| `job-log-is-not-a-restore`, `job-log-is-not-an-alert` | the log named in `jobRecord`, or a copy of it, was given as proof. A log the row does not name cannot be recognised |
| `copy-too-old` | the newest copy is older than your limit |
| `no-protected-copy`, `protection-not-explained` | whoever controls the live system can delete the copy, or nobody says why not |
| `alert-never-proven` | nobody has shown that the message about a failure reaches a person |
| `directory-without-a-plan` | Active Directory or a similar service, with no plan for losing every replica at once |

The check exits 0 when clean, 1 with findings and 2 when it cannot measure: no register, no limit chosen, or no row and no
reason why. A register with no row and a written `emptyBecause` is 0: it records that there is nothing to back up, and
nothing checks that. A backup nobody tried to restore is never 0.

When a run has both findings and something it could not measure, it exits 2 and the findings are still printed.

## See what is missing on a Linux host

Run `/emberdoor-infra:audit-linux-host`. It shows you `collect-host.sh`, a short script to read and then run on an Ubuntu or
Debian server. The script changes no setting and writes one folder:

```bash
sudo sh collect-host.sh host-export
```

Bring the folder back, add your compose files to `host-export/compose/` with every password and token taken out, and the
skill checks it. Keep the folder out of git: add `host-export/` to your ignore file.

| Rule | It asks |
|---|---|
| `ssh-password-login` | is a password refused, in the settings SSH really uses? A `50-cloud-init.conf` file can undo the main one |
| `ssh-root-login`, `ssh-empty-passwords` | is root limited to a key, and are empty passwords refused? |
| `firewall-on`, `firewall-closed-by-default` | does ufw run, and does it close what no rule names? |
| `firewall-lets-ssh-in` | does ufw let in the port SSH uses? If ufw is off: would turning it on lock you out? |
| `docker-behind-the-firewall` | does Docker publish a port that ufw cannot close? |
| `security-updates-automatic` | are security updates installed, on, and read from the right archive? |
| `reboot-pending` | is an update waiting for a restart? |

Each finding gives its reason, the page it rests on and the day that page was read. The check exits 0, 1 or 2 like the other
one. A rule is `kept` only when what it rests on was read whole. An output that is missing, failed, was cut or is of another
kind is 2, and so is anything in the export that `collect-host.sh` does not make, a compose folder that holds anything but
`.yml` and `.yaml` files, a ufw rule nobody can read, or an export past the size limits
(2,000 bytes a line, 256 KiB a file, 1 MiB in all). Without a whole `sshd -T` the SSH files still give findings, and the
answer is 2. A ufw rule that lets SSH in only from some address or on some interface is shown, and is 2: the check does not
know where you connect from.

### Accept a port that is meant to be public

Port 443 of a web shop is open on purpose. Record that decision in `.emberdoor/registers/public-ports.json` and run the check in
the same project:

```json
{
  "register": "public-ports",
  "rows": [
    {
      "id": "shop-https",
      "host": "shop-1",
      "containers": ["shop-web-1", "web"],
      "port": "443",
      "decidedBy": "Ada Example",
      "reason": "The shop is a public web site",
      "expiresOn": "2027-06-30"
    }
  ]
}
```

`host` is the name the check prints. `containers` holds the container and its compose service. The port is then listed as
accepted, with the person, the reason and the day. When the day has passed, or the person, the reason or the day is missing, the
port is a finding again. `emberdoor.mjs register check public-ports` says which rows no longer count.

## Fix it without losing access

The fixes are commands for you to run. Each has a **way back**. The ones that change SSH logins, the default of the
firewall or turn it on use a timed undo: after ten minutes it removes the file the change added, or turns ufw off, even if
ufw was on before. Allowing the SSH port and refusing empty passwords have none. Open the console of your provider before
you begin. If you have none, do not change SSH or the firewall from far away.

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `audit-linux-host` | `/emberdoor-infra:audit-linux-host [export folder]` | `/emberdoor-infra:audit-linux-host host-export` |
| `audit-windows-policy` | `/emberdoor-infra:audit-windows-policy [export folder]` | `/emberdoor-infra:audit-windows-policy exports/srv-files-01` |
| `prepare-first-boot` | `/emberdoor-infra:prepare-first-boot` (no arguments) | `/emberdoor-infra:prepare-first-boot` |
| `prove-backups` | `/emberdoor-infra:prove-backups [system]` | `/emberdoor-infra:prove-backups "orders database"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `audit-linux-host` | Use before a server goes live, after changing SSH or the firewall, or when nobody knows how a server was set up. It never connects to a host. Not for Windows Server, Kubernetes or Terraform environments. | output saved on the host -> missing rules with source, date and fix |
| `audit-windows-policy` | Use before a Windows server goes live, after a change of Group Policy, or when nobody knows how a server was set up. It reads four saved files and never connects to a server. Not for Linux hosts, which audit-linux-host reads, and not for Entra ID or cloud settings. | four files saved on the server, the project's own policy -> settings that differ, legacy LAPS |
| `prepare-first-boot` | Use when renting a single VPS or writing its user data. It reads a file, creates no server and connects to nothing. Not for a server that already runs, which audit-linux-host reads, and not for environments of several machines, which emberdoor-ops provisions with Terraform or OpenTofu. | questions about one new server -> cloud-init user data, checked before use |
| `prove-backups` | Use when someone says "we have backups", before a risky migration or upgrade, when a customer or an auditor asks for restore evidence, or when the last restore is old. The log of the backup job, named in jobRecord of the same row, is never accepted as proof. It runs no backup and no restore. Not for recovery objectives of a whole business (emberdoor-risk plan-continuity). | restore records + the owner's answers -> .emberdoor/registers/backups.json, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `audit-linux-host` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`; Disallowed tools: `mcp__*` |  | no |
| `audit-windows-policy` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |
| `prepare-first-boot` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob` |  | no |
| `prove-backups` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- The host check and the fixes were tried on invented output only, never on a real host. Try the fixes on a
  machine you can lose.
- A Swarm service may show no published port in `docker ps`: its compose file is what tells.
- It reads ufw. It does not read nftables rules, a provider's firewall, rules in Docker's own chains, or an SSH port set in a
  systemd socket.
- No write gate covers `public-ports.json`: an agent that may edit files can write a row in it, so read the rows before you trust an accepted port.
- A container with `network_mode: host` publishes no port in Docker's sense: ufw does apply to it, and this check does not list it.
- `job-log` rules compare a record with the `jobRecord` of the same row only. One file given as both restore and alert record, or a record that is one blank line, is not recognised.
- `firewall-lets-ssh-in` answers for IPv4 and says what it saw for IPv6. A ufw row whose form the check does not know leaves both firewall questions unmeasured.
- `firewall-closed-by-default` means no rule opens every port to everybody. Rules that open every port but one still pass it.
- An agent in a subfolder of `.claude/agents`, or whose `name:` differs from its file name, is not recognised as an agent, so its name can accept a port.
- With ufw off, `ufw show added` does not say when a rule is for one address family only, so the answer for IPv4 or IPv6 can be wrong.
- An accepted port is a decision somebody wrote down. It does not say that the port is safe. Two hosts with the same name
  share their accepted ports.
- A clean answer is about these nine rules on the day of the export. It does not say that the host is secure.
- A clean backup check says the records are there, not that they are true.

Two more checks read files only. `/emberdoor-infra:prepare-first-boot` starts from a first-boot file for a rented server and checks the
order of its steps. `/emberdoor-infra:audit-windows-policy` compares the saved policy of a Windows server with your own list, and finds
the old LAPS. No server was started with that file and no real Windows export has been read yet. A first-boot step that starts a service with
`systemctl` passes also when no file defines that service: it can only come from a package, and what it does is not checked.

Not there yet: the rest of Active Directory, and a role agent.
