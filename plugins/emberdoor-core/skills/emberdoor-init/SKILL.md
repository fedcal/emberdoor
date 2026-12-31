---
name: emberdoor-init
description: Bootstrap Emberdoor in a project — create the .emberdoor state directory, wire settings and CLAUDE.md, pick a profile, and seed memory from what already exists. Use when a project has no .emberdoor directory yet, when `emberdoor.mjs doctor` reports missing state, or when the user asks to set up Emberdoor here.
disable-model-invocation: true
argument-hint: "[profile]"
metadata:
  emberdoor.vertical: core
  emberdoor.io: "project -> .emberdoor state"
---

# Initialise Emberdoor in this project

Sets up the state that every other Emberdoor asset assumes exists. Idempotent: safe to re-run, and
re-running is the supported repair path.

## When not to use this

Do not run it inside a git worktree. Emberdoor state belongs to the main checkout, and nothing links
it into a worktree automatically — Emberdoor registers no `WorktreeCreate` hook. Initialising inside
a worktree creates a second, private `.emberdoor/` that the main checkout never sees. Do not run it in
a directory that is not a project root.

## Steps

### 1. Detect what this project is

```bash
ls -a
cat package.json 2>/dev/null | head -30
cat pom.xml 2>/dev/null | head -40
cat build.gradle* 2>/dev/null | head -30
git remote -v 2>/dev/null
```

Establish: primary language, build tool, test command, package manager, whether it is a monorepo,
whether it is public. Do not guess any of these — if a signal is absent, record it as unknown.

### 2. Create state

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" init
```

This creates `.emberdoor/{memory/facts,runbooks,blackboard,metrics,scratch}`, a default
`config.json`, and appends the scratch directory to `.gitignore`.

It ends with the stacks it recognised, the files that show each, and the pack of checks for it. Show
that list to the user as printed. Nothing is switched on: add a pack to `"stacks": { "packs": [...] }`
in `.emberdoor/config.json` only after the user says yes, and say that `emberdoor stacks check` runs the
project's own compiler and linter. "No pack yet" is an answer too: report it, do not fill the gap.

### 3. Choose enforcement level

Ask the user once, then write it to `.emberdoor/config.json`:

| Level | Behaviour |
|---|---|
| `gate` (default) | Commands it recognises as destructive, and writes of secrets in formats it knows, are blocked; protected paths escalate to the user |
| `warn` | The same checks run but ask instead of denying |
| `off` | Hooks observe and record only |

### 4. Seed memory from what already exists

First build the record of what is there: `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" inventory build`.
It reads every file without running any, and writes only under `.emberdoor/inventory/`. Every fact you
seed from the tree must cite an inventory entry, as `path` or `path:line`, in the body of the fact.
What the inventory lists as not measured or skipped, report as not read.

Read `README`, any `docs/adr/`, `CONTRIBUTING.md` and the CI configuration. For each durable
decision you find, write a fact with `memory_write`, `source: code` and honest confidence.
Aim for **5 to 15 facts**, not fifty: the index has a 4000-token budget and seeding it with noise
defeats the purpose.

Good first facts: the deployment target, the test command, the branching model, the database and
its version constraint, the authentication approach, any hard non-functional target already agreed.

Then check the citations: `node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" inventory facts`. Exit 1 names each
fact that cites no entry, or a line its file does not have: write the fact again with the place it comes from,
or retire it. Exit 2 is an answer only when no fact came from the code.

### 5. Wire the project

Add to the project's `CLAUDE.md` (create it if absent):

```markdown
## Emberdoor
Project memory index: `.emberdoor/memory/INDEX.md` (injected automatically at session start).
Retrieve full facts with the `emberdoor` MCP tool `memory_search`. Do not read `.emberdoor/memory/facts/` directly.
Before any recurring or error-prone task, check `runbook_list`.
```

Never write a plugin id or a marketplace into `.claude/settings.json` by hand. An id works only under
the name the marketplace is registered under, which on an updated computer may be an earlier one.
Step 6 finds that name and writes both.

### 6. Apply a profile

Profiles ship with this plugin and select the plugin set, permissions
and MCP servers for a kind of project. Run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" profile <name>
```

If no profile was named, run the command without a name: it lists the profiles and writes nothing. Let
the user choose one, or none. With none, `.claude/settings.json` gets no plugin id, and the plugins
the user has installed go on working.

Relay what it prints about the marketplace and any plugin it `left off`. A plugin that somebody
switched off stays off: do not turn it on yourself.

Enabling is not installing: Claude Code does not load a plugin that the settings enable and the computer
has not installed, and says nothing. Each person of the project installs it. `profile` and `doctor` list
what is missing with the `claude plugin install` command; relay it.

The profile applies only what tightens the project, in any project: it never adds `allow` rules,
never sets a looser `defaultMode` and never lowers `enforcement`, so the project stays at `gate`.
If it refuses because the root is the home directory or not a repository, stop and tell the user
to run the skill from inside the repository. If it prints `Not applied`, relay
that list and the JSON it prints for `.emberdoor/config.json` and `.claude/settings.json` to the user
verbatim: lowering `enforcement` or `scale`, switching a gate off, adding `allow` rules or setting
`defaultMode` is the user's call, made by editing those files in their own editor. Do not make
that edit yourself, and do not look for a way to have the CLI apply it: it has none.

### 7. Verify

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs" doctor
```

Report the result honestly, including anything that failed.

## Definition of done

- `.emberdoor/` exists with a populated `INDEX.md` under budget.
- `doctor` reports no errors.
- `inventory facts` exits 0, or 2 because no fact was taken from the code.
- `CLAUDE.md` references the index.
- The user knows which enforcement level is active and how to change it.
