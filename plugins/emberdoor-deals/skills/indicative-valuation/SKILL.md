---
name: indicative-valuation
description: Build a low and a high value for a company, a product or a share of one, for a decision of its owner. Records the method, each assumption with its source or the person who chose it, and how far the value moves. Use when someone says "what is this worth to us", "should we ask for more" or "what could we sell it for". Not for a value somebody else will rely on.
user-invocable: true
argument-hint: "<what is valued>"
model: sonnet
effort: high
metadata:
  emberdoor.vertical: deals
  emberdoor.io: "accounts + assumptions -> two registers + workpaper.v1"
license: Apache-2.0
---

# Indicative valuation

A range for the owner's own decision. One figure would claim to know more than anybody does.

**Stop here** if a buyer, a court, a lender, a tax office or a co-owner will read the number: a professional valuer, named
by the owner, does that work. Say so and offer to prepare the inputs for them.

**First: is this work agreed?** Run the check `engagement ready deals` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. Ask

What decision waits, by when, and what the owner would do at the low end and at the high end. If both answers are the same,
no valuation is needed: say so.

## 2. Compute in a file

Put inputs, formulas and result in one workbook or script, so that somebody can run it again. Choose the method from
what exists:

| There is | Method |
|---|---|
| a forecast a person answers for | the value today of future cash |
| sales of similar things, each with a page you read | multiples or past deals |
| mostly things that can be sold one by one | net assets |

No multiple, rate or growth figure comes from memory. It has a dated source, or the owner chooses it and signs.

## 3. Record

`emberdoor.mjs register show valuation-ranges` and `... show valuation-assumptions` print the fields. One row for each
range, one for each assumption; a key one also says how far the value moves with it.

## 4. Check

```bash
emberdoor.mjs register check valuation-ranges
emberdoor.mjs register check valuation-assumptions
```

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings | go through them with the owner; never change a state to silence one |
| 2 | could not measure; it wins over 1 | supply what it asks for; never report it as clean |

If the owner wants a document, write it as the body of a `workpaper.v1` with `"reservedAct": "valuation-for-reliance"`,
stamp its notice with `emberdoor.mjs notice stamp`, and verify it. The act makes the review of a professional
required in that contract: leave its state as it is, `not-requested`, and never fill in a reviewer.

## 5. Answer

The range and its currency, the method and why, the three assumptions that move it most, and what would change your
mind. Never "it is worth", "fair value" or "market value".

## Done when

- [ ] Both checks exit 0, or each finding is listed.
- [ ] The owner knows that nobody else may rely on the range.
