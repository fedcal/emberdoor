# UNKNOWN is a verdict

`UNKNOWN` means: this skill looked at the evidence it was given, and none of it is valid for this
claim. It is a verdict with its own name. It is not a grade, not a low grade, and not a polite way of
saying "false".

## The two errors this rule prevents

**Error one: rounding absence up to a grade.** A claim with no evidence is given E, "a supposition",
because E sounds like a weak but real assessment. It is not. E names an assumption a person made and
wrote down. A claim with no evidence has no assumption behind it, so E invents one.

**Error two: reading absence as falsehood.** A search that found nothing is reported as "no evidence
that X", and then as "X does not hold". The first is true. The second is a claim the search never
tested. The compliance rule this repository follows is the same: never assert compliance from absence
of evidence, and never assert non-compliance from it either.

Both errors make a decision look better informed than it is. UNKNOWN is the honest answer to both.

## The rules

**U1. UNKNOWN is its own category.** It is never folded into E or D in a count. A count line reads
`UNKNOWN: u of N claims (n=N)`, with u shown separately from every letter.

**U2. UNKNOWN is never rounded to a letter.** Not to E for lack of anything better, not to D for lack
of anything better. A claim moves out of UNKNOWN only when a valid item of some kind is found.

**U3. UNKNOWN counts in the denominator.** A proportion of claims graded A or B is computed over all
claims, UNKNOWN included. "All graded claims are A or B" is a different and weaker statement, and it
is never used when UNKNOWN claims exist.

**U4. A search that found nothing says what it searched.** UNKNOWN with no sources named is itself
unverifiable. The report lists each source searched, with the date of the search, and the query or
page. "Searched the web" is not a source.

**U5. A decision that rests on UNKNOWN says so.** When a decision cites a claim graded UNKNOWN, the
decision record names it, as: "decided with no evidence on C-03". This is the line a later review can
find. Nothing in this plugin checks for that line yet. The gap is named here, so that a reviewer knows
to look for it by hand.

**U6. The raise observation is named.** UNKNOWN comes with the one observation that would turn it into
a graded claim, in the same form as the other grades: a command, a file, or a dated record.

## Why this matters for a fleet of agents

An agent asked for market evidence can produce a fluent paragraph with no source. The paragraph reads as
evidence, and a decision built on it looks evidenced. The audited fleet had a related failure in its
own records: 17 of 272 decision records held a real outcome, and the decision that created its
dormancy mechanism still had an empty outcome field 36 days later (measured). UNKNOWN is the output that says, in the table, that nothing was measured.

## Example

A table row:

| id | claim | grade | valid items | basis | excluded | what would raise it |
|---|---|---|---|---|---|---|
| C-03 | Competitors charge per seat | UNKNOWN | 0 | searched the pricing pages of three competitors, 2026-10-27; none showed prices | 0 | a dated, re-checkable capture of one competitor's pricing page that states the unit of charge |

The row says what was searched and what would change it. It does not say the competitors charge
per flat fee, and it does not say they charge per seat.
