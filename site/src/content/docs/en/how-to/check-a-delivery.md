---
title: Check a delivery
description: Describe your tracker, chat, CI and environments in one file, and read what is missing, what your plan does not enforce and what costs money.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Use this page to find out whether the way from a task to production is configured, before the first release or
when nobody is sure. It needs the plugin [`emberdoor-delivery`](/en/plugins/delivery/), which is incubating: the file
format can still change.

Prerequisites: a project with `.emberdoor/` (run `emberdoor init`) and the plugin installed and enabled. The offline check needs
no account and no network.

## 1. Write the file

Create `.emberdoor/delivery.json`. This is the smallest file that is accepted; it is not complete, and the check will say so:

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [
    { "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }
  ]
}
```

A complete one, for Spring Boot, Angular and three environments, is in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. You can also run the skill
`/emberdoor-delivery:check-delivery`: it reads the repository and asks for what it does not find.

Your environments can have any name and number. What counts is the `role`: `development`, `acceptance`, `production`, or `other` for the rest.
You need at least one of each of the first three. Several can be `development` or `acceptance`: the work then has to pass in every one, in the
number of `order`. Only one environment can be production. The `kind` of a test result can be any name too, such as `security-scan`; each kind you name has to pass.

**Never write a credential in this file.** A key such as `credentials.token` holds the *name* of a variable. The value
stays in the secret store of your platform.

## 2. Run the check

```bash
emberdoor delivery check
```

| Exit code | Meaning |
|---|---|
| `0` | everything this command can check is in order |
| `1` | something is missing, wrong or not enforced |
| `2` | something could not be measured. This is not a pass |

Each line has a state, the part, and who does the work. The parts to fix are marked, and the missing keys are listed
under them. `configured` means that the file has what is needed. It does not mean that it works, or that an approval is enforced.

## 3. Ask your forge

Offline, an approval is only what the file says. To read the real rule, on GitHub:

1. Create a fine-grained personal access token, limited to this repository, with the read-only permissions **Metadata** and
   **Actions**.
2. Put it in a variable of your terminal or of your CI, and write the **name** of the variable in `forge.credentials.token`.
3. Run `emberdoor delivery check --online`.

The command makes one call for the repository and one for each acceptance or production environment. It writes nothing.

| State of `approval:<environment>` | What it means |
|---|---|
| `enforced` | GitHub holds the deployment until a reviewer approves. The notes say whether administrators can bypass it |
| `manual` | nothing holds it: anyone who can run the workflow can deploy. If your plan does not offer the rule, the plan that does is named |
| `could-not-measure` | there was no usable answer. It is never shown as enforced |

If you accept a `manual` approval, write `"approval": "manual"` in that environment. The check then keeps showing it, and stops
counting it as something to fix.

## 4. Read what costs money

The last part lists what is paid, and on whose account: CI minutes, model use, and what the vendor's own agents
use. Emberdoor pays nothing and counts no minutes. Set a budget that stops usage on the platform, at the page the check links.

`limits.modelUsdPerRun` is the most a run of Claude Code started by Emberdoor may spend. No command of this version starts one.

## Accounts you need

The tracker, the chat, the forge and their plans are yours. For a part that is missing, the check names the account to
create and links to the vendor's page. The tracker and the chat are optional.

The platforms' own automations move the items and send the notices; Emberdoor does neither. The lines `automation:tracker` and `automation:chat` say how to set them up and
which permission that needs. They are `configured`, `missing`, or `not-checkable` when no program could read them. This version can read none, so look at them yourself: the check lists them at the end.

## For another program

`emberdoor delivery check --json` prints the same report as one JSON document. Its fields are in
`plugins/emberdoor-delivery/references/json-output.md`.
