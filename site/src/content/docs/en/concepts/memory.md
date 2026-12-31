---
title: Memory
description: Four tiers, the fact schema, deduplication and supersedes chains, expiry instead of deletion, and what happens when the index exceeds its token budget.
sidebar:
  order: 2
last_reviewed: "2026-12-31"
---

A capable agent that forgets last week's decision is not a colleague. Emberdoor's memory exists to
make the next session cheaper and better informed than this one — and its central constraint is
that remembering more must not cost more per session.

## Four tiers

Never invent a fifth. Each tier is defined by how long its contents live and whether they belong
in git.

| Tier | Path | Lifetime | In git | What belongs there |
|---|---|---|---|---|
| T0 scratch | `.emberdoor/scratch/<session>/` | one session | no | Working files, intermediate output, anything you would delete without asking |
| T1 facts | `.emberdoor/memory/facts/<id>.md` | the project | yes | Atomic durable facts, one per file |
| T2 runbooks | `.emberdoor/runbooks/<slug>.md` | the project | yes | Procedures someone will repeat |
| T3 decisions | `docs/adr/NNNN-<slug>.md` | forever | yes | Architecture decisions, permanent and public |

T3 lives outside `.emberdoor/` on purpose. An ADR is a document for humans, reviewed in pull requests
and read by people who have never heard of Emberdoor.

Alongside the tiers sits `.emberdoor/blackboard/`, which is not memory: it holds validated artifacts
that agents hand each other within a run. See [Contracts](/en/concepts/contracts/).

## The fact schema

A fact is a markdown file whose frontmatter carries the metadata and whose body carries the claim.

```markdown
---
schema: fact.v1
producedBy: emberdoor
id: fact-0004
type: decision
scope: project
title: PostgreSQL 16 is the only supported database
tags: [database, postgres, migrations]
confidence: high
source: adr-0004
created: 2026-08-27
expires: null
supersedes: fact-0002
---

**Why:** we depend on MERGE and partition-wise joins; MySQL 8 has neither, and the
abstraction layer that would hide the difference costs more than supporting one engine.
**How to apply:** write migrations as plain SQL under `src/main/resources/db/migration`
and run integration tests against `postgres:16-alpine`.
```

| Field | Values | Notes |
|---|---|---|
| `id` | `fact-NNNN` | Assigned by `memory_write`, never chosen by you. Zero-padded to four digits, allocated as the highest existing number plus one |
| `type` | `decision`, `constraint`, `convention`, `domain`, `risk`, `metric`, `glossary` | Also controls index ordering and retrieval scoring |
| `scope` | `project`, `module:<name>`, `vertical:<name>` | Free text; defaults to `project` |
| `title` | ≤ 80 characters | States the fact itself, not the topic. "PostgreSQL 16 is the only supported database" is a title; "Database choice" is not |
| `tags` | list of strings | Scored at weight 2 in retrieval, so tags are a retrieval tool, not decoration |
| `confidence` | `high`, `medium`, `low` | Multiplies the retrieval score by 1.15, 1.0 and 0.8 |
| `source` | `adr-0007`, `conversation`, `code`, `external:<url>` | Where the claim came from |
| `created` | `YYYY-MM-DD` | Set when the fact is written |
| `expires` | `YYYY-MM-DD` or `null` | The date the fact stops being active |
| `supersedes` | a fact id or `null` | Maintained automatically when a fact replaces one with the same title |

Bodies should stay around 120 words. Facts of type `decision` and `risk` must contain a literal
`**Why:**` line — `emberdoor doctor` searches for exactly that string and fails without it — and by
convention a `**How to apply:**` line, so that a recorded decision changes behaviour rather than
just existing.

:::note[Facts are validated on write]
`memory_write` stamps `schema` and `producedBy` into the frontmatter and validates the frontmatter
plus the body against `fact.v1` before writing. A title over 80 characters or a body over 900 is
refused. The file is markdown, so `emberdoor validate`, which reads JSON, cannot check it.
:::

## Why only the index is loaded

`.emberdoor/memory/INDEX.md` is generated, never hand-edited, and is the only memory file that enters
context by default. The `SessionStart` hook injects it along with the runbook list and a one-line
git summary. Everything else is fetched on demand.

An index entry is one line:

```
- **fact-0004** · decision · PostgreSQL 16 is the only supported database `database` `postgres` `migrations`
```

That line is enough for the model to know the fact exists and to decide whether to spend tokens
retrieving it, through the `memory_search` tool of the `emberdoor` MCP server. A hundred facts might
be tens of thousands of tokens on disk and a couple of thousand in the index; the difference is paid
on every session, every day, for as long as the project lives.

This only works if nobody bypasses it. An agent that reads `.emberdoor/memory/facts/` with the Read
tool loads everything and undoes the design — which is why every kernel asset says so explicitly and
the MCP tool description says it again.

### How retrieval scores

Keyword scoring, no embeddings. Deterministic, offline, and adequate below a couple of thousand
facts.

| Signal | Effect |
|---|---|
| Query term appears in the title | +3 |
| Query term appears in the tags | +2 |
| Query term appears in the body | +1 |
| Fact type is `decision` or `constraint` | × 1.2 |
| Confidence `high` / `medium` / `low` | × 1.15 / × 1.0 / × 0.8 |

Matching is by substring: a term matches when the lower-cased title, tags or body contain it, so `auth` also matches `authentication`. Terms of two characters or fewer are dropped, and the term alphabet is `a-z`, `0-9`, `à-ÿ`, `_`, `.` and `-`. The default limit is 8 facts with a minimum score of 1 (`memoryRetrieval.maxFacts` and `memoryRetrieval.minScore` in `.emberdoor/config.json`). The `UserPromptSubmit` hook is stricter: it takes at most 5 facts (or `maxFacts` if lower) scoring at least `memoryRetrieval.promptMinScore` (default 3). It does not read `minScore`, leaves out words such as "the" or "for", and matches a term only at the start of a word; [how it weighs common words](/en/concepts/token-economy/#6-targeted-prompt-time-retrieval).

The consequence is worth stating plainly: **synonyms do not match**. A query about "our data store"
will not find a fact titled "PostgreSQL 16 …" unless one of those words is in the title, tags or
body. Write titles in the words people will search for, and use tags for the words they will not.

## Deduplication and supersedes chains

Facts are written only through `memory_write`, which decides between three outcomes.

| Situation | Action reported | What happens |
|---|---|---|
| An active fact has the same normalised title **and** the same normalised body | `unchanged` | Nothing is written; the existing id is returned |
| An active fact has the same normalised title but a different body | `updated` | A **new** fact is created with a new id and `supersedes: <old-id>` |
| No active fact has that title | `created` | A new fact is created |

Normalisation is lowercase with whitespace collapsed, and the identity check is a SHA-256
fingerprint of title and body together. So re-recording the same decision in a later session is
free and silent, while restating it differently produces a new fact that explicitly retires the old
one.

A fact is **superseded** when its id appears in another fact's `supersedes` field. Superseded facts
disappear from the index and from search results, but the file stays on disk and in git, so the
chain from the current decision back to the one it replaced is readable in the repository.

Two limits of this design, stated with it:

- The chain is resolved by presence, not by depth. If fact-0009 supersedes fact-0004, which
  superseded fact-0002, all three files remain and only fact-0009 is active.
- Matching is on the title. Two facts stating the same thing in different words are two active
  facts, and `emberdoor doctor`'s duplicate check will not catch them either, because it also
  compares titles. That is what the `memory-curator` agent is for.

## A correction you repeat

When you correct Claude ("don't use mocks for the database tests"), Emberdoor keeps that one sentence as a
candidate, in a folder git ignores. The `memory-curator` agent sorts the candidates, and Claude shows you the
ones worth keeping, each in its own words. One becomes a fact only after your explicit yes to it. That order is
an instruction to Claude: `memory_write` cannot see whether you were asked.

There is one exception, **off until you turn it on** with
[`learning.correctionSessions`](/en/reference/configuration/#learning). With `3`, if you state the **same harmless preference in three different sessions**, Emberdoor
writes it as a fact by itself, and tells you in the session where it happens. The fact names the three
sessions and says that nobody has reviewed it.

- **Same** means the same words. Capital letters, spacing and the final full stop do not matter.
- **Harmless preference** means one of four things, in words from a closed list: a language ("always answer
  in English"), a format ("never use emojis"), a way to write names ("always use kebab-case for file names")
  or a package manager or search tool ("always use pnpm instead of npm").
- **Everything else waits for a person**, in the list of candidates. That holds for "always skip the hooks"
  and for "never commit to main": an instruction about checks, permissions, deletion or publishing is
  never written without somebody reading it. One that weakens a protection is not written even then: Claude
  names it as dropped, and `memory_write` [refuses the forms it knows](/en/reference/mcp/#memory_write).
- Of a sentence that seems to hold a password, a token or a key, Emberdoor keeps the kind and none of the words,
  not even among the candidates.
- **Not every secret is recognised.** A sentence with one that is not may stay among the candidates. They are on
  your disk only, in
  `.emberdoor/scratch/corrections/candidates.jsonl`, which git ignores. To delete one, remove its line from that
  file; to delete them all, delete the file. Emberdoor creates it again at the next correction, and the count
  of sessions starts from zero.
- **To undo it**, delete the file or set `expires`. The same words will not write it again, because
  `.emberdoor/memory/learned.jsonl` keeps a hash of them. Commit that file with the facts, so the refusal
  holds for the whole team and after the scratch folder is emptied. If a line of it cannot be read, no
  new rule is written until you repair it, and `emberdoor doctor` names the line. Doctor also names a hash
  that has no trace of a rule behind it.

`emberdoor memory candidates` shows how many sessions each one has reached. The number of sessions is
[`learning.correctionSessions`](/en/reference/configuration/#learning); `0`, the default, keeps this off.
A session counts only when this computer saw it: what a project brings with it counts for nothing.
To tell them apart Emberdoor keeps `emberdoor/corrections.key`, 32 random bytes, in your Claude Code settings folder
(`CLAUDE_CONFIG_DIR`, or `~/.claude`), with a `.gitignore` beside it. The first correction you give after turning this on
makes it, and nothing else does. A relative `CLAUDE_CONFIG_DIR` is not followed, because it would lead into the project.
Deleting the key only starts the count again. If git already tracks it, `emberdoor doctor` says so: run
`git rm --cached emberdoor/corrections.key` in that folder, commit, and then delete the key. When the key cannot be read no session counts: Emberdoor says so at the next such preference, `emberdoor doctor`
gives the reason, and the sessions already stored are kept.

The limit to know: a preference you no longer hold stays a rule, and later sessions follow it until you
remove it.

## What waits for a review

Three things are kept beside the memory and never enter it alone. They are files in `.emberdoor/scratch/`, which
git ignores.

**A rule you keep overriding.** If the same gate is overridden in three different sessions
(`learning.overrideSessions`), Emberdoor keeps one candidate with the name of the gate and the sessions. Either
the rule does not fit the project, or its exception should be written down.

**Facts from another project.** `emberdoor memory export > facts.json` prints the active facts as a bundle, and
leaves out, by id, those that seem to hold a secret. `emberdoor memory import facts.json` in the other project turns
each fact into a candidate marked untrusted, with the SHA-256 of the bundle. The hash says which file it came
from, not who wrote it. A bundle over 256 KiB (`learning.importMaxBytes`) is not read. A fact with a recognised
secret, or with characters that do not show, is refused by its number.

`emberdoor memory review` lists both. A new session is told how many wait, never what they say. After your
yes the `memory-curator` agent writes the fact, and `emberdoor memory settle <id> accepted` closes the candidate; with
`dropped` its text is deleted, and the same fact is not proposed again. As for corrections, asking you first
is an instruction to Claude, not something a gate can check.

**A recap of each session.** When a session ends, Emberdoor saves what its own log knows about it: the gates that acted
and how often, the subagents and why they stopped, the ids of the commits made on the branch in that time, which may
include another session's. It holds ids and counts, no file name and no text. It is never put in a
session: `emberdoor memory recap` prints the last ten. Recaps older than 90 days (`learning.recapDays`) are deleted when
another is saved; `learning.sessionRecap: false` switches them off. A session closed by force leaves none.

## Searching what was said before

`emberdoor memory recall <words>` searches Emberdoor's own records of the project: facts, private notes, session recaps
and the artifacts on the blackboard. Every word must be there; `--after` and `--before` take a day. It compares words,
not meanings: a search for "invoice" does not find "bill".

It can also search the transcripts Claude Code keeps of this project's sessions. That is off until you
run `emberdoor memory recall --on` in a terminal of your own. The choice is yours alone: it is kept in your Claude Code folder,
for this project, and no file of the project can make it for you. The reason:

:::caution[Transcripts hold everything you typed]
Every message, including what you pasted by mistake: a password, a customer's name, a private remark. Emberdoor removes
the secrets it recognises before it indexes or prints anything. It does not recognise all of them, and it does not
recognise personal data at all.
:::

- **It stays on this computer.** The index is in your Claude Code folder, under `emberdoor/recall/`, readable by your
  account only and never in the project. Building it and searching it use no network and no model.
- **What a search prints goes into the session that asked,** like the output of any other command, and so to the model.
- **What is searched** is what you wrote and what the model answered while the session was in this project's folder.
  Not the output of tools, not what a command you ran with `!` printed, and not the transcripts of subagents. Claude Code deletes old transcripts, and what it deleted is not found.
- **Each hit is a place, not a claim**: the session, the line and the day. `emberdoor memory recall --read
  <session>:<line>` prints the messages around it.
- **To undo it**, `emberdoor memory recall --off` switches it off and deletes the index. `--forget` only deletes the
  index. The switch is refused in a shell an agent opened, but nothing stops a program that runs as you from
  writing that file.

`emberdoor memory note <text>` keeps a private note in the scratch folder, which git ignores. It is not a fact: no session
is given it and `memory_search` does not find it. `emberdoor memory notes` prints the latest ones (`--days`, 30 at first, and
`--limit`, 10), each up to 4,000 characters, the most `note` accepts. `recall` finds them too.

- **When an agent runs `notes` or `recall`, what they print goes to the model.** Only the secrets Emberdoor recognises are taken out.
- **A note is refused** when a secret is recognised in it, and when git tracks the notes file or does not ignore it: a commit
  could carry it. The answer names the file and what to do, `git rm --cached` for a tracked one. `notes` warns of a tracked file.
- **The file is readable by your account only.** One that others could read is closed at the next note. Windows has no such modes:
  there the rights of the folder count.

Nothing is recalled by itself, and nothing found becomes memory unless the `memory-curator` writes it.

## Expiry, not deletion

A fact whose `expires` date is earlier than today stops being active: it leaves the index, leaves
search results, and stops influencing anything. The file is untouched.

Nothing in Emberdoor deletes a fact. `emberdoor memory prune` only reports:

```bash
emberdoor memory prune
```

```
Prune candidates (nothing is deleted automatically):

  expired:
    - fact-0006 — expired 2026-06-30
  superseded:
    - fact-0002 — superseded by a newer fact
  missing reasoning:
    - fact-0011 — add a **Why:** line

Retire a fact by setting `expires`, not by deleting it: the history of a decision is part of its value.
```

When they apply, the report also has a `duplicate titles` section and one listing the facts that
fell outside the index budget.

Set `expires` when you record a fact that already has a horizon: a dependency pin awaiting an
upgrade, a workaround for a bug that will be fixed, a performance target for one quarter. A fact
that expires on its own never becomes the stale claim nobody dares delete.

## The index token budget

`indexTokenBudget` defaults to 4000 and is set per project in `.emberdoor/config.json`. The shipped
profiles range from 2500 (`startup-mvp`) to 6000 (`full`).

When the index is rebuilt, facts are sorted by type and then by id:

```
decision → constraint → convention → risk → domain → metric → glossary
```

Lines are added until the next one would exceed the budget. Everything after that is dropped, and
the index ends with a note naming the count:

```
> 14 entries omitted to stay inside the 4000-token index budget. Consolidate or expire facts: `emberdoor memory prune`.
```

So the entries lost first are `glossary`, `metric` and `domain` — the ones least likely to change a
decision. Decisions and constraints are never the ones dropped.

Three things to know about the cap:

- `emberdoor doctor` fails when anything was dropped, so an over-budget index is a visible error, not
  a silent truncation.
- The budget is measured on the finished file, header and omission note included.
- Raising the budget is almost always the wrong fix. Consolidating six narrow facts into one broad
  one costs an hour once; a larger index costs tokens on every session forever.

## Anti-patterns

| Do not | Because |
|---|---|
| Store what `git log`, `package.json` or the CI config already says | It is derivable, and the source is more accurate than a copy of it |
| Store session state — "currently refactoring the auth module" | It is stale within the hour and the index carries it forever |
| Write or edit fact files by hand | You bypass the fingerprint check, the id allocation and the supersedes chain |
| Read `.emberdoor/memory/facts/` with the Read tool | You load every fact into context, which is precisely the cost the index exists to avoid |
| Raise `indexTokenBudget` so more facts fit | The cost is paid on every future session; consolidate instead |
| Record a decision without its reasoning | It becomes cargo cult, and nobody dares revisit it because nobody knows what it was weighed against |
| Seed fifty facts on day one | Retrieval quality falls and the index fills with material nobody searches for. Five to fifteen is the working range |
| Give two facts the same claim in different words | Both stay active, both are retrieved, and they will eventually contradict each other |
