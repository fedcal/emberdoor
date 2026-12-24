# The tax plugin, first slice, waiting for its name

**Status: waiting for the maintainer.** D99 gives tax a plugin of its own, Q150 asks its name, and the roadmap
(section 3.3) says that no plugin is created before it has one, because a name never changes. So these files are
finished and tested here, and are not a plugin yet. This branch is not meant to reach `main` as it is.

When the name is known, `NAME` being the full name:

```bash
mkdir -p plugins/$NAME/.claude-plugin
git mv docs/proposals/tax-plugin/registers docs/proposals/tax-plugin/skills docs/proposals/tax-plugin/test plugins/$NAME/
git rm docs/proposals/tax-plugin/README.md
```

Then write `plugins/$NAME/.claude-plugin/plugin.json` and follow the runbook `author-new-plugin` from step 3
(`foundry-deals` was added the same way). In `SKILL.md`, replace `TAX-PLUGIN` with the name. The page in English and
Italian is written with the name, because the name is its title and address.

| File | What it is |
|---|---|
| `registers/tax-positions.json` | the position register (REQ-CONS-FIN-023, criterion 5) |
| `skills/prepare-tax-questions/SKILL.md` | fills it, and puts tax dates on the one calendar, `obligations` in `foundry-business` |
| `test/tax-registers.test.mjs` | `node --test docs/proposals/tax-plugin/test/tax-registers.test.mjs` |

Not covered yet: the warning window (criterion 3: the register engine reports what is late, not what is near) and a
country with no tax pack (criterion 4: no tax pack exists; the skill says so in words, no check does).
