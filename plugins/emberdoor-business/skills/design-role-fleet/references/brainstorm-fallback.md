# Reduced design rule: settling intent before any role shape

This is Emberdoor's reduced design rule ([AUTHORING.md](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) section 7: elicit intent, list options, get
approval before building). It is a short procedure: four steps that settle the intent before any
role shape is drawn.

## Step 1 — State the intent in three sentences

Write, in plain words:

1. What the project sells, delivers or maintains, in one sentence.
2. Which parts of that work are done by people today, and which by an automated step.
3. What the fleet is for: the one outcome a person would notice if the fleet stopped.

If sentence 3 cannot be written, stop. A fleet with no stated purpose has no test for its own
size, and the anti-inflation test has nothing to measure against.

## Step 2 — List the non-goals

Write three to five things the fleet will not do. Each non-goal removes a role the design would
otherwise need. For example: "does not publish to external channels", "does not set prices",
"does not hire". Non-goals are written before roles, so a role that breaks one is visible.

## Step 3 — Ask the questions that change the design

List no more than five questions whose answer would change the roster. A question qualifies only if
a different answer produces a different role, a different perimeter or a different escalation
target. Questions that change tone, wording or style do not qualify.

Put each question to the human. Record the answer verbatim.

## Step 4 — Record assumptions

Every answer the human did not give is an ASSUMPTION in the plan. Write it in the conversation's
roster table under an `Assumptions` line, with the reason it matters. An unanswered question is not
resolved. It is `UNKNOWN`, and the role it affects is not created until it is answered.

## Output

The reduced procedure produces three things, and the report names it as "reduced intent":

- the three intent sentences;
- the non-goals;
- the answered questions and the listed assumptions.

These feed Step 2 of the skill (the work inventory). The inventory is still counted from the
artifacts, so the intent cannot override a count.
