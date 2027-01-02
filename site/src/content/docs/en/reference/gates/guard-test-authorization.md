---
title: guard-test-authorization
description: "Refuses a command that starts a known security testing program, unless a planned test, covered by a written permission, is open now and holds every target."
sidebar:
  order: 28
last_reviewed: "2027-01-01"
---

Refuses a command that starts a known security testing program, unless a planned test, covered by a written permission, is open now and holds every target.

## At a glance

| | |
|---|---|
| Hook script | `guard-test-authorization.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | deny, whatever `enforcement` says |
| Override id | none |
| Config switch | `testAuthorizationGate: {"disabled": true, "reason": "…"}` |

## When it fires

A Bash, Monitor or PowerShell command starts a program of `data/active-test-programs.json`, such as `nmap`, `nuclei` or `hydra`, also behind `sudo`, `timeout`, `docker run` or `npx`, and in a text that the command runs, such as `sh -c` or `ssh host "…"`. The command passes only when a test of the same kind in the register `security-tests` has begun and is not over, its permission in `test-authorisations` is whole, in force and inside its hours, and both hold every target. Each covered run is written in `.emberdoor/audit/actions.jsonl` with the id of the permission; if that line cannot be written, the command is refused. What the gate cannot read is refused too: an unknown option, a variable, targets taken from a file, a run after `sleep` or `at`, a command that names such a program and is longer than 64,000 characters. A name that is only a file, an argument or a text does not count.

The gate belongs to `emberdoor-core` and is on also when `emberdoor-security` is off. `enforcement` and `overrides.json` do not change it. For an exercise lab on an isolated network, write `"testAuthorizationGate": {"disabled": true, "reason": "…", "since": "YYYY-MM-DD"}` in `.emberdoor/config.json`: nothing is refused while the run can be recorded, each run is recorded with that reason, and every session says that the gate is off. [The security plugin](/en/plugins/security/) explains how to write the permission.

## Example

Input:

```text
nmap 198.51.100.7
```

Result (exit 2, stderr):

```text
Emberdoor gate `guard-test-authorization` refused this command: nmap (network-scanning) is not covered by a written permission of <project>
- test test-network-scanning: 198.51.100.7 is not among the targets of the planned test test-network-scanning
What to do: write the permission and the planned test in the registers test-authorisations and security-tests (skill authorise-security-test), and check them with check-test-authorisation.mjs. This gate has no override. Do not write the command another way to pass it.
```

## Does not catch

A renamed program, a script file or a make target that starts one, a name put together from pieces, and a wrapper that is not in its list. Also a program started by code it does not read, or from inside another program with a shell of its own, and a general program such as `curl`. A text for another system is read as `sh` reads it. The hours are judged when the command starts, so a long run can go on after them. It compares what is written and does not know whether a signature is genuine: whoever can write in the project can write a permission.
