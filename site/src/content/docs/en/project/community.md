---
title: Community and support
description: Where to ask each kind of question, what to include in a report, the support policy, how to become a tester, and what will not be merged.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
---

Foundry is a personal open source project. There is no support contract and no on-call. One maintainer answers, so every route below is best effort unless this page says otherwise.

## Where to ask

| You want to | Go to |
|---|---|
| Ask how to use Foundry, or float an idea | [GitHub Discussions](https://github.com/fedcal/foundry/discussions) |
| Report behaviour that differs from the documentation | [Open a bug](https://github.com/fedcal/foundry/issues/new?template=bug.yml) |
| Report a wrong or missing page | [Documentation is wrong](https://github.com/fedcal/foundry/issues/new?template=docs-wrong.yml) or [Documentation is missing](https://github.com/fedcal/foundry/issues/new?template=docs-missing.yml) |
| Propose a new agent or skill | The New agent or skill form in the [issue chooser](https://github.com/fedcal/foundry/issues/new/choose) |
| Report a vulnerability | [Security](/foundry/en/project/security/). Never a public issue. |
| Report a Code of Conduct problem | [`CODE_OF_CONDUCT.md`](https://github.com/fedcal/foundry/blob/main/CODE_OF_CONDUCT.md): write through the contact on [federicocalo.dev](https://federicocalo.dev/en/), not in public |

Search the documentation first, in particular [Troubleshoot a Foundry error](/foundry/en/how-to/troubleshooting/) and [Limits](/foundry/en/start/limits/).

## What to include

Run `foundry doctor` and paste the whole output. There is no bare `foundry` command. Inside a Claude Code session, ask Claude to run `foundry.mjs doctor`: the plugin's `bin/` directory is on the `PATH` of its Bash tool only. In a checkout of this repository, run `node plugins/foundry-core/bin/foundry.mjs doctor`. Add:

- the output of `node --version` and `claude --version`;
- your operating system;
- the exact command or prompt, and the exact output or message;
- the Foundry plugin version.

Redact secrets, private repository names and private paths before you paste.

## Support policy

- Security fixes land in the latest release only. A security report gets a first response within 7 days.
- Everything else is best effort, with no response-time commitment.

The source is [`SECURITY.md`](https://github.com/fedcal/foundry/blob/main/SECURITY.md) and [`SUPPORT.md`](https://github.com/fedcal/foundry/blob/main/SUPPORT.md).

## Become a tester

Foundry has no external users evidenced yet, and testers are the fastest way to change that. Install Foundry on your own repository, then open the Tester feedback form in the [issue chooser](https://github.com/fedcal/foundry/issues/new?template=tester-feedback.yml). It asks for your operating system, your versions, the minutes to your first gate firing, what you tried, the output of `foundry gates report` and what blocked you.

The form is public and tied to your GitHub handle. Do not paste secrets, private code or repository names. Foundry has no telemetry, so nothing is sent unless you paste it. The [tester kit](https://github.com/fedcal/foundry/blob/main/docs/validation/tester-kit.md) lists the day-0 and day-14 questions.

## Who contributes

Reports and translations count as code does. The [Contributors](/foundry/en/project/contributors/) page lists who has contributed and shows how to start.

## What will not be merged

- Vendored or copied content from other projects, in any form.
- Runtime dependencies in the kernel.
- Version numbers, prices, action SHAs or legal citations that the author did not verify.
- Working exploit code. Security assets are defensive.
- A new agent or skill that reads as if it could apply to any project unchanged.
- A change to a published contract schema. Add `vN+1` instead.

The full list, with the reasons, is in [Contributing](/foundry/en/project/contributing/). Conduct is held to [`CODE_OF_CONDUCT.md`](https://github.com/fedcal/foundry/blob/main/CODE_OF_CONDUCT.md): critique the work, show evidence, and accept a decision once it is made.
