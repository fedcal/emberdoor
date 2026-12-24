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

## Limits

- Nothing looks for the records yet: no index says which exist.
- Not built: role lenses, glossary candidates, pack authoring skill and lint command, `foundry init`
  proposals, the two kernel rules on health data paths and physical actuation, the sector profiling
  skill with its record of who answered, and the other packs.
- `pack.v3` names the fields for these; a pack that uses one is refused until something reads it.
