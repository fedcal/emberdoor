# 0012. Rename the product to Emberdoor and read both names

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** maintainer
- **Decision class:** one-way door (a public name, plugin ids and addresses cannot be withdrawn once installed)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** release 0.5.0, when the stubs, the old command and the old variables are removed

## Context

<!-- adr.v1: context -->

The maintainer decided on 2026-12-24 that the whole product, until now "Foundry", is called
"Emberdoor" before the public post of 12 January 2027, and then that every reference to the old name
goes, the project folder and the marketplace id included. Afterwards more people will have it
installed and every change of name costs more. The rename rewrites 1018 tracked files and moves 896
(second trial, 2026-12-24).

Projects outside this repository hold the old name too: in `enabledPlugins`, in permission rules, in
hook paths written by a local install, in the folder `.foundry/`, in environment variables. The gates
read some of those. A name changed on one side only can switch a gate off without a message.

Constraints treated as fixed (not decided here):

- The name, the repository `fedcal/emberdoor`, the command `emberdoor` with `foundry` valid until
  0.5.0, the application id `dev.federicocalo.emberdoor` and the site `emberdoor.federicocalo.dev`
  (maintainer, 2026-12-24).
- Permissions a person has granted stay the same after the rename (maintainer, 2026-12-24), and the
  command line never widens permissions by itself.
- Published contract schemas are never edited, `$id` included.
- The kernel has no runtime dependencies.
- Claude Code 2.1.358 is the version measured. Its marketplace file has a `renames` map for plugins
  and no documented way to rename a marketplace.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A project set up with 0.3.4 → takes the renamed release → gates that stop without a message: 0 | Security | 40 |
| D2 | A person with the plugins installed → updates → commands to type: at most 1, reinstalls: 0 | Compatibility | 25 |
| D3 | A new reader → follows the installation page and starts a project → places that show the old name: 0 | Interaction capability | 10 |
| D4 | A maintainer → merges one of the open branches after the rename → files in conflict caused by the rename: 0 | Maintainability | 15 |
| D5 | A defect found after publication → the rename is undone → time until the old names install again: at most 1 day | Reliability | 10 |

Performance efficiency, functional suitability, flexibility and safety were considered and have weight 0.

## Considered options

<!-- adr.v1: options[] -->

### Option A — Rename what people read, keep the ids that projects store

Plugins, command, MCP server, site, repository and text take the new name. The marketplace id, the
folder `.foundry/`, the variables and the gate ids stay.

- **Pros:** the lookup that decides whether a project is protected does not change / an install moves with one command
- **Cons:** the old name stays visible in `emberdoor-core@foundry` and in `.foundry/` / a second migration later, with more users
- **Cost:** build 4 to 6 person-days · run 0 EUR/month · **reverse in 12 months** 6 to 10 person-days

### Option B — Rename everything and read both names

The marketplace, the folder of new projects and the variables take the new name too. One module,
`lib/names.mjs`, holds both names. A project with the old folder goes on in it; when both folders
exist, both are read and the strictest value of each setting applies; both are protected for good.
Nothing of the user's is moved: a command previews, and writes only when a person asks.

- **Pros:** one name for a new user / no second migration / every other occurrence of the old name can be counted as an error
- **Cons:** changes the functions that decide whether gates are on, in the same release as 896 moved files / a colleague on the old version does not see a folder with the new name / two folder names to protect for good
- **Cost:** build 10 to 15 person-days · run 0 EUR/month · **reverse in 12 months** 15 or more person-days

### Option C — Keep "Foundry" for the framework

Only the application is called Emberdoor, "the app of Foundry". Nothing existing changes.

- **Pros:** no risk for any existing project / no migration
- **Cons:** two names for one product in the post / excluded by the maintainer's decision, scored all the same
- **Cost:** build 0 · run 0 EUR/month · reverse 0

## Scoring

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 40 | 4 | 4 | 5 |
| D2 | 25 | 4 | 4 | 5 |
| D3 | 10 | 1 | 4 | 0 |
| D4 | 15 | 4 | 3 | 5 |
| D5 | 10 | 3 | 2 | 5 |
| **Weighted total** | **100** | **360** | **365** | **450** |

Evidence:

- C, D1, D2, D4, D5: nothing changes.
- D1/A, D1/B: hook for old rules, stubs and folder rules, with tests in
  `plugins/foundry-core/test/state-folders.test.mjs`, `names.test.mjs`, `migrate-safety.test.mjs` and
  `switchboard-names.test.mjs`; full suite on the renamed tree 4742 of 4742; 18 rules broken on purpose
  before the rename, all caught.
- D2: trial on Claude Code 2.1.358 with a throwaway home and a marketplace added from a folder.
  `claude plugin marketplace update foundry` brought both plugins and left the hooks running once. Not
  tried: GitHub as the source, automatic updates.
- D3/B: `node scripts/rename/rename.mjs --check` on the renamed tree. The upgrade page and the
  changelog hold the old name; the installation page and a new project do not.
- D4/A: three open branches renamed by the script and merged with a renamed `main`, 0 conflicts. D4/B
  is lower because the reading side touches files that open branches also change.

**Sensitivity:** C has the highest total, so the choice between C and a rename is one of values and not
of technique: the maintainer made it, for a single public name. A and B are within 2%, a tie. Moving
the top weight to compatibility leaves them where they are (A 360, B 365), and taking one point from
every score of 3, which has no evidence, gives A 350 and B 350. On a tie the rule would pick the option
cheaper to undo, which is A. The maintainer chose B, knowing it, because every later day makes the
second migration of A dearer.

## Decision outcome

<!-- adr.v1: decision -->

We will rename everything, and read both names from one module (Option B): a new user meets one name,
and an existing project goes on working in the folder, with the rules and with the permissions it has.

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- One command moves an existing install to the new plugin names, with 0 reinstalls (D2).
- A new project and the installation page hold the old name in 0 places (D3).
- The old name has one home in the code, so a check in CI can refuse every other occurrence.

**Negative**

- We accept reliability at 15 or more person-days to reverse in exchange for interaction capability at 0 old names for a new user.
- Both folder names stay protected for good, and the stubs, the old command and the old variables are carried until 0.5.0.
- Links to the earlier site stop working; the maintainer chose to let them drop.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A project ends up with two folders and one is looser | `doctor` names both folders | every folder votes and the strictest wins; an override counts only when all have it | maintainer |
| A colleague on 0.3.4 opens a project that has only the new folder: no gates | `doctor` on the old version finds no configuration | 0.3.5 never moves or copies the folder; the upgrade page says not to rename it | maintainer |
| A deny or ask rule on an old MCP tool stops applying in Claude Code (measured) | session-start line that counts old rules | our hook applies old rules to the new names; `migrate` adds equal ones | maintainer |
| A copied allow goes past a deny that has no equivalent | the preview says which copy is held back and why | the copy is held back; only a person applies it | maintainer |
| A local install holds the path of a hook that moved (measured) | hook error at every call; `doctor` | stubs at the old paths | maintainer |
| The DNS record points at GitHub before the repository claims the domain, and somebody else publishes there | the address shows a page that is not ours | domain verified in the account, then set in the Pages settings, and only then the DNS record | maintainer |
| Somebody creates a repository with the old name and GitHub's redirects end | `git ls-remote` on the old address fails | never reuse the name | maintainer |

## Fitness function

```bash
node scripts/rename/rename.mjs --check
```

To be added, in the rename release, to the job "Assets conform to AUTHORING.md" in
`.github/workflows/validate.yml`. Failure means: a file has the old name where the map does not allow
it; write the new name, or add a rule with its reason to `scripts/rename/map.json`.

## Implementation notes

- Affected components: every plugin, `scripts/`, `site/`, `.github/`, the application.
- Rollout: the runbook `rename-the-product`. Script-only commit, then generated files, then stubs, each on its own; merge commits, never squash.
- Exit path if we are wrong: publish the old names again as a new version with the map reversed. A published tag is never moved. Projects started with the new folder need the reading side to stay.

## Related

- Depends on: ADR-0001 and ADR-0007 (versions), ADR-0006 (configuration layers)
- Memory fact: none yet
