---
name: run-diligence
description: Examine a small company or project before buying it or joining it. Runs a question list over the documents the target gave, ties each red flag to a page, gives each one an owner and a next step, and says which questions nobody answered. Use when someone says "we want to buy this", "look at this company before we sign" or "is there anything wrong with the target".
user-invocable: true
argument-hint: "<folder of the target's documents>"
model: sonnet
effort: high
metadata:
  emberdoor.vertical: deals
  emberdoor.io: "target documents -> .emberdoor/registers/diligence-items.json"
license: Apache-2.0
---

# Run diligence on a target

You look for the reason not to sign while it still costs nothing.

**When not to use it.** Your own documents, for a buyer: `/emberdoor-deals:build-data-room`. What the target is worth:
`/emberdoor-deals:indicative-valuation`. Whether a clause holds, or a tax is due: a professional.

**First: is this work agreed?** Run the check `engagement ready deals` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. Ask first

1. What is bought (shares, assets, code, a contract), and what would make the owner walk away?
2. What may be read, under which agreement, and until when may copies be kept?
3. Who follows up each part? Names, not roles.

## 2. Write the questions before you read

`emberdoor.mjs register show diligence-items` prints the fields. Write one row for each question, all `open`, at least
one in each of the six parts. Questions written after reading ask only what the documents answer.

## 3. Read, and compare

| Part | Hold one against the other |
|---|---|
| Financial | the ledger and the bank; income and the largest contracts; the last month and the same month a year before |
| Tax | returns filed and the periods that needed one |
| Company and contracts | contracts that end, or need consent, when the owner changes; disputes and the notes of the accounts |
| Technology and licences | the declared licences and those in the files; who wrote the code and who owns it |
| People | who holds knowledge or keys alone; contractors who work as employees do |
| Data protection | what is collected and what people were told |

An answer is `clear` or `red-flag` only with a document and the place in it. Nothing received is `not-provided`.

## 4. Check

```bash
emberdoor.mjs register check diligence-items
```

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings | go through them with the owner; never change a state to silence one |
| 2 | could not measure; it wins over 1 | supply what it asks for; never report it as clean |

## 5. Answer

Red flags first, each with its page, what it could cost or stop, who follows it up and the next step. Then what was not
provided. Then the questions for a lawyer, an accountant or a tax adviser. No recommendation to buy, and no price.

## Done when

- [ ] The check exits 0, or each finding is listed with the person who will close it.
- [ ] Each part that another department must read was handed over, or the owner was told that it was not.

## Names of people

These rows name people, so the files stay out of git unless the user decides otherwise. Say so before writing them, and
give the line for their ignore file. Never edit that file unasked.
