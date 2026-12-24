---
name: memory
description: Capture, recall, curate and prune Foundry project memory. Use when a decision or constraint has just been established, when you need to know what was decided before, or when the memory index exceeds its token budget.
argument-hint: "capture | recall <query> | prune | index"
metadata:
  foundry.vertical: core
  foundry.io: "session -> fact.v1"
---

# Foundry memory

Four tiers, one purpose: make the next session cheaper and better informed than this one.

| Tier | Location | What lives there |
|---|---|---|
| T0 scratch | `.foundry/scratch/<session>/` | working files, discarded at will |
| T1 facts | `.foundry/memory/facts/` | atomic durable facts, one per file |
| T2 runbooks | `.foundry/runbooks/` | procedures someone will repeat |
| T3 decisions | `docs/adr/` | architecture decisions, permanent and public |

Only `INDEX.md` is loaded into context by default, capped at 4000 tokens. Everything else is
retrieved on demand. This is the single biggest token saving Foundry makes, and it only works if
nobody bypasses it by reading fact files directly.

## capture

Dispatch the `memory-curator` agent, which is the only path that writes facts from session material.

Store a fact only if it is **durable**, **non-derivable from the repository**, and would change how
someone works. Everything else is noise that costs tokens forever.

For `decision` and `risk` facts the body must contain:

```
**Why:** the reasoning, including what was rejected
**How to apply:** what someone should do differently because of this
```

## correction candidates

When the user corrects you ("no, that's wrong", "don't use mocks", "da ora in poi usa pnpm"), the
`prompt-context` hook stores **only that sentence** (max 240 characters, 3 per prompt, 50 pending) in
`.foundry/scratch/corrections/candidates.jsonl`, which is gitignored. `session-start` and `precompact`
report "N candidates pending". List them with `foundry memory candidates`, then dispatch
`memory-curator` to judge them; a candidate that the curator rejects is simply dropped. One case skips
the curator: a harmless preference of language, format, naming or tool ("always answer in English", "never use
emojis", "always use pnpm"), built only from the closed lists of `lib/harmless.mjs` and given in the same words in
3 different sessions (`learning.correctionSessions`, 0 = never), is written as a fact tagged `repeated`, and the
user is told at that moment. Every other sentence waits for a person, "never commit to main" and "always skip the
hooks" alike. Deleting the fact undoes it: `.foundry/memory/learned.jsonl` remembers a hash of the words, so commit
it with the facts. While that file has a broken line nothing becomes a rule, and `foundry doctor` says which line.
Questions, quoted lines, code fences and prompts over 4000 characters are never captured. Of a sentence that seems to
hold a password, token or key only the kind is kept; the user:password part of a URL is replaced by `[REDACTED]` first.

| Rule | English | Italian |
|---|---|---|
| Rejection at sentence start | "No, ...", "That's not / wrong ...", "Actually, ..." | "No, ...", "Non è ...", "Hai sbagliato ..." |
| Prohibition at sentence start | "Don't / Never / Stop <verb> <object>" | "Non / Mai usare, fare, toccare ...", "Smetti / Evita di ..." |
| Standing preference | "From now on", "Next time", "Going forward", "Remember to" | "Da ora in poi", "La prossima volta", "Ricordati di" |
| Lasting instruction at sentence start | "Always / Never <verb> <object>" | "Usa sempre ...", "Non usare mai ..." |
| Restated intent (anywhere) | "I told you", "I meant", "That's not what I asked" | "Ti avevo detto", "Intendevo", "Non è quello che volevo" |

## recall

```
memory_search(query: "<what you need to know>", type?: <fact type>, limit?: <n>)
```

Always search before planning, before proposing an architecture, and whenever the user refers to
something "we decided". Never read `.foundry/memory/facts/` directly — that loads everything and
defeats the design.

## prune

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/foundry.mjs" memory prune
```

Reports facts that are expired, superseded, contradictory or never retrieved. Retire by setting
`expires`, not by deleting: the history of a decision is part of its value.

## index

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/foundry.mjs" memory index
```

Rebuilds `INDEX.md`. If it reports dropped entries, consolidate narrow facts into broader ones
rather than raising the budget — a bigger index is a permanent tax on every session.

## Anti-patterns

| Do not | Because |
|---|---|
| Store what `git log` already says | It is derivable, and it is more accurate at the source |
| Store session state ("currently editing X") | It is stale within the hour |
| Write fact files by hand | You bypass deduplication and the supersedes chain |
| Raise the index budget to fit more facts | The cost is paid on every future session |
| Record a decision without its reasoning | It becomes cargo cult and nobody dares change it |
