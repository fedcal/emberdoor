<div align="center">

# Emberdoor

**The departments of a large IT consulting company, working together on your project.**

Emberdoor is a framework built on Claude. It reproduces the technical, economic, social and other departments of a large IT consulting company and makes them communicate with one another, to develop and strengthen personal projects. The aim is the framework that makes every project stronger.

[Limits](https://emberdoor.federicocalo.dev/en/start/limits/) ·
[Documentation](https://emberdoor.federicocalo.dev/en/) ·
[Quickstart](https://emberdoor.federicocalo.dev/en/start/quickstart/) ·
[FAQ](https://emberdoor.federicocalo.dev/en/project/faq/) ·
[Troubleshooting](https://emberdoor.federicocalo.dev/en/how-to/troubleshooting/) ·
[Roadmap](https://emberdoor.federicocalo.dev/en/project/roadmap/) ·
[Italiano](./README.it.md)

[![Validate](https://github.com/fedcal/emberdoor/actions/workflows/validate.yml/badge.svg)](https://github.com/fedcal/emberdoor/actions/workflows/validate.yml)
[![Licence](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](./LICENSE)

</div>


Version 0.4.1, pre-1.0, one maintainer.

## The departments

Each plugin is a department with its own agents and skills; all share the kernel, `emberdoor-core`. Each plugin is stable or incubating in its manifest; stable describes the interface, not a measured outcome: the outcome evaluation (milestone M84) has not run. The [plugins page](https://emberdoor.federicocalo.dev/en/plugins/) states the status of each.

- **Kernel:** `emberdoor-core`, the gates, the contracts between agents, governed memory and the `emberdoor` command.
- **Technical:** `emberdoor-dev` (engineering), `emberdoor-quality` (testing, performance, reliability), `emberdoor-workflow` (design to finished branch; incubating), `emberdoor-ops` (pipelines, containers, cloud, releases), `emberdoor-delivery` (incubating: a check of the way to production), `emberdoor-ai` (LLM systems), `emberdoor-data` (data science).
- **Economic and management:** `emberdoor-economics` (costs, business cases, funding), `emberdoor-pmo` (roadmap, backlog, risk, reporting), `emberdoor-business` (an agent fleet run as a business).
- **Social and community:** `emberdoor-growth` (positioning, launch, audience), `emberdoor-oss` (governance, RFCs, triage, advisories).
- **Knowledge and compliance:** `emberdoor-research` (domain research, documentation), `emberdoor-legal` (compliance packs).

## Who it is for, and who it is not

**For:** developers who run Claude Code on a repository with tests, review the agent's work by hand today, and want a hook to refuse "all tests pass" when no test ran.

**Not for:**

- Anyone who needs Cursor, Codex, Gemini CLI or Copilot. Emberdoor targets Claude Code only.
- Anyone who needs a sandbox or a certified control. Hooks are a seatbelt: use a container or a VM.
- Anyone who needs more than one maintainer behind a tool. Emberdoor has one.
- Anyone who wants proof that sessions give better results. The outcome evaluation is designed and has not been run.

Emberdoor also does not turn the text of your `CLAUDE.md` into rules: it enforces its own gates, listed next.

## The gates

Rules applied, not suggested: each gate in this table is on by default and refuses what it catches. A gate reads a command or a file as text, so it is not a sandbox: see [what each one misses](https://emberdoor.federicocalo.dev/en/start/limits/). How many violations they stop in a real session has not been measured yet.

| Gate | Fires when | Does not catch |
|---|---|---|
| [`verify-before-claiming`](https://emberdoor.federicocalo.dev/en/reference/gates/verify-before-claiming/) | A final message contains one of a fixed list of English claim phrases ("all tests pass", "ready to ship") and no test, build or lint command succeeded in that turn | Whether the tests that ran cover the change; claims in other words or languages, and those of subagents: these are recorded in a receipt and not refused. A passing run of a tool it does not know, such as `tox`, is refused once |
| The nine Bash rules, from [`rm-recursive-force`](https://emberdoor.federicocalo.dev/en/reference/gates/rm-recursive-force/) to [`git-push-force`](https://emberdoor.federicocalo.dev/en/reference/gates/git-push-force/) | A Bash or PowerShell command matches a destructive pattern on its text | Indirection through a variable, an alias or a heredoc; what a child process does |
| [`secrets`](https://emberdoor.federicocalo.dev/en/reference/gates/secrets/) | Write, Edit or NotebookEdit content, or content a shell command writes inline (`echo`, `printf`, a heredoc, a `sed -i` script), matches one of ten secret formats | A secret in another format; content a shell command takes from a variable, a file or a child process |
| [`subagent-firewall`](https://emberdoor.federicocalo.dev/en/reference/gates/subagent-firewall/) | A subagent reply exceeds 900 estimated tokens (three times `handoffSummaryTokenBudget`, default 300) | A reply under that line, however long it feels |

Contracts are not a gate: `blackboard_write` does not write an artifact that fails its versioned [JSON Schema](https://emberdoor.federicocalo.dev/en/concepts/contracts/). It does not judge whether a valid artifact is true.

28 gates are listed under [Gates](https://emberdoor.federicocalo.dev/en/reference/gates/). Read the [Limits](https://emberdoor.federicocalo.dev/en/start/limits/) before you rely on one: the Bash rules match raw command text, and Claude Code's auto and bypassPermissions modes route many edits through Bash ([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), open). A file written through the shell is judged by the secret and protected-path rules only when the command itself names the target and the content (`sed -i`, a heredoc, `tee`, a redirection, `cp`, `mv`); a write made by a child process (`npm install`, a script, `make`), by another program's inline code or through a variable is not judged.

## Install

From inside a Claude Code session:

```bash
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin enable  emberdoor-dev@emberdoor
```

`emberdoor-core` is the kernel and is enabled on install. Every other plugin ships with `defaultEnabled: false`, so install it and then enable it, or none of its agents and skills load. Requirements: Claude Code and Node.js 22 or later. No minimum Claude Code version is claimed (see [Requirements](#requirements)).

## First success

This needs no Claude Code session: it clones the repository, creates the Emberdoor state in a throwaway project, then runs the force-push gate by hand with the JSON that Claude Code sends to the hook.

```bash
git clone https://github.com/fedcal/emberdoor.git
mkdir demo && cd demo && git init -q
node ../emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs init
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git push --force origin main"},"session_id":"demo"}' \
  | node ../emberdoor/plugins/emberdoor-core/hooks/guard-bash.mjs
echo "exit $?"
```

Real output:

```text
Initialised Emberdoor state in .emberdoor
Stacks: none that this tool knows was found here.
Next: seed memory with the `emberdoor-init` skill, then run `emberdoor doctor`.
Emberdoor gate `git-push-force` blocked this command.
Force push rewrites shared history. Use --force-with-lease, and never on the default branch.

If it is genuinely required, add an override to `.emberdoor/overrides.json`:
{"overrides":[{"gate":"git-push-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
exit 2
```

Measured on 2026-12-08 on macOS with Node v26.13.1: the clone took 1.7 s, and `init` plus the gate took 0.07 s. Only macOS ran this exact sequence; no clean container was used. The hook denied the command with exit code 2 and named the rule and the override. Inside a session, the same hook runs on every Bash call without you invoking it.

## The command line

There is no bare `emberdoor` command. Claude Code puts each plugin's `bin/` directory on the `PATH` of the Bash tool it runs for Claude, and the file keeps its name `emberdoor.mjs`. In a session, Claude can run `emberdoor.mjs doctor`. In your own terminal that name does not resolve, and an alias to `emberdoor.mjs` does nothing there. Use the explicit form, as above: `node /path/to/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs <command>`.

## Profiles

A profile enables a set of plugins and only tightens settings. Since 0.2.9 it never adds `allow` rules, never sets `defaultMode` and never lowers `enforcement`; it prints the loosening part as JSON for you to apply in your editor. The profiles ship inside `emberdoor-core`. After a marketplace install, run the CLI from the copy of the marketplace that Claude Code keeps (see [Installation](https://emberdoor.federicocalo.dev/en/start/installation/)), or from a clone, inside your project:

```bash
node /path/to/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs profile oss-library
```

Without a name it lists the five profiles. The command refuses to run outside a git repository or an Emberdoor project. See [Profiles](https://emberdoor.federicocalo.dev/en/start/profiles/).

## What is in the repository

35 plugins (13 stable and 22 incubating), 121 agents, 172 skills and twenty-nine contract schemas. The showcase is `emberdoor-core` (kernel: gates, contracts, governed memory, MCP server, CLI), `emberdoor-dev` and `emberdoor-quality`. Every other plugin is an extension, listed on the [Extensions page](https://emberdoor.federicocalo.dev/en/plugins/extensions/). Every plugin declares `dependencies: [emberdoor-core]`.

Run from the repository root, each command produces the number beside it:

```bash
ls -d plugins/*/.claude-plugin | wc -l # 35 plugins
ls -d plugins/*/agents/* | wc -l        # 121 agents
ls -d plugins/*/skills/* | wc -l        # 172 skills
ls plugins/emberdoor-core/schemas | wc -l # 29 schemas
node --test 'plugins/*/test/*.test.mjs' # 12864 tests, 0 failures
```

The test count was measured on 2027-01-02 (macOS, Node v26.13.1, 637 s). CI runs on Linux, Windows and macOS. Passing tests show that the gates do what they are coded to do. They do not show that the gates improve outcomes: no outcome run exists.

## What it costs in tokens

`emberdoor tokens --budget` prints what Emberdoor itself adds. On 2027-01-02, with **all 35 plugins** enabled, their names, descriptions and session-start text come to about 37,000 tokens per session, over the project's own ceiling of 5,000. With `emberdoor-core` alone it is about 1,370, so enable only the plugins you use. A prompt unrelated to any recorded fact adds about 107 more on average, within the ceiling of 150 (mean of 20 fixed prompts on this repository's 59 facts, measured on 2027-01-02; 9 of the 20 add nothing; it grows with the memory, from about 90 with the first 45 of those facts). These are estimates at four characters per token; the tokens billed for a real session were not measured. The [cost of each plugin](https://emberdoor.federicocalo.dev/en/concepts/token-economy/#what-emberdoor-itself-adds-against-a-budget) is beside Claude Code's own estimate.

## Requirements

- Claude Code **2.1.358**, the newest version Emberdoor was checked on (2026-12-24: manifest validation and reading only). Its hook contract was last read out of the binary on 2.1.332. Only 2.1.247, 2.1.250, 2.1.330, 2.1.332, 2.1.337, 2.1.339, 2.1.352 and 2.1.358 were ever checked, so no minimum version is claimed. Gating commands that skills inject while they load (`PreSkillShellCommand`) needs 2.1.332 or later; older versions run them ungated, and `emberdoor doctor` and the session start say so (the compatibility preflight).
- Node.js **22+**. The kernel has no runtime dependencies, and `npm install` is never required to use Emberdoor.
- No other plugin is required. Emberdoor is self-contained: test-first, debugging, design, planning, review and completion are its own disciplines, and nothing is detected or installed alongside it. They are advice and block nothing; the order of tests is only recorded, at `warn`.

## Where to go next

- Learn the model in one sitting: [Quickstart](https://emberdoor.federicocalo.dev/en/start/quickstart/)
- Fix an error message you saw: [Troubleshoot an Emberdoor error](https://emberdoor.federicocalo.dev/en/how-to/troubleshooting/)
- Let one command through a gate: [Override a gate](https://emberdoor.federicocalo.dev/en/how-to/override-a-gate/)
- Check what a gate cannot see: [Limits](https://emberdoor.federicocalo.dev/en/start/limits/)
- Update an installed plugin: [Update Emberdoor](https://emberdoor.federicocalo.dev/en/start/updating/)
- Ask a quick question: [FAQ](https://emberdoor.federicocalo.dev/en/project/faq/)
- See what is planned and how far it has got: [Roadmap](https://emberdoor.federicocalo.dev/en/project/roadmap/)
- Report a security problem: [SECURITY.md](./SECURITY.md)

## Contributing

Reports and translations count as code does: see [Contributors](https://emberdoor.federicocalo.dev/en/project/contributors/) for the list and how to make your first contribution. Read [AUTHORING.md](./AUTHORING.md) first: it is normative, and CI enforces it. Then [CONTRIBUTING.md](./CONTRIBUTING.md). Before a commit, all four must pass:

```bash
node scripts/validate-assets.mjs
node scripts/rename/rename.mjs --check
node --test 'plugins/*/test/*.test.mjs'
cd site && npm ci && npm run build
```

## Status, licence and support

Pre-1.0 and maintained by one person; the interfaces can still change between releases. All plugins release in lockstep under one tag `vX.Y.Z`. Questions go to [GitHub Discussions](https://github.com/fedcal/emberdoor/discussions) and bugs to [GitHub issues](https://github.com/fedcal/emberdoor/issues), on a best-effort basis with no response-time promise; see [SUPPORT.md](./SUPPORT.md). Licence: [Apache-2.0](./LICENSE); see [NOTICE](./NOTICE).

Created by [federicocalo.dev](https://federicocalo.dev/en/).

Emberdoor is an independent open source project. It has no affiliation with Anthropic, which neither endorses nor sponsors it.
