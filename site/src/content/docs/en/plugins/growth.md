---
title: emberdoor-growth
description: "Everything around the project rather than inside it: positioning, launch, audience, fundraising narrative, personal reputation and finding collaborators."
sidebar:
  order: 7.5
last_reviewed: "2026-12-08"
---

Building the thing is the part Emberdoor already covered. `emberdoor-growth` covers the rest: deciding
who the project is for and what it claims, launching it without pretending, holding an audience,
asking for money from the right kind of funder, being findable by the people who matter, and
finding the people to work with.

It is the vertical most tempted to fabricate, so it is the one held tightest. No agent here may
assert a platform's current rules, a follower threshold, a fund's cheque size, an accelerator's
deadline, a conversion benchmark or a "best time to post" — all of it goes stale and none of it is
verifiable from your repository. Every such fact is fetched at runtime from its own source and
stamped with the date it was checked, or it does not appear.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-growth@emberdoor
/plugin enable emberdoor-growth@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- A landing page shows numbers, quotations, logos or ratings and nobody can say where each comes from ([how-to](/en/how-to/check-a-page/)).
- The project works and nobody knows it exists.
- Your description of it could describe three other projects, and no two people on the team answer
  "who is this for" the same way.
- A launch date is being discussed and nobody has written down what would count as it going well.
- You are about to approach a funder, or a grant call is open, and the deck has never been
  stress-tested by anyone willing to say no.
- Your best work is invisible, under NDA, or inside a private repository — and you need to be
  credible anyway.
- The project has outgrown one person.

## When not to use it

- It does not write your financial model. Projections, unit economics, break-even, NPV/IRR and TCO
  belong to `emberdoor-economics`. Growth writes the argument; economics writes the numbers.
- It does not do grant administration — eligibility forms, budget tables, timesheets, milestone
  reporting. That is `emberdoor-economics:funding-analyst`. Growth does the targeting and the
  narrative.
- It does not run the contributor funnel inside an open source repository, write CONTRIBUTING or
  triage issues. That is `emberdoor-oss`. Growth brings people to the project; `emberdoor-oss` runs
  what happens once they arrive.
- It does not give legal advice. Marketing consent, GDPR for a contact list, advertising-claims
  law, endorsement disclosure, contracts and IP assignment all go to `emberdoor-legal`.
- It will not help you fake anything. Invented testimonials, logos of non-users, uncounted user
  counts, manufactured scarcity and scraped contact lists are refused by name, not rewritten into
  something more palatable.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `audience-builder` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `collaborator-scout` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `fundraising-strategist` | `opus` | `high` | 70 | all tools | memory: project |
| `launch-strategist` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `personal-brand-strategist` | `sonnet` | `medium` | 80 | all tools | memory: project |
| `positioning-strategist` | `sonnet` | `medium` | 60 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `audience-builder` | Use when a project needs recurring attention over months, when a publishing schedule was set and then missed, when someone proposes a daily posting cadence, or when nobody can say which metric would prove the publishing is working. Do not use for a multi-channel marketing budget (marketing-planner), sorting site-check findings (search-analyst), launch timing, positioning, the in-repository contributor funnel, or the legal specifics of consent. | `plan.v1` → `.emberdoor/blackboard/<wave>/audience-builder.json` |
| `collaborator-scout` | Use when a project needs a co-founder, co-maintainer, co-author, contractor or research partner, when a collaboration is stalling on unstated expectations, or when someone is about to send outreach. Do not use for the contributor funnel inside a repository, for a project's governance model, for contracts or IP assignment, or for compensation modelling. | `plan.v1` → `.emberdoor/blackboard/<wave>/collaborator-scout.json` |
| `fundraising-strategist` | Use when someone asks whether to raise, how much, from whom, what to put in a deck or data room, how to reach investors, or why a round is not converting. Never names a fund, cheque size, valuation or deadline from memory. Do not use to build the financial model, to run grant administration, or to rule on securities, solicitation or data-protection law. | `review.v1` → `.emberdoor/blackboard/<wave>/fundraising-strategist.json` |
| `launch-strategist` | Use when a project, release, paper, product or side project is about to be shown to people outside the team, or when a previous launch landed flat and the cause is disputed. Do not use to write the positioning, to produce revenue or cost projections, or to run the contributor funnel inside the repository. | `plan.v1` → `.emberdoor/blackboard/<wave>/launch-strategist.json` |
| `personal-brand-strategist` | Use when someone needs to be taken seriously by employers, collaborators, funders or conference committees, when a profile or portfolio no longer matches the work, before applying or submitting a talk, or when self-promotion feels dishonest and the honest version needs writing. Do not use to position a project rather than a person, to write the CV or bio prose itself, to build a contact list or send outreach, or to make a claim survive scrutiny that the evidence does not support. | `review.v1` → `.emberdoor/blackboard/<wave>/personal-brand-strategist.json` |
| `positioning-strategist` | Use before a landing page, a launch plan, a README rewrite, a pitch deck or a funding narrative is written, when two people on the project describe it differently, or when the current description would be equally true of three competitors. Do not use to write the copy itself, to pick channels, or to produce financial projections. | `adr.v1` → `.emberdoor/blackboard/<wave>/positioning-strategist.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `audit-personal-brand` | `/emberdoor-growth:audit-personal-brand [--for hiring\|clients\|collaborators\|speaking]` | `/emberdoor-growth:audit-personal-brand --for speaking` |
| `build-audience` | `/emberdoor-growth:build-audience [--hours-per-week N] [--horizon 12w] [--no-list]` | `/emberdoor-growth:build-audience --hours-per-week 4 --horizon 12w` |
| `check-claim-sources` | `/emberdoor-growth:check-claim-sources <file or folder> [--sources claims.json]` | `/emberdoor-growth:check-claim-sources dist --sources claims.json` |
| `find-collaborators` | `/emberdoor-growth:find-collaborators [--gap skill\|capacity\|credibility\|access] [--trial]` | `/emberdoor-growth:find-collaborators --gap capacity --trial` |
| `map-competitors` | `/emberdoor-growth:map-competitors [register file]` | `/emberdoor-growth:map-competitors marketing/competitors.json` |
| `plan-launch` | `/emberdoor-growth:plan-launch [--date YYYY-MM-DD] [--channel <name>,<name>]` | `/emberdoor-growth:plan-launch --date 2027-02-10 --channel hackernews,devto` |
| `position-project` | `/emberdoor-growth:position-project [--against <alternative>] [--audience <segment>]` | `/emberdoor-growth:position-project --against "a shell script" --audience "solo maintainers"` |
| `prepare-fundraise` | `/emberdoor-growth:prepare-fundraise [--type grant\|angel\|vc\|sponsorship\|bootstrap]` | `/emberdoor-growth:prepare-fundraise --type grant` |

| Skill | Use it when | Input → output |
|---|---|---|
| `audit-personal-brand` | Use before a job search, a funding round, a CFP submission or a collaboration approach, when what a stranger finds no longer matches what you can do, or when your best work is invisible. Produces docs/growth/personal-brand.md. | requirement.v1 -> review.v1 + docs/growth/personal-brand.md |
| `build-audience` | Use when a project has shipped and nobody knows it exists, when publishing started and then stopped, when someone asks what to write about, or when nobody can say which number would prove the publishing is working. Produces docs/growth/audience-plan.md and plan.v1. | adr.v1 (positioning) -> plan.v1 + docs/growth/audience-plan.md |
| `check-claim-sources` | Use before a landing page is published, when a page or template was filled with sample figures or testimonials, or when asked whether the site invents numbers or reviews. Not for judging whether a claim is true, legal advice or outbound text as it is written (the guard-claims hook). | built page or sources + claims.json -> unsourced claims with their place + empty slots for the owner |
| `find-collaborators` | Use when a project has outgrown one person, when a needed skill is missing, when looking for a co-founder, co-maintainer, co-author or research partner, before sending any outreach, or when a previous collaboration ended badly and the next one must not. Produces docs/growth/collaborators.md. Refuses scraped lists and mass identical messages, and hands contracts, IP assignment and employment classification to emberdoor-legal. | requirement.v1 -> plan.v1 + docs/growth/collaborators.md |
| `map-competitors` | Use when a team asks how it compares, before a comparison page, a deck or a positioning decision. Not for choosing what to claim (position-project), for researching a domain, or for watching the pages already recorded (competitor-watch in position-project). | rubric + cited public evidence -> marketing/competitors.json -> landscape report -> positioning-strategist |
| `plan-launch` | Use when a launch date is being discussed, before anything is announced publicly, after a previous launch landed flat, or when someone asks where to post this. Produces docs/growth/launch-plan.md and plan.v1. Concludes "not ready, postpone" when the gate is red. | adr.v1 (positioning) -> plan.v1 + docs/growth/launch-plan.md |
| `position-project` | Use before a landing page, launch, pitch or README rewrite, when the current description would fit three other projects, or when two people on the team answer "who is this for" differently. Produces docs/growth/positioning.md and an adr.v1. | repository + requirement.v1 -> adr.v1 + docs/growth/positioning.md |
| `prepare-fundraise` | Use before approaching any funder, when a grant call or programme is being considered, when a deck exists but has never been stress-tested, or when someone asks "are we ready to raise". Produces docs/growth/fundraising/. | requirement.v1 -> review.v1 + docs/growth/fundraising/ |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `audit-personal-brand` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write` | `emberdoor-growth:personal-brand-strategist` | no |
| `build-audience` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search`, `mcp:memory_write`, `mcp:runbook_list`, `mcp:runbook_get` | `emberdoor-growth:audience-builder` | no |
| `check-claim-sources` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `find-collaborators` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-growth:collaborator-scout` | no |
| `map-competitors` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `plan-launch` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-growth:launch-strategist` | no |
| `position-project` | `sonnet` | `medium` | you or Claude | all tools | `emberdoor-growth:positioning-strategist` | no |
| `prepare-fundraise` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `WebFetch`, `WebSearch`, `mcp:blackboard_write`, `mcp:contract_validate`, `mcp:memory_search` | `emberdoor-growth:fundraising-strategist` | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
| Event | Matcher | Script | Timeout | On failure | What it does |
|---|---|---|---|---|---|
| `PreToolUse` | `Write\|Edit` | `guard-claims.mjs` | 10 s | `block` | Asks before writing outbound copy that carries an unsourced claim; denies only when it cannot read its own input. |
<!-- gen:hooks:end -->

In Italian it asks only about a superlative beside a product word or the market: "i migliori strumenti per il tuo team" passes in silence.

## The claim gate

`hooks/guard-claims.mjs` (gate id `growth-claim-substantiation`) runs on `PreToolUse` for `Write` and
`Edit`. A hit about the *content* of the copy is always an `ask`, never a deny: a percentage, a
multiple, a money figure or a user count with no source beside it; an unqualified superlative;
borrowed credibility (`trusted by`, `as seen in`, a testimonial block); manufactured urgency; or a
prediction written in the grammar of a fact. The prompt quotes the exact fragments and says what
would make each one publishable.

**Environmental claims.** The gate also asks about words such as "carbon neutral", "eco-friendly" or "sustainable". The claim passes only when the copy
names an emissions inventory of the project that is not partial, for example `sustainability/inventory-2026.json`
([`emberdoor-sustainability`](/en/plugins/sustainability/) computes it). A link next to the claim is not enough, and "not only carbon neutral" is a claim, not a denial. The words are in
`data/environmental-claims.json`, with their sources and the day they were read; "green" alone is left out, because it is most often a build
or a colour; the Italian ones are ours. Passing the gate does not mean
that the claim is allowed.

**It denies in one case**: when it cannot read its own input (empty or unparseable stdin, a payload
without `tool_name`, `tool_input` or `file_path`, or a write whose new text is missing) or when it
crashes. It then exits `2` with the reason on stderr, so a harness that sends an unexpected payload
is not let through ungated.

**Scope.** Only prose files (`.md`, `.mdx`, `.markdown`, `.txt`, `.html`, `.htm`, `.rst`, `.adoc`,
`.tex`) that are outbound, meaning one of:

- a path segment in the `OUTBOUND_DIR` constant: `growth`, `marketing`, `launch`, `pitch`, `press`, `deck`,
  `decks`, `campaign`, `campaigns`, `outreach`, `landing`, `fundraising`, `brand`;
- a file name matching `OUTBOUND_FILE`: `landing-page`, `launch-post`, `press-release`, `pitch`,
  `one-pager`, `announcement`, `testimonial`, `prospectus`, `sales-copy`, `ad-copy`, `positioning`,
  `personal-brand`, `investor-update`.

`EXCLUDED_PATH` removes `node_modules`, `.git`, `.emberdoor`, `plugins`, `scripts`, `site`, `dist`, `build`,
`coverage`, `vendor`, `test`, `tests`, `__tests__`, `spec`, `fixtures`, `snapshots` and `examples`. README,
documentation, CONTRIBUTING and ADRs never match.

**Switch it off** (any one of these):

- `enforcement: "off"` in `.emberdoor/config.json`;
- `{"growth": {"claimGuard": false}}` in `.emberdoor/config.json`;
- a time-boxed override in `.emberdoor/overrides.json`. An entry with no `expires` is ignored.

```json
{"overrides":[{"gate":"growth-claim-substantiation","reason":"quoted as a counter-example","expires":"2026-12-31"}]}
```

The gate is silent until `emberdoor init` has created `.emberdoor/`.

**What it does not catch.** It is a lexical tripwire on five surface patterns, not a fact-checker:
it cannot tell a true "40% faster" from a false one, only that nothing beside it says where the
number came from. It does not check arithmetic (that is `emberdoor-economics`), gives no legal opinion
(that is `emberdoor-legal`), cannot audit an outreach list for consent, and does not tell a claim
from a quotation of one. A silent run means "nothing obvious", never "substantiated".

`check-claims.mjs`: when a run has both findings and something it could not measure, it exits 1.

## Limits

- `emberdoor doctor` type-checks `growth.claimGuard` (declared in `data/config-keys.json`) only while `emberdoor-growth` is
  enabled. With the plugin disabled it reports `growth` as an unknown setting, because nothing reads it.
- Search results are personalised and time-varying. A recorded crowding count is a dated
  observation, not a measurement a second run reproduces.
- Estimating how quickly a competitor could copy a feature is work inside someone else's codebase.
  These agents force the assumption to be stated, which makes it honest without making it accurate.
- The gate is lexical. It will flag a positioning document that quotes "trusted by 10,000
  developers" as an example of what not to write. That is the correct trade for a pattern matcher
  with no parser: approve it and move on.
- Nothing here makes a project worth attention. If the audience is not the bottleneck, the
  `audience-builder` is instructed to say so and stop.
