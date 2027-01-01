# Measurement recipes

One command per metric. Each recipe names its denominator and what an empty or missing input
means. An empty input is `UNKNOWN`, never zero. Every recipe assumes a POSIX shell (Linux, macOS,
or Git Bash / WSL on Windows).

Set the variables once per session:

```bash
AGENTS="<agents-dir>"          # for example .claude/agents
PROJECT="<project-root>"       # for example .
NAMES="<names-file>"           # optional: one product name per line, no blank lines
DECISION_RE="<regex>"          # optional: the project's decision-code pattern, if it has one
```

Check the input before any recipe runs. If `$AGENTS` is missing or has no `*.md` files, stop:

```bash
test -d "$AGENTS" && find "$AGENTS" -type f -name '*.md' | wc -l
```

Expected: a number of 1 or more. Zero or a missing directory makes every role-level metric `UNKNOWN`.

## M1 — population (denominator for role-file metrics)

```bash
find "$AGENTS" -type f -name '*.md' | wc -l
```

## M2 — total lines (denominator for line-share metrics)

```bash
find "$AGENTS" -type f -name '*.md' -exec cat {} + | wc -l
```

## M3 — lint run and exit code

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" "$AGENTS" --json > /dev/null; echo "exit=$?"
```

Read the exit code as the SKILL describes: 0 clean, 1 violations, 2 could not measure. With 1,
`unmeasured` can hold something too: the findings are then partial. The `--json` output documents these top-level keys: `dirs`,
`agents`, `violations`, `unmeasured`, `counts`, `exit`. If the keys differ, stop and report the
mismatch.

Scope check. `agents` must hold as many entries as M1 counts:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" "$AGENTS" --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s);console.log('agents='+r.agents.length+' violations='+r.violations.length+' unmeasured='+r.unmeasured.length)})"
```

Expected: `agents` equals M1. A difference is a finding about the lint's input.

## M4 — dormant roles, by section marker

```bash
grep -rlF --include='*.md' '## Status: dormant' "$AGENTS" | wc -l
```

Counts files, not lines. Denominator: M1.

## M5 — dormant roles, by description prefix

```bash
grep -rlE --include='*.md' '^description: "?DORMANT until:' "$AGENTS" | wc -l
```

Denominator: M1.

## M6 — disagreement between the two dormancy markers

```bash
comm -3 \
  <(grep -rlF --include='*.md' '## Status: dormant' "$AGENTS" | sort) \
  <(grep -rlE --include='*.md' '^description: "?DORMANT until:' "$AGENTS" | sort) | wc -l
```

Expected: `0`. Each output line is a file that carries only one of the two markers. This needs bash
(process substitution). A non-zero count is a finding, and the files are listed by running the
same `comm` without `wc`.

## M7 — template sections, over the whole population

```bash
for h in '## Input contract' '## Output contract' '## Definition of Done'; do
  printf '%s: ' "$h"; grep -rlF --include='*.md' "$h" "$AGENTS" | wc -l
done
printf 'when-not section: '
grep -rliE --include='*.md' '^## .*(when not|not to use|does not cover)' "$AGENTS" | wc -l
```

Each count is a proportion of M1. Headings are matched as substrings, so a heading written
differently is missed. Say so when a count is low.

## M8 — frontmatter keys the loader discards

Only keys inside the frontmatter count. The same words in a body are prose.

```bash
find "$AGENTS" -type f -name '*.md' -print0 | xargs -0 awk '
  FNR == 1 { infm = 0 }
  FNR == 1 && /^---[[:space:]]*$/ { infm = 1; next }
  infm && /^---[[:space:]]*$/ { infm = 0 }
  infm && /^(permissionMode|mcpServers|hooks):/ { print FILENAME ":" FNR ": " $0 }
' | wc -l
```

Denominator: M1 (files). Any non-zero count is a finding. The loader ignores these keys on plugin
agents and warns on every load.

## M9 — tool grants

```bash
grep -rh --include='*.md' '^tools:' "$AGENTS" | sort | uniq -c | sort -rn
grep -rLE --include='*.md' '^tools:' "$AGENTS" | wc -l
```

The first command shows how many roles share each grant. The second counts roles with no `tools:`
line, which inherit every tool. Denominator: M1.

## M10 — model and effort declared

```bash
grep -rLE --include='*.md' '^model:' "$AGENTS" | wc -l
grep -rLE --include='*.md' '^effort:' "$AGENTS" | wc -l
```

Each count is files missing the key. Denominator: M1.

## M11 — share of lines in dormant roles

```bash
grep -rlF --include='*.md' '## Status: dormant' "$AGENTS" | xargs -r cat | wc -l
```

Share = this number divided by M2. Report it with the dormant file count (M4) and M1.

## M12 — text-rot floor

Count lines that match any of the proxy patterns. The result is a lower bound.

```bash
find "$AGENTS" -type f -name '*.md' -exec cat {} + \
  | grep -cE '[0-9]{4}-[0-9]{2}-[0-9]{2}|(^|[^A-Za-z])(docs?|scripts|src|lib)/[A-Za-z0-9_.-]+'
```

Denominator: M2.

Components, each counted on its own so the union can be broken down:

```bash
find "$AGENTS" -type f -name '*.md' -exec cat {} + | grep -cE '[0-9]{4}-[0-9]{2}-[0-9]{2}'
find "$AGENTS" -type f -name '*.md' -exec cat {} + | grep -cE '(^|[^A-Za-z])(docs?|scripts|src|lib)/[A-Za-z0-9_.-]+'
```

Decision codes, only when the operator supplies `DECISION_RE`:

```bash
if [ -n "$DECISION_RE" ]; then
  find "$AGENTS" -type f -name '*.md' -exec cat {} + | grep -cE "$DECISION_RE"
else
  echo "decision codes: NOT MEASURED (no DECISION_RE supplied)"
fi
```

Product names, only when the names file is non-empty:

```bash
if [ -s "$NAMES" ]; then
  find "$AGENTS" -type f -name '*.md' -exec cat {} + | grep -cFf "$NAMES"
else
  echo "product names: NOT MEASURED (no names file, or it is empty)"
fi
```

A blank line in the names file matches every line, so the file must contain none.

A pattern set is a proxy. Counts from one project are not comparable with another project's counts
unless the same patterns were used. Say which patterns were used in the report.

## M13 — copied totals (HYPOTHESIS only)

A total that appears in several documents goes stale when one copy is edited. Find the copies of
the population count from M1:

```bash
N=$(find "$AGENTS" -type f -name '*.md' | wc -l)
grep -rlwF "$N" "$PROJECT/docs" "$PROJECT/README.md" 2>/dev/null | wc -l
```

Small numbers match too much, so run this only when N has three or more digits. The result is a
HYPOTHESIS about copies, not a FACT about drift.

## M14 — rules with no runner

Search the places a check is normally wired into, excluding the agent files themselves, which only
mention the scripts in prose.

```bash
grep -rlE 'fleet-lint|review-due' \
  "$PROJECT/.github" "$PROJECT/.claude/settings.json" "$PROJECT/.claude/hooks" \
  "$PROJECT/package.json" "$PROJECT/Makefile" 2>/dev/null | wc -l
```

Zero is a FACT about the paths searched only. A runner may sit in a path not listed here, so the
report lists the paths.

## M15 — trace age

For a project that uses the action ledger:

```bash
grep -oE '"ts":"[^"]+"' "$PROJECT/.emberdoor/audit/actions.jsonl" 2>/dev/null | tail -n 1
```

Compare the timestamp with the current date. If the file is missing, the age is `UNKNOWN`. Do not
report it as zero.

The ledger records outward and irreversible actions only (see the action ledger hook). It does not
record launches. A recent ledger row shows that outward actions were recorded, and says nothing
about launches.

For a project that records the acting role in a commit trailer, the date of the newest commit that
carries the trailer, among the last 500 commits:

```bash
git -C "$PROJECT" log -n 500 --grep='^Role:' --format='%cI' | head -n 1
```

An empty output means no commit in the window carries the trailer. That is a FACT about the window
only. The trailer name `Role:` is an ASSUMPTION about the convention. Use it only when the project
states that convention, and say so in the report.

## What no recipe here measures

- Whether a role was launched. The lint reads files. Traces record only what they were written to
  record, and a trace that went silent cannot answer for the silent period.
- Whether two roles collide on the same file. A collision needs the write perimeters, and the lint
  does not read them. State it as `UNKNOWN`, or read the perimeters by hand and label that an
  OBSERVATION.
- Whether a role's output is correct.
