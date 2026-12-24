<div align="center">

# Foundry

**The departments of a large IT consulting company, working together on your project.**

Foundry is a framework built on Claude. It reproduces the technical, economic, social and other departments of a large IT consulting company and makes them communicate with one another, to develop and strengthen personal projects. The aim is the framework that makes every project stronger.

[Limits](https://fedcal.github.io/foundry/en/start/limits/) ·
[Documentation](https://fedcal.github.io/foundry/en/) ·
[Quickstart](https://fedcal.github.io/foundry/en/start/quickstart/) ·
[FAQ](https://fedcal.github.io/foundry/en/project/faq/) ·
[Troubleshooting](https://fedcal.github.io/foundry/en/how-to/troubleshooting/) ·
[Roadmap](https://fedcal.github.io/foundry/en/project/roadmap/) ·
[Italiano](./README.it.md)

[![Validate](https://github.com/fedcal/foundry/actions/workflows/validate.yml/badge.svg)](https://github.com/fedcal/foundry/actions/workflows/validate.yml)
[![Licence](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](./LICENSE)

</div>


Version 0.3.4, pre-1.0, one maintainer. Foundry is not [foundry-rs](https://github.com/foundry-rs/foundry), the Ethereum toolkit.

## The departments

Each plugin is a department with its own agents and skills; all share the kernel, `foundry-core`. Every plugin but `foundry-workflow` is stable in its manifest, which describes the interface, not a measured outcome: the outcome evaluation (milestone M84) has not run. The [plugins page](https://fedcal.github.io/foundry/en/plugins/) states the status of each.

- **Kernel:** `foundry-core`, the gates, the contracts between agents, governed memory and the `foundry` command.
- **Technical:** `foundry-dev` (engineering), `foundry-quality` (testing, performance, reliability), `foundry-workflow` (design to finished branch; incubating), `foundry-ops` (pipelines, containers, cloud, releases), `foundry-ai` (LLM systems), `foundry-data` (data science).
- **Economic and management:** `foundry-economics` (costs, business cases, funding), `foundry-pmo` (roadmap, backlog, risk, reporting), `foundry-business` (an agent fleet run as a business).
- **Social and community:** `foundry-growth` (positioning, launch, audience), `foundry-oss` (governance, RFCs, triage, advisories).
- **Knowledge and compliance:** `foundry-research` (domain research, documentation), `foundry-legal` (compliance packs).

## Who it is for, and who it is not

**For:** developers who run Claude Code on a repository with tests, review the agent's work by hand today, and want a hook to deny an unverified "done".

**Not for:**

- Anyone who needs Cursor, Codex, Gemini CLI or Copilot. Foundry targets Claude Code only.
- Anyone who needs a sandbox or a certified control. Hooks are a seatbelt: use a container or a VM.
- Anyone who needs more than one maintainer behind a tool. Foundry has one.
- Anyone who wants proof that sessions produce better work. The outcome evaluation is designed and has not been run.

Foundry also does not turn the text of your `CLAUDE.md` into rules: it enforces its own gates, listed next.

## The gates

Rules applied, not suggested: this is how the work of the departments is guaranteed. Gates deny, contracts between agents are validated, and memory is governed.

| Gate | Fires when | Does not catch |
|---|---|---|
| [`verify-before-claiming`](https://fedcal.github.io/foundry/en/reference/gates/verify-before-claiming/) | A final message contains one of a fixed list of English claim phrases ("all tests pass", "ready to ship") and no test, build or lint command succeeded in that turn | Whether the tests that ran cover the change; a bare "Done."; claims in other languages; runners such as `bazel` or `rspec` |
| The nine Bash rules, from [`rm-recursive-force`](https://fedcal.github.io/foundry/en/reference/gates/rm-recursive-force/) to [`git-push-force`](https://fedcal.github.io/foundry/en/reference/gates/git-push-force/) | A Bash or PowerShell command matches a destructive pattern on its text | Indirection through a variable, an alias or a heredoc; what a child process does |
| [`secrets`](https://fedcal.github.io/foundry/en/reference/gates/secrets/) | Write, Edit or NotebookEdit content, or content a shell command writes inline (`echo`, `printf`, a heredoc, a `sed -i` script), matches one of ten secret formats | A secret in another format; content a shell command takes from a variable, a file or a child process |
| [`subagent-firewall`](https://fedcal.github.io/foundry/en/reference/gates/subagent-firewall/) | A subagent reply exceeds 900 estimated tokens (three times `handoffSummaryTokenBudget`, default 300) | A reply under that line, however long it feels |
| [Contract validation](https://fedcal.github.io/foundry/en/concepts/contracts/) | `blackboard_write` receives an artifact that fails its versioned JSON Schema (nineteen schemas) | Whether a valid artifact is true |

All 20 gates are listed under [Gates](https://fedcal.github.io/foundry/en/reference/gates/). Read the [Limits](https://fedcal.github.io/foundry/en/start/limits/) before you rely on one: the Bash rules match raw command text, and Claude Code's auto and bypassPermissions modes route many edits through Bash ([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), open). A file written through the shell is judged by the secret and protected-path rules only when the command itself names the target and the content (`sed -i`, a heredoc, `tee`, a redirection, `cp`, `mv`); a write made by a child process (`npm install`, a script, `make`), by another program's inline code or through a variable is not judged.

## Install

From inside a Claude Code session:

```bash
/plugin marketplace add fedcal/foundry
/plugin install foundry-core@foundry
/plugin install foundry-dev@foundry
/plugin enable  foundry-dev@foundry
```

`foundry-core` is the kernel and is enabled on install. Every other plugin ships with `defaultEnabled: false`, so install it and then enable it, or none of its agents and skills load. Requirements: Claude Code and Node.js 22 or later. No minimum Claude Code version is claimed (see [Requirements](#requirements)).

## First success

This needs no Claude Code session: it clones the repository, creates the Foundry state in a throwaway project, then runs the force-push gate by hand with the JSON that Claude Code sends to the hook.

```bash
git clone https://github.com/fedcal/foundry.git
mkdir demo && cd demo && git init -q
node ../foundry/plugins/foundry-core/bin/foundry.mjs init
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git push --force origin main"},"session_id":"demo"}' \
  | node ../foundry/plugins/foundry-core/hooks/guard-bash.mjs
echo "exit $?"
```

Real output:

```text
Initialised Foundry state in .foundry
Next: seed memory with the `foundry-init` skill, then run `foundry doctor`.
Foundry gate `git-push-force` blocked this command.
Force push rewrites shared history. Use --force-with-lease, and never on the default branch.

If it is genuinely required, add an override to `.foundry/overrides.json`:
{"overrides":[{"gate":"git-push-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
exit 2
```

Measured on 2026-12-08 on macOS with Node v26.13.1: the clone took 1.7 s, and `init` plus the gate took 0.07 s. Only macOS ran this exact sequence; no clean container was used. The hook denied the command with exit code 2 and named the rule and the override. Inside a session, the same hook runs on every Bash call without you invoking it.

## The command line

There is no bare `foundry` command. Claude Code puts each plugin's `bin/` directory on the `PATH` of the Bash tool it runs for Claude, and the file keeps its name `foundry.mjs`. In a session, Claude can run `foundry.mjs doctor`. In your own terminal that name does not resolve, and an alias to `foundry.mjs` does nothing there. Use the explicit form, as above: `node /path/to/foundry/plugins/foundry-core/bin/foundry.mjs <command>`.

## Profiles

A profile enables a set of plugins and only tightens settings. Since 0.2.9 it never adds `allow` rules, never sets `defaultMode` and never lowers `enforcement`; it prints the loosening part as JSON for you to apply in your editor. The profiles ship in the repository's `profiles/` directory, not inside an installed plugin, so a marketplace install cannot find them. Run the command from a clone, inside your project:

```bash
node /path/to/foundry/plugins/foundry-core/bin/foundry.mjs profile oss-library
```

Without a name it lists the five profiles. The command refuses to run outside a git repository or a Foundry project. From a marketplace install, use the `/plugin install` and `/plugin enable` lines above instead. See [Profiles](https://fedcal.github.io/foundry/en/start/profiles/).

## What is in the repository

Fourteen plugins, 82 agents, 94 skills and nineteen contract schemas. The showcase is `foundry-core` (kernel: gates, contracts, governed memory, MCP server, CLI), `foundry-dev` and `foundry-quality`. Every other plugin is an extension, listed on the [Extensions page](https://fedcal.github.io/foundry/en/plugins/extensions/). Every plugin declares `dependencies: [foundry-core]`.

Run from the repository root, each command produces the number beside it:

```bash
ls plugins | wc -l                      # 14 plugins
ls -d plugins/*/agents/* | wc -l        # 82 agents
ls -d plugins/*/skills/* | wc -l        # 94 skills
ls plugins/foundry-core/schemas | wc -l # 19 schemas
node --test 'plugins/*/test/*.test.mjs' # 4424 tests, 0 failures
```

The test count was measured on 2026-12-24 (macOS, Node v26.13.1, 100 s). CI runs on Linux, Windows and macOS. Passing tests show that the gates do what they are coded to do. They do not show that the gates improve outcomes: no outcome run exists.

## What it costs in tokens

`foundry tokens --budget` prints what Foundry itself adds. On 2026-12-24, with **all thirteen plugins** enabled, their names, descriptions and session-start text come to about 22,300 tokens per session, over the project's own ceiling of 5,000. With `foundry-core` alone it is about 1,130, so enable only the plugins you use. A prompt unrelated to any recorded fact adds about 100 more (mean of 20 fixed prompts on this repository's 43 facts; ceiling 150). These are estimates at four characters per token; the tokens billed for a real session were not measured. The [cost of each plugin](https://fedcal.github.io/foundry/en/concepts/token-economy/#what-foundry-itself-adds-against-a-budget) is beside Claude Code's own estimate.

## Requirements

- Claude Code **2.1.358**, the newest version Foundry was checked on (2026-12-24: manifest validation and reading only). Its hook contract was last read out of the binary on 2.1.332. Only 2.1.247, 2.1.250, 2.1.330, 2.1.332, 2.1.337, 2.1.339, 2.1.352 and 2.1.358 were ever checked, so no minimum version is claimed. Gating commands that skills inject while they load (`PreSkillShellCommand`) needs 2.1.332 or later; older versions run them ungated, and `foundry doctor` and the session start say so (the compatibility preflight).
- Node.js **22+**. The kernel has no runtime dependencies, and `npm install` is never required to use Foundry.
- No other plugin is required. Foundry is self-contained: test-first, debugging, design, planning, review and completion are its own disciplines, and nothing is detected or installed alongside it.

## Where to go next

- Learn the model in one sitting: [Quickstart](https://fedcal.github.io/foundry/en/start/quickstart/)
- Fix an error message you saw: [Troubleshoot a Foundry error](https://fedcal.github.io/foundry/en/how-to/troubleshooting/)
- Let one command through a gate: [Override a gate](https://fedcal.github.io/foundry/en/how-to/override-a-gate/)
- Check what a gate cannot see: [Limits](https://fedcal.github.io/foundry/en/start/limits/)
- Update an installed plugin: [Update Foundry](https://fedcal.github.io/foundry/en/start/updating/)
- Ask a quick question: [FAQ](https://fedcal.github.io/foundry/en/project/faq/)
- See what is planned and how far it has got: [Roadmap](https://fedcal.github.io/foundry/en/project/roadmap/)
- Report a security problem: [SECURITY.md](./SECURITY.md)

## Contributing

Reports and translations count as code does: see [Contributors](https://fedcal.github.io/foundry/en/project/contributors/) for the list and how to make your first contribution. Read [AUTHORING.md](./AUTHORING.md) first: it is normative, and CI enforces it. Then [CONTRIBUTING.md](./CONTRIBUTING.md). Before a commit, all three must pass:

```bash
node scripts/validate-assets.mjs
node --test 'plugins/*/test/*.test.mjs'
cd site && npm ci && npm run build
```

## Status, licence and support

Pre-1.0 and maintained by one person; the interfaces can still change between releases. All plugins release in lockstep under one tag `vX.Y.Z`. Questions go to [GitHub Discussions](https://github.com/fedcal/foundry/discussions) and bugs to [GitHub issues](https://github.com/fedcal/foundry/issues), on a best-effort basis with no response-time promise; see [SUPPORT.md](./SUPPORT.md). Licence: [Apache-2.0](./LICENSE); see [NOTICE](./NOTICE).

Created by [federicocalo.dev](https://federicocalo.dev/en/).

Foundry is an independent open source project. It is not affiliated with, endorsed by, or sponsored by Anthropic.
