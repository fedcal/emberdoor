---
title: physical-actuation
description: "Asks you before the listed shell commands that can reach a machine: writing firmware to a board, starting a robot's program, sending a message to a bus or to a serial port."
sidebar:
  order: 20
last_reviewed: "2026-12-31"
---

Asks you before the listed shell commands that can reach a machine: writing firmware to a board, starting a robot's program, sending a message to a bus or to a serial port.

## At a glance

| | |
|---|---|
| Hook script | `guard-bash.mjs` |
| Registered on | `PreToolUse` (matcher `Bash\|Monitor`, 15 s); `PreToolUse` (matcher `PowerShell`, 15 s); `PreSkillShellCommand` (matcher `Bash`, 15 s); `PreSkillShellCommand` (matcher `PowerShell`, 15 s) |
| Decision | ask at every `enforcement` level; deny with `industry.actuation: "deny"` |
| Override id | none |
| Config switch | `product.physical-actuation: false`, decided by a person |

## When it fires

The command holds a program of `data/actuation-patterns.json` with the word that makes it act (`esptool.py write_flash`, `pio run -t upload`, `ros2 launch`, `cansend`, `make flash`), or writes to a serial port, a bus or a pin under `/dev` or `/sys/class`. Quotes, `bash -c`, `ssh`, `$( … )`, `sudo`, `env`, `timeout`, `docker exec`, `npx` and `uv run` are read through, and a variable set in the same line is filled in. A program named by any other variable is asked when its words tell what it does (`$TOOL write_flash`), and always in a project that declared a machine. `emberdoor robotics simulate` is asked when the command you configured launches a robot graph. Broad words such as `make upload` count only when the project profile says that it moves something, builds firmware or is a robot. It is asked at every `enforcement` level, `off` included, because it has its own setting: `industry.actuation` is `ask` or `deny`. The question names the open decisions of the industry packs you chose and says whether a simulation covers the control path as it is now. It ends for a project when a person writes `product.physical-actuation: false` in its profile with their name, the day and the reason; a write to that profile by an agent is itself asked, and so is a folder moved, copied, linked or unpacked onto it.

## Example

Input:

```text
esptool.py write_flash 0x0 fw.bin
```

Result (exit 0, stdout):

```text
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Emberdoor gate `physical-actuation`: `esptool.py` writes or erases the flash of an ESP board. It can move, heat, switch or restart something in the physical world.\nEmberdoor sees the command, not the machine: it cannot tell a simulator from hardware, or whether somebody is near it. Say yes only if you are ready to stop it.\nIf nothing here can move, a person writes \"product.physical-actuation\": false with their name, the day and the reason in .emberdoor/compliance/profile.json (\"provenance\": decidedBy, decidedOn, reason), and this question ends."}}
```

## Does not catch

A program that is not on the list, one started from a script (`./flash.sh`, `python drive.py`), a command handed to a shell as text (`echo west flash | bash`), and what a tool other than the shell does. Add your own commands to `industry.actuationCommands`. A repository you clone can bring a profile that already says no, with a name in it: the gate reads the name and cannot prove who wrote it. With `enforcement: "off"` a write to the profile is not asked. The rule sees the command and not the machine: it cannot tell a simulator from hardware or whether somebody is near it. In headless mode (`claude -p`) the ask is a denial. There is no override. Several variables of the same command that together have more than 400 combinations of values are read with each value once, not in every combination.
