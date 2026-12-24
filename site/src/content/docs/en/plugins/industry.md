---
title: foundry-industry
description: "Industry packs: the questions an industry raises and the records it expects. One pack, retail and consumer. Incubating."
sidebar:
  order: 7.9
last_reviewed: "2026-12-24"
---

`foundry-industry` is **incubating** and off by default. An industry pack says what a project in
that industry is asked and which records it is expected to keep. It contains no law or standard
text: it points at controls of the law packs and at dated standards.

It never classifies a product, and never says a project meets a law or a standard.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-industry@foundry
/plugin enable foundry-industry@foundry
```
<!-- gen:enable:end -->

## See a pack

```bash
node plugins/foundry-core/bin/foundry.mjs packs show industry/retail --profile .foundry/compliance/profile.json
```

The output says whether the pack applies and which fact decided it; the question behind each fact
still unknown; each expected record with its owner role and where to look; how many records the
scale hid (an unset scale is `solo`); each reference; and the pack's limits. Unknown is never read
as no.

## The pack shipped: retail and consumer

It loads on `sector.retail` or `sector.consumer-goods`. Its records are Foundry's own starting list:
not taken from a law or a standard, and not reviewed by a retail practitioner. It points at three
EU controls (accessibility, lawful basis, storage on a device) and at PCI DSS 4.0.1 as announced on
the [PCI SSC blog](https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1), read on
2026-12-24.

Not covered: rules on announcing a price reduction, consumer contract rules, product safety and
labelling, tax and invoicing.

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
| `show-industry` | `/foundry-industry:show-industry [industry id]` | `/foundry-industry:show-industry retail` |

| Skill | Use it when | Input → output |
|---|---|---|
| `show-industry` | Use when a project sells to consumers or belongs to a named industry, or when asking what records a shop should have. It looks for no record, classifies no product and never says a project meets anything. Retail and consumer is the one pack shipped. Not for assessing a law control (foundry-legal). | project facts -> questions and expected records |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `show-industry` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`; Disallowed tools: `mcp__*` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- Nothing looks for the records yet: no index says which exist.
- Not built: role lenses, glossary candidates, pack authoring skill and lint command, `foundry init`
  proposals, the two kernel rules on health data paths and physical actuation, the sector profiling
  skill with its record of who answered, and the other packs.
- `pack.v3` names the fields for these; a pack that uses one is refused until something reads it.
