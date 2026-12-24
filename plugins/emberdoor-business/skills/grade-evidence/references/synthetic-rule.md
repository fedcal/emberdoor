# The synthetic rule

Synthetic input is output that a model or a simulation produced. A model that plays a customer, a
simulated interview, a generated persona's answers, a model's estimate presented as a measurement. It
is content. It is never evidence, so it never carries a grade and never enters an evidence list.

## Why the rule is structural, not a promise

The audited fleet had an interview-simulation role. Its output carried the word `SYNTHETIC` in its
title and first line, and it was written without the field where a grade would go. The audit found the
exclusion held in practice, and gave the reason: the grade had nowhere to be written, so a simulated
output could not be graded by accident. The audit also noted the exclusion was not exercised end to
end in the snapshot it read (measured, n=12 role files mentioned the marker).

The lesson carried into this skill: an exclusion that depends on someone remembering the rule will
fail on the one day it matters. This skill therefore excludes by the `kind` field, which the input must
set, and it refuses to grade an item whose kind is missing.

## The rules

**S1. Synthetic items are excluded before grading.** An item of kind `synthetic` gets no grade. It is
listed as `excluded: synthetic` in the table. It is not counted toward any claim, and it is not counted
in any denominator of evidence.

**S2. A synthetic item never enters an evidence list.** If the output is an evidence list of market
data, a synthetic item is removed from it, and the removal is stated. The list's count is the count of
non-synthetic items.

**S3. Detection by field, then by flag.** The primary test is the `kind` field. A second test, applied
only to items not already marked synthetic, flags any `ref` or `excerpt` containing `simulat`,
`persona`, `generated` or `model output`, case-insensitively. A flagged item is not graded until a
person says what it is. The flag never grades an item as real. It only holds it.

**S4. A claim with mixed evidence is graded on its real items only.** One real item and one synthetic
item leave the claim graded on the real one. The synthetic item is listed, with its exclusion, so the
reader sees that it existed and was removed.

**S5. Missing classification is not synthetic and not real.** An item with no `kind` is `unclassified`.
It is not graded, and it is not excluded as synthetic, because nothing says what it is. It is
reported as unclassified, and the input check (exit `1`) says so.

**S6. A simulation is never presented as a result.** If the user asks for a claim to be supported by a
simulation, the answer is that the simulation is synthetic, and the claim is graded on whatever real
evidence exists, which may be `UNKNOWN`.

## What a claim with synthetic-only evidence becomes

`UNKNOWN`. Not E. A supposition is a named assumption a person made. A synthetic output is not a
person's assumption; it is the output of a process that was not observing the market. Rounding it to E
would give it a status it does not have.

## Check

On a saved copy of the input, count the synthetic items and the claims that have no other evidence:

```bash
node -e "const d=JSON.parse(require('node:fs').readFileSync(process.argv[1],'utf8'));let s=0,only=0;for(const c of d.claims){const e=c.evidence||[];const syn=e.filter(x=>x.kind==='synthetic');s+=syn.length;if(e.length&&syn.length===e.length)only++};console.log('synthetic items: '+s+'; claims with synthetic-only evidence: '+only)" "<claims.json>"
```

Report both numbers with their denominators: the total items, and the total claims. Each claim with
synthetic-only evidence is `UNKNOWN` in the table.
