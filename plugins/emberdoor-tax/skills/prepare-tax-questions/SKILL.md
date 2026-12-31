---
name: prepare-tax-questions
description: Go to the tax adviser with a list instead of a shoebox. Records each choice that touches tax with its facts, the official text read today and the question the adviser must answer, and puts the tax dates on the project's one calendar with the page each date comes from. Use when someone asks "what do I have to pay and when", "can I deduct this", "do I charge VAT to this customer", before a meeting with the accountant, or at the first sale, employee or server in a new country.
user-invocable: true
argument-hint: "[year or period]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: tax
  emberdoor.io: "contracts + official pages -> tax-positions + obligations registers"
license: Apache-2.0
---

# Prepare the questions for the tax adviser

**Not tax advice, and nothing is filed.** You write down facts, texts, dates and questions. You never say that tax is
due, that a cost can be deducted, how much to pay, or that an authority will accept something. You never open a tax
portal, send a return or make a payment. When the user asks for the answer itself, record it as a question.

**First: is this work agreed?** Run the check `engagement ready tax` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## When not to use it

- Keeping the books or closing a period: accounting, not this.
- A letter from an authority with a deadline: the adviser today, not a register first.
- Grants and public funding rules: `emberdoor-economics:funding-analyst`.

## 1. Ask

1. Who is the taxpayer (a person, a company), where resident, and in which countries it sells, employs people or runs
   servers. A country nobody mentioned is a question, not an assumption.
2. Which period.
3. Who is the adviser, by name. With none, the list is still useful: leave `adviser` out.

**No country's taxes, rates or dates ship with this plugin.** Say it for each country named: "no taxes or dates for IT here",
with the country's own code. Do not fill the hole with the rules of another country or with what you remember.

With more than one country, fill the register `cross-border-facts` and run
`node "${CLAUDE_PLUGIN_ROOT}/scripts/crossborder-facts-check.mjs"`. It exits 0 with the status `review` while a question is open:
copy each `ask:` line into your answer, and leave the row `answered: false` until somebody knows.
A country the legal side was not told about is a `signal.v1`: `--signals` prints it, you write it with `blackboard_write` as
`<your name>.signals`, and `--wave <wave>` answers 1 until it is there.

For a country with no tax pack, nothing here can say that a sentence is right. In a wave, `uncovered-papers-check.mjs --wave <wave>` answers 1 until
each paper has its sources with address and day, says that no professional has read them, and the person has answered with `emberdoor decide` that one will
read the paper. Outside a wave nothing checks this: ask the person the same question before you give them the page.

## 2. The dates

Dates go on the project's one calendar, never on a second list:

```bash
emberdoor.mjs register show obligations
emberdoor.mjs register check obligations
```

- One row per obligation and period: `obligation` with the authority's name for it, `period`, `due`, `owner`, and
  `department` with this plugin's name, `emberdoor-tax`.
- `source` is the **official page of the authority**, opened today: its title, its address, and today as `checkedOn`. A blog, an
  adviser's website or a search result is not a source for a date. Page not found: no row; put the question in step 3.
- `state` is `to-confirm`. Whether an obligation applies to this taxpayer is for the person and the adviser: they turn it into
  `open`, or into `does-not-apply` with a name and a reason.
- When a due date falls on a holiday, copy what the page says. Do not move it yourself.

The calendar ships with the kernel, `emberdoor-core`, so no other plugin has to be enabled for it.

## 3. The positions

A position is a choice that touches tax and that somebody may question later.

```bash
emberdoor.mjs register show tax-positions
emberdoor.mjs register example tax-positions     # a starting file; replace every example row
```

1. Read contracts and invoices for what really happened: who bought, where, what, who paid.
2. Write `treatment` as a fact ("was invoiced without tax"), never as a ruling ("is exempt").
3. `authority`: the official text on the matter, read today. If you find none, tell the user and leave the row out
   until there is one; keep the question in your answer.
4. `uncertainty` stays `not-determined` until a person judges it and is named in `assessedBy`.
5. `question`: one question a busy adviser can answer with yes, no or a number. "Is this fine?" is not one.

Then `emberdoor.mjs register check tax-positions`.

| Result | Do |
|---|---|
| 0 | say how many positions and questions there are, with the boundary sentence and the notices it prints |
| 1 | complete the rows with the user; never invent a fact, a text or a name to silence a finding |
| 2 | say what could not be measured and ask |

## 4. The page for the adviser

Write `tax-questions.md` where the user wants it: the questions first, each with its facts and the text read; then the dates
still `to-confirm`; then what is not covered. No amount of tax. Then:

```bash
emberdoor.mjs notice stamp tax-questions.md --acts tax-return-filing,tax-representation
emberdoor.mjs notice check tax-questions.md --acts tax-return-filing,tax-representation
```

The second looks for sentences that claim what only a professional may claim. Rewrite what it finds as a question. The
user sends the page; you do not.

## 5. When the answer arrives

Record it in the row: `answered`, `adviser`, `answeredOn`, and `answer` as the letter or message itself. Do not summarise it
into a rule for other cases: a new case is a new row.

## Done when

- [ ] Both registers were checked in this session, with their results stated.
- [ ] Every date and every text has an official page read today.
- [ ] Every country with no pack was named.
- [ ] No sentence says that a tax is due, a cost is deductible or a position is right.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/tax-positions.*` and `.emberdoor/registers/obligations.*`. Never edit their ignore file unasked.
