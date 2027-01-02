---
name: audit-windows-policy
description: Compare the security settings a Windows server exports (secedit, auditpol) with a policy the project owns, with dated exceptions, and find legacy LAPS still in use. Use before a Windows server goes live, after a change of Group Policy, or when nobody knows how a server was set up. It reads four saved files and never connects to a server. Not for Linux hosts, which audit-linux-host reads, and not for Entra ID or cloud settings.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[export folder]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: infra
  emberdoor.io: "four files saved on the server, the project's own policy -> settings that differ, legacy LAPS"
license: Apache-2.0
---

# Audit the policy of a Windows server without touching it

## 1. The export

The person runs these on the server, in an elevated prompt, in an empty folder. They only read:

```bat
secedit /export /cfg security.inf
auditpol /backup /file:auditpol.csv
reg export "HKLM\Software\Policies" policies.reg
reg export "HKLM\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions" gpextensions.reg
```

The files say how the server is protected: keep the folder out of git and out of chats. Do not run the commands for them.

## 2. The policy is the project's own

`emberdoor.mjs register example windows-policy` shows a row. Ask the person which settings they want and why; each row names who
decided it. If they start from a published baseline, they read it themselves and write their own values: never copy the text or
the tables of a CIS Benchmark into the project, and never say that the result conforms to one.

- Settings of accounts and lockout: `System Access`. A lockout after `0` attempts means never: put `0` in `never`.
- `Registry Values` hold a type, a comma and the value: `4,1`.
- `Privilege Rights` are lists of accounts: use `same-set`, and `none` when nobody may be on it.
- Audit settings are found by the GUID of the subcategory, because the name follows the language of the server.

## 3. Check

Run it in the project's folder:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-windows.mjs" <export folder>
```

| Exit | Say |
|---|---|
| 0 | every setting of the policy is kept or accepted. Name the accepted ones, with the person and the day, then the boundary sentence |
| 1 | each `DIFFERS` line with its reason, and each `NOT MEASURED` line: what differs is not the whole then |
| 2 | nothing was found, and a file or a row could not be read: say which. Never call it clean |

`legacy-laps` accepts no exception. Windows LAPS stores the password in Entra ID or in Active Directory, one of the two for each
device: which one is a decision of whoever runs the domain. Removing the old client before the new policy works leaves a
password nobody rotates, so plan the order first.

## 4. An accepted difference

Only a person accepts one. Ask who, why and until when, and propose a row for `windows-exceptions` with the value the check
printed. Another value, another server or a day that has passed makes it a finding again. Never choose the name or the day.

## What this does not do

It changes nothing and proposes no script to run on a server. It does not read domain controllers, the Group Policy that will
apply tomorrow, updates or services. Bringing back a domain whose controllers are all lost is a recovery plan: record its last
rehearsal with `prove-backups`. For settings kept as code, Microsoft DSC is where to look; it was not examined here.
