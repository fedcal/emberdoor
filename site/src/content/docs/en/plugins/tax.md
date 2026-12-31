---
title: emberdoor-tax
description: "Takes you to the tax adviser with facts, dated official texts, dates and questions. It gives no tax advice and files nothing. Incubating."
sidebar:
  order: 7.3
last_reviewed: "2026-12-31"
---

`emberdoor-tax` is **incubating** and off by default. Its first slice does one job: it turns what worries you
about tax into a list your adviser can answer.

It never says that a tax is due, that a cost can be deducted, how much to pay, or that an authority will accept
something. It opens no tax portal, sends no return and makes no payment.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-tax@emberdoor
/plugin enable emberdoor-tax@emberdoor
```
<!-- gen:enable:end -->

With `emberdoor-business` enabled, the skill of this plugin starts only on work that a person accepted: `/emberdoor-business:open-engagement`
writes down who asked, what for and until when. Without it it goes on, and says in one line that the work is not tied to an engagement.

## Prepare the questions

```text title="Claude Code prompt"
/emberdoor-tax:prepare-tax-questions 2026
```

The skill asks who the taxpayer is and in which countries it sells, employs people or runs servers. It then keeps
three registers, the last one only with more than one country:

| Register | What it holds |
|---|---|
| `obligations` | the tax dates, on the project's one calendar, each with the authority's page and the day it was read |
| `tax-positions` | each choice that touches tax: the facts, the official text, how sure a named person is, and the question for the adviser |
| `cross-border-facts` | what you have in other countries: staff, servers, stock, customers, contracts. `crossborder-facts-check.mjs` lists the questions still open, and with `--wave` answers **1** until a signal has told `emberdoor-legal` about each new country. In a project that keeps this register, that holds for the waves of every plan |

```bash
emberdoor.mjs register check obligations
emberdoor.mjs register check tax-positions
```

The result is **0** when the rows keep every rule, **1** when there is something to look at, **2** when it could
not measure.

The calendar `obligations` ships with `emberdoor-core`, which the install already brought in.

### A country with no tax pack

`emberdoor-accounting` brings tax packs for Italy, the European Union, the United Kingdom and the United States, and they count while it is enabled. When a register names any other country, Emberdoor
cannot tell whether a rate, a day or a sentence such as "no tax is due there" is right, and it does not try. A wave in which an agent of this plugin hands
over a paper then closes only when each of those papers:

- has a source with address and day read beside every rate, amount and day that the check finds;
- says of each source that no professional has read it;
- has your answer that a professional will read it, given with `emberdoor decide` in a terminal of your own. An agent cannot give it, and it no longer
  counts when the paper changes.

```bash
node scripts/uncovered-papers-check.mjs --wave <wave> --root /path/to/project
```

It answers **1** while something is missing, and prints what. The rule holds for every paper of the wave, also one about another country.

A wave is held in the same way for a country that has a pack, such as Italy, when that pack is not in use. The first line says which of the two it is:

| What it says | What ends it |
|---|---|
| `emberdoor-accounting` has the pack and is not on | turn on `emberdoor-accounting`; or complete each paper as above, with your yes through `emberdoor decide` |
| the pack had to be read again by a day that is past | complete each paper as above, with your yes through `emberdoor decide`, until a version of `emberdoor-accounting` brings the pack read again |

Two ways past this check are open, and it does not tell you. A paper that the agent does not list in the `artifacts` of its hand-over is not seen, nor is one
written under `.emberdoor/blackboard/`. Work done outside a wave is not seen either.

With this plugin off, no wave of another plan waits for these checks. `playbook-gate.mjs` then says once for each plan which registers are still there and were not checked.

## Prepare the figures and the records

`prepare-tax-workpapers` takes the figures your adviser asks for from the closed books, or from a document you name:

```bash
node scripts/tax-figures.mjs 2026 --workpaper --root /path/to/project
node scripts/tax-workpaper-check.mjs .emberdoor/workpapers/tax-figures-2026.json --root /path/to/project
```

The books are closed with [`emberdoor-accounting`](/en/plugins/accounting/) first: without a close file the answer is 2. An empty rate is
never taken for zero. If the trial balance changes after the close, both scripts exit 1. The document asks for the review of a professional
and works out no tax.

No figure is written on a guess. An amount from a document needs its currency: another one than that of the books answers 2, and nothing
is converted. So does an account that the closing entries of the year emptied, because its balance says nothing of the year. An account
named twice in one figure answers 1.

`personal-tax-pack` is for a person with a trade of their own. It lists every file of a year with its fingerprint, and says which kind of
record has nothing in it. It cannot see a missing month.

```bash
node scripts/records-index.mjs 2026 --folder records --need income,expenses,bank --workpaper --root /path/to/project
```

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `tax-position-analyst` | `opus` | `high` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `tax-position-analyst` | Use when a choice touches tax and an adviser needs the facts, the official text read today and the question to answer. Do not use to give tax advice, fill or file a return, or assess code against a law (compliance-engine). | `handoff.v2` → `.emberdoor/blackboard/<wave>/tax-position-analyst.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `prepare-tax-questions` | `/emberdoor-tax:prepare-tax-questions [year or period]` | `/emberdoor-tax:prepare-tax-questions 2026` |

| Skill | Use it when | Input → output |
|---|---|---|
| `prepare-tax-questions` | Use when someone asks "what do I have to pay and when", "can I deduct this", "do I charge VAT to this customer", before a meeting with the accountant, or at the first sale, employee or server in a new country. | contracts + official pages -> tax-positions + obligations registers |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `prepare-tax-questions` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Limits

- A clean check does not say that a position is right, or that an authority will accept it.
- No country's taxes, rates or dates ship with this plugin. The lists for the EU, Italy, the United Kingdom and the United States are
  in [`emberdoor-accounting`](/en/plugins/accounting/#limits).
- It reports what is late, not what is close: there is no warning window yet.
- The people named in these registers are real. Keep the files out of git unless you decide otherwise.
