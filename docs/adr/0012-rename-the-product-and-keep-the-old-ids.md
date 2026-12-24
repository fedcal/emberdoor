# 0012. Rename the product to Emberdoor and keep the ids that projects depend on

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** maintainer
- **Decision class:** one-way door (a public name, plugin ids and addresses cannot be withdrawn once installed)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** 2027-04-30, when the stubs, the second command name and the kept folder are looked at again

## Context

<!-- adr.v1: context -->

The maintainer decided on 2026-12-24 that the whole product, today "Foundry", is called "Emberdoor"
before the public post of 12 January 2027. Afterwards more people will have it installed and every
change of name costs more. The old name is written 21,801 times in 870 tracked files on `main` at
`d4b66933`, and 782 files have it in their path.

Projects outside this repository hold the old name too: in `enabledPlugins`, in permission rules, in
hook paths written by a local install, in the folder `.foundry/`, in environment variables. The gates
read some of those. A name changed on one side only can switch a gate off without a message.

Constraints treated as fixed (not decided here):

- The name, the repository `fedcal/emberdoor`, the command `emberdoor` with `foundry` valid for a
  period, the application id `dev.federicocalo.emberdoor` and the site `emberdoor.federicocalo.dev`
  (maintainer, 2026-12-24).
- Published contract schemas are never edited, `$id` included.
- The kernel has no runtime dependencies.
- The command line never widens permissions.
- Claude Code 2.1.358 is the version measured. Its marketplace file has a `renames` map for plugins
  and no documented way to rename a marketplace.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A project set up with 0.3.4 → takes the renamed release → gates that stop without a message: 0 | Security | 40 |
| D2 | A person with the plugins installed → updates → commands to type: at most 1, reinstalls: 0 | Compatibility | 25 |
| D3 | A new reader → follows the installation page → places that show the old name: at most 2 | Interaction capability | 10 |
| D4 | A maintainer → merges one of the open branches after the rename → files in conflict caused by the rename: 0 | Maintainability | 15 |
| D5 | A defect found after publication → the rename is undone → time until the old names install again: at most 1 day | Reliability | 10 |

Performance efficiency, functional suitability, flexibility and safety were considered and have weight 0.

## Considered options

<!-- adr.v1: options[] -->

### Option A — Rename what people read, keep the ids that projects store

Plugins, command, MCP server, site, repository and all text take the new name. The marketplace id
`foundry`, the folder `.foundry/`, the `FOUNDRY_*` variables, the gate ids and the published schema
addresses stay. The 13 old plugin names go in the `renames` map. Stubs stay at the old hook, server
and command paths. Old permission rules that deny or ask keep working through a hook that only
tightens.

- **Pros:** the code that decides whether a project is protected keeps looking for the same folder / an install moves with one command (measured) / the marketplace id is never changed under an existing registration
- **Cons:** the old name stays visible in `emberdoor-core@foundry` and in `.foundry/` / two names must be explained / stubs and the second command name must be removed one day
- **Cost:** build 4 to 6 person-days · run 0 EUR/month · **reverse in 12 months** 6 to 10 person-days

### Option B — Rename everything and read both names

The folder becomes `.emberdoor/`, the marketplace becomes `emberdoor`, the variables become
`EMBERDOOR_*`. The kernel reads both folders, the strictest setting wins, and a command moves the
folder with a preview first.

- **Pros:** one name everywhere for a new user / no second migration later
- **Cons:** changes the functions that decide whether gates are on, in the same release as 782 moved files / a colleague still on the old version finds no `.foundry/` and has no gates / the marketplace must be removed and added again, and removing it uninstalls its plugins and deletes their data
- **Cost:** build 10 to 15 person-days · run 0 EUR/month · **reverse in 12 months** 15 or more person-days

### Option C — Keep "Foundry" for the framework

Only the application is called Emberdoor, "the app of Foundry".

- **Pros:** no risk for any existing project / no migration
- **Cons:** two names for one product in the post / disqualified by the maintainer's decision of 2026-12-24, scored all the same
- **Cost:** build 0 · run 0 EUR/month · reverse 0

## Scoring

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 40 | 3 | 1 | 5 |
| D2 | 25 | 4 | 1 | 5 |
| D3 | 10 | 3 | 3 | 0 |
| D4 | 15 | 4 | 3 | 5 |
| D5 | 10 | 3 | 1 | 5 |
| **Weighted total** | **100** | **340** | **150** | **450** |

Evidence: D1/C, D2/C, D4/C, D5/C: nothing changes · D2/A: trial on Claude Code 2.1.358 with a
throwaway home, `claude plugin marketplace update foundry` moved both plugins and both settings files ·
D4/A: `work/dep-base`, `wave2/m93` and `work/dep-games` renamed by script and merged with a renamed
`main`, 0 conflicts. D1/A stays at 3 until the two pieces it depends on, the stubs and the hook for
old rules, are in the product and tested there: today they are prototypes.

**Sensitivity:** Option C has the highest total, so the choice between C and a rename is one of values
and not of technique: the maintainer made it for the sake of a single public name. Between the two ways
to rename, moving the top weight to the second characteristic does not change the winner (A 355, B 150),
and taking one point from every score without evidence does not either (A 280, B 50).

## Decision outcome

<!-- adr.v1: decision -->

We will rename everything a person reads or types and keep the ids that projects store (Option A),
because it is the only way to rename that leaves the lookup of `.foundry/` untouched, and with it the
measure of D1: no gate that stops without a message.

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- One command moves an existing install to the new plugin names, with 0 reinstalls (D2).
- The folder lookup does not change, so the rename cannot switch a project off through it (D1).
- Open branches can be renamed by the same script and then merged with 0 conflicts from the rename (D4).

**Negative**

- We accept interaction capability at two visible old names, `@foundry` and `.foundry/`, in exchange for security at zero gates that stop without a message.
- Stubs, the second command name and the hook for old rules are code to carry and to remove later.
- Addresses under `fedcal.github.io/foundry` stop working when the repository is renamed, unless redirect pages are published.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A deny or ask rule that names an old MCP tool stops applying (measured: the call ran in bypass mode) | session-start line that counts old rules | hook that applies old deny and ask rules, migration command | maintainer |
| A local install holds the absolute path of a hook that moved; the gate stops (measured) | hook error at every call; `doctor` | stubs at the old paths | maintainer |
| The script renames a pattern that must recognise a kept id | the full test suite on a renamed copy | rules in the map for those patterns, non-author review of the hook diff | maintainer |
| A person never runs the update command and stays on the old version | issues that quote 0.3.4 | put the exact command first in the release notes | maintainer |
| Somebody creates a repository with the old name and GitHub's redirects end | `git ls-remote` on the old address fails | never reuse the name | maintainer |

## Fitness function

```bash
node scripts/rename/rename.mjs --check
```

Wired into: to be added to the job "Assets conform to AUTHORING.md" in `.github/workflows/validate.yml`
in the rename release. Failure means: a file has the old name where the map does not allow it; write the
new name, or add a rule with its reason to `scripts/rename/map.json`.

## Implementation notes

- Affected components: every plugin, `scripts/`, `site/`, `.github/`, the application.
- Migration/rollout: script-only commit, then stubs, then hand edits, each on its own; open branches follow the same steps.
- Exit path if we are wrong: publish the old names again as a new version with the map reversed. A published tag is never moved.

## Related

- Depends on: ADR-0001 and ADR-0007 (versions), ADR-0006 (configuration layers)
- Memory fact: none yet
