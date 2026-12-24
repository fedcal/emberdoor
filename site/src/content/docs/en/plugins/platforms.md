---
title: foundry-platforms
description: "Vendor platforms: which ones a project touches, whose tenants they are, and every customisation with its upgrade impact."
sidebar:
  order: 13
last_reviewed: "2026-12-24"
---

`foundry-platforms` is `incubating` and off by default.

```text
/plugin install foundry-platforms@foundry
/plugin enable foundry-platforms@foundry
```

## Record a platform

Run `/foundry-platforms:record-platform`. It keeps two registers.

| Register | One row is |
|---|---|
| `platform-profile` | one environment of a platform: product, edition, purpose, whose tenant, export tool |
| `customisations` | one departure from the standard product: reason, decision, owner, upgrade impact |

The known families are `sap`, `oracle`, `salesforce`, `servicenow`, `workday` and `microsoft-business`. A platform
you cannot identify is written `not-known` and reported; it is never guessed. A production tenant that is not yours
needs a record of the authorisation.

```bash
foundry register check platform-profile
foundry register check customisations
```

The checks exit 0 when clean, 1 with findings and 2 when they cannot measure.

## Never

It never states what a vendor's licence, roadmap or support terms are without a dated source you can open. It does
not sign in to a tenant, and the register is not compared with the tenant.

Not there yet: the access check from an exported list, the release plan and the regression pack.
