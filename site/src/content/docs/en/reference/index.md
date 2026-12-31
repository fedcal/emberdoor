---
title: "Reference"
description: "Every reference page of the Emberdoor site with what it covers: gates, hooks, contracts, configuration, command line, agents and skills."
sidebar:
  order: 0
last_reviewed: "2026-12-31"
---

Reference pages describe what Emberdoor does and nothing else. Most are generated from the code, so they cannot drift from it; the tutorial and how-to pages are under [Docs](/en/start/).

| Page | What it covers |
|---|---|
| [CLI](/en/reference/cli/) | Every emberdoor subcommand, its flags and arguments, and the exact shape of what it prints. |
| [Gate reference](/en/reference/gates/) | One page per Emberdoor gate: when it fires, what it decides, how to configure or override it, and what it does not catch. |
| [Configuration](/en/reference/configuration/) | Every key of .emberdoor/config.json with type, default, allowed values and reading hook, and the exact message emberdoor doctor prints for each mistake. |
| [MCP tools](/en/reference/mcp/) | The nine tools and the resources of the Emberdoor MCP server, with input schemas read from the running server, outputs and exact error shapes. |
| [Environment variables](/en/reference/environment/) | Every environment variable Emberdoor's code reads, who sets it, and which ones you can use. |
| [Hooks and gates](/en/reference/hooks/) | Every Emberdoor hook — event, matcher, what it blocks, the exact message it returns and the documented override path. |
| [Profiles reference](/en/reference/profiles/) | Every Emberdoor profile and scale, generated from profiles/*.json: plugin set, enforcement, index budget, protected paths and permissions. |
| [Contract schemas](/en/reference/contracts/) | The twenty-five versioned JSON Schemas agents use to hand work to each other, with required fields and a valid example for each. |
| [Authoring assets](/en/reference/authoring/) | The authoring contract in full, generated from AUTHORING.md, with the checks that scripts/validate-assets.mjs enforces and the rules it does not. |
| [Compatibility](/en/reference/compatibility/) | Which Claude Code version Emberdoor targets, which plugin schema fields it depends on, and how to check your setup. |
| [Shared parsers](/en/reference/parsers/) | The standard-library parsers in emberdoor-core/lib/parse that domain checks share, their result convention and what each one refuses to guess. |
| [Checks and task coverage](/en/reference/checks/) | The kernel check runner, the check-result.v1 contract it writes, real-task coverage per plugin, and the stable or incubating status every plugin declares. |
| [Models and routing](/en/reference/models/) | The model registry, the routing rules for each alias, the effort levels each model accepts, and the audit that checks every agent against them. |
| [Registers](/en/reference/registers/) | Keep a list that matters, such as debts, rights or deadlines, and check it with one command. The file format, the field types, the rules and the results. |
| [Connector catalogue](/en/reference/connectors/) | The platform connectors Emberdoor knows about, what each one can read and change, what was not established, and how consumer checks work without them. |
| [Standards catalogue](/en/reference/standards-catalogue/) | Every standard, framework and law that Emberdoor knows of, by domain. For each one, its edition, who can certify against it, and what Emberdoor does with it. |
| [Token accounting and budgets](/en/reference/token-accounting/) | How Emberdoor records measured token usage, labels each figure estimated or measured, reports the cache-read ratio and warns when a wave exceeds budget. |
| [Agents](/en/reference/agents/) | Every Emberdoor agent: model, effort, turn limit, tool restrictions, output contract and blackboard path, generated from the agent files. |
| [Skills](/en/reference/skills/) | Every Emberdoor skill: the exact slash command with its argument hint, one example, runtime settings and input to output, generated from the skill files. |
| [Compliance packs](/en/reference/packs/) | Every compliance pack the kernel loader reads: scope, sources and every control with its theme, severity and applicability, generated from the pack JSON. |
| [Where Emberdoor works](/en/reference/surfaces/) | For each Claude surface, whether Emberdoor can block an action there or only advise, with the source and the date of each statement. |
