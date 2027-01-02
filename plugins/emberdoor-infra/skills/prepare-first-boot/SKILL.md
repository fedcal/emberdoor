---
name: prepare-first-boot
description: Prepare the cloud-init file of one new Ubuntu or Debian server so that it starts with key-only SSH, a closed firewall and automatic security updates, and check the file for the order of steps that locks its owner out. Use when renting a single VPS or writing its user data. It reads a file, creates no server and connects to nothing. Not for a server that already runs, which audit-linux-host reads, and not for environments of several machines, which emberdoor-ops provisions with Terraform or OpenTofu.
allowed-tools: Read Grep Glob
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: infra
  emberdoor.io: "questions about one new server -> cloud-init user data, checked before use"
license: Apache-2.0
---

# Prepare the first boot of one server

## Ask first

1. Which system: Ubuntu or Debian? The template is written for Ubuntu. On Debian the security archive has another name: say so
   and use the origin line the package `unattended-upgrades` ships there.
2. How does the provider install the SSH key, and for which user? With passwords refused, that key is the only way in.
3. Is there a console in the provider's panel that does not use SSH? If not, say that a mistake means a new server.
4. Which ports does this server offer to everybody? Each one needs a person who wants it open.

More than one machine, a private network or a database apart: stop here and use `emberdoor-ops:provision-environment`.

## Write the file

Copy `${CLAUDE_PLUGIN_ROOT}/templates/first-boot.yaml` into the project and change only what the answers ask for. Keep the
order of `runcmd`: the SSH port is let in, then incoming is closed, then the firewall is turned on. Put nothing secret in
it: a provider shows the user data in its panel, and programs on the server can read it.

If SSH moves to another port, change the port in the SSH file **and** in the first `ufw allow`. A container port published
by Docker passes the firewall: bind it to `127.0.0.1` in the compose file.

## Check it

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-first-boot.mjs" first-boot.yaml
```

| Exit | Meaning | What to do |
|---|---|---|
| 0 | the file asks for everything the rules want | show the note about the key, then the boundary sentence |
| 1 | something is missing, or a step closes the firewall before SSH is let in | correct the file and check again. Never call it ready. Name each `NOT MEASURED` line too |
| 2 | nothing was found, and a line could not be read, or the file is another kind of user data | name the line. A script the check cannot follow may undo everything above it |

| Finding | What to change |
|---|---|
| `ssh-let-in-first` | move the `ufw allow` of the SSH port before the step the message names |
| `restart-after-update` | keep the `power_state` of the template, or set `package_reboot_if_required: true` |
| any other | the same id is explained in the `audit-linux-host` skill |

## After the first boot

The person logs in with the key in a second window before closing the first, and keeps the provider's console at hand. Then
`audit-linux-host` reads what the server really does: the file says what was asked, not what happened.

## What this does not do

It creates no server and changes none. No image was started with the template while this skill was written: try it on a
server you can delete. A `systemctl start` of a service that no
file defines passes: it can only come from a package, and what it does is not checked. It does not see the provider's own firewall, and it does not harden an application.
