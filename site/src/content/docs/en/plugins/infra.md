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
how old a restore may be: `maxRestoreAgeDays` under `infra.backups` in your project configuration. There is no default.
Then:

```bash
emberdoor.mjs register check backups
```

| Finding | Meaning |
|---|---|
| `never-restored` | nobody ever tried to restore it. A job that says it succeeded does not change this |
| `restore-too-old` | the last restore is older than your limit |
| `restore-failed`, `restore-not-looked-at` | the restore failed, or it started and nobody compared the data |
| `restore-without-record` | a date with nobody's name, place, duration or file behind it |
| `job-log-is-not-a-restore`, `job-log-is-not-an-alert` | the log of the backup job was given as proof |
| `no-protected-copy`, `protection-not-explained` | whoever controls the live system can delete the copy, or nobody says why not |
| `alert-never-proven` | nobody has shown that the message about a failure reaches a person |
| `directory-without-a-plan` | Active Directory or a similar service, with no plan for losing every replica at once |

The check exits 0 when clean, 1 with findings and 2 when it cannot measure: no register, no row or no limit chosen. An
untried backup is never 0.

## See what is missing on a Linux host

Run `/emberdoor-infra:audit-linux-host`. It shows you `collect-host.sh`, a short script to read and then run on an Ubuntu or
Debian server. The script changes no setting and writes one folder:

```bash
sudo sh collect-host.sh host-export
```

Bring the folder back, add your compose files to `host-export/compose/`, and the skill checks it.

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
one. An output that is missing, failed or was cut is 2.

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

The fixes are commands for you to run. Each has a **way back**, and the ones for SSH and the firewall start with a timed undo:
if you are locked out, the host goes back by itself after ten minutes. Open the console of your provider before you
begin. If you have none, do not change SSH or the firewall from far away.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `audit-linux-host` | `/emberdoor-infra:audit-linux-host [export folder]` | `/emberdoor-infra:audit-linux-host host-export` |
| `prove-backups` | `/emberdoor-infra:prove-backups [system]` | `/emberdoor-infra:prove-backups "orders database"` |

| Skill | Use it when | Input → output |
|---|---|---|
| `audit-linux-host` | Use before a server goes live, after changing SSH or the firewall, or when nobody knows how a server was set up. It never connects to a host. Not for Windows Server, Kubernetes or Terraform environments. | output saved on the host -> missing rules with source, date and fix |
| `prove-backups` | Use when someone says "we have backups", before a risky migration or upgrade, when a customer or an auditor asks for restore evidence, or when the last restore is old. A job log that says it succeeded is never accepted as proof. It runs no backup and no restore. Not for recovery objectives of a whole business (emberdoor-risk plan-continuity). | restore records + the owner's answers -> .emberdoor/registers/backups.json, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `audit-linux-host` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`; Disallowed tools: `mcp__*` |  | no |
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
- It reads ufw. It does not read nftables rules, a provider's firewall, rules in Docker's own chains, or an SSH port set in a
  systemd socket.
- An accepted port is a decision somebody wrote down. It does not say that the port is safe. Two hosts with the same name
  share their accepted ports.
- A clean answer is about these nine rules on the day of the export. It does not say that the host is secure.
- A clean backup check says the records are there, not that they are true.

Not there yet: Windows Server and Active Directory, a first-boot file for a rented server, and a role agent.
