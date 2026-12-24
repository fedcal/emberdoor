---
title: "Reference"
description: "Every reference page of the Foundry site with what it covers: gates, hooks, contracts, configuration, command line, agents and skills."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

Reference pages describe what Foundry does and nothing else. Most are generated from the code, so they cannot drift from it; the tutorial and how-to pages are under [Docs](/foundry/en/start/).

| Page | What it covers |
|---|---|
| [CLI](/foundry/en/reference/cli/) | Every foundry subcommand, its flags and arguments, and the exact shape of what it prints. |
| [Gate reference](/foundry/en/reference/gates/) | One page per Foundry gate: when it fires, what it decides, how to configure or override it, and what it does not catch. |
| [Configuration](/foundry/en/reference/configuration/) | Every key of .foundry/config.json with type, default, allowed values and reading hook, and the exact message foundry doctor prints for each mistake. |
| [MCP tools](/foundry/en/reference/mcp/) | The nine tools and the resources of the Foundry MCP server, with input schemas read from the running server, outputs and exact error shapes. |
| [Environment variables](/foundry/en/reference/environment/) | Every environment variable Foundry's code reads, who sets it, and which ones you can use. |
| [Hooks and gates](/foundry/en/reference/hooks/) | Every Foundry hook — event, matcher, what it blocks, the exact message it returns and the documented override path. |
| [Profiles reference](/foundry/en/reference/profiles/) | Every Foundry profile and scale, generated from profiles/*.json: plugin set, enforcement, index budget, protected paths and permissions. |
| [Contract schemas](/foundry/en/reference/contracts/) | The nineteen versioned JSON Schemas agents use to hand work to each other, with required fields and a valid example for each. |
| [Authoring assets](/foundry/en/reference/authoring/) | The authoring contract in full, generated from AUTHORING.md, with the checks that scripts/validate-assets.mjs enforces and the rules it does not. |
| [Compatibility](/foundry/en/reference/compatibility/) | Which Claude Code version Foundry targets, which plugin schema fields it depends on, and how to check your setup. |
| [Shared parsers](/foundry/en/reference/parsers/) | The standard-library parsers in foundry-core/lib/parse that domain checks share, their result convention and what each one refuses to guess. |
| [Checks and task coverage](/foundry/en/reference/checks/) | The kernel check runner, the check-result.v1 contract it writes, real-task coverage per plugin, and the stable or incubating status every plugin declares. |
| [Models and routing](/foundry/en/reference/models/) | The model registry, the routing rules for each alias, the effort levels each model accepts, and the audit that checks every agent against them. |
| [Registers](/foundry/en/reference/registers/) | Keep a list that matters, such as debts, rights or deadlines, and check it with one command. The file format, the field types, the rules and the results. |
| [Token accounting and budgets](/foundry/en/reference/token-accounting/) | How Foundry records measured token usage, labels each figure estimated or measured, reports the cache-read ratio and warns when a wave exceeds budget. |
| [Agents](/foundry/en/reference/agents/) | Every Foundry agent: model, effort, turn limit, tool restrictions, output contract and blackboard path, generated from the agent files. |
| [Skills](/foundry/en/reference/skills/) | Every Foundry skill: the exact slash command with its argument hint, one concrete example, runtime settings and input to output, generated from the skill files. |
| [Compliance packs](/foundry/en/reference/packs/) | Every compliance pack the kernel loader reads: scope, sources and every control with its theme, severity and applicability, generated from the pack JSON. |
| [Where Foundry works](/foundry/en/reference/surfaces/) | For each Claude surface, whether Foundry can block an action there or only advise, with the source and the date of each statement. |
