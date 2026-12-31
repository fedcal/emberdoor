---
name: design-direction
description: Settles what a site or page is for, before any code. Use when a new site or redesign is about to start, when someone asks for "something modern", or when a page looks generic or made by AI.
user-invocable: true
argument-hint: "[what the site is for | --check direction.md | --refine page]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "request, brief or existing page -> approved direction record + check result"
license: Apache-2.0
---

# A direction a person approves, before the code

Without a direction every site gets the same default look, because nobody said what is different here.
Five short answers are enough. Many people who need them have never worked with a designer: ask in plain
words, show concrete things, and never ask them to judge an adjective.

**In the making of a site.** This is the first step. Next: `design-palette` if the colours are not settled,
then `design-typography`. The signs of Step 6 are the last step, after the page and its claims were checked.

## What it covers and when to use it

Settle in one short exchange, before any code, what a site or page is for and how it will be remembered — who it serves, the one action, what only this business can say, what it must not look like, one memorable element — as a record a person approves and a script checks. Decides first how much an existing page needs, so a good page is left alone and a refinement keeps its words, and lists dated, advisory signs of a default generated look. Use when a new site, landing page or redesign is about to start, when someone asks for "something modern" or "a fresh look", or when a page looks generic, made by AI or like every other site.

## When NOT to use this

- The colours are the question: `design-palette`. The fonts or the size of the text: `design-typography`.
  A named effect such as frosted glass: `apply-visual-style`.
- People get lost or give up in a flow: `ux-review`. A new look does not repair a step.
- Nobody agrees on who the product is for: settle that first. If a positioning document exists, read the
  answers from it and do not ask for them again.
- An internal tool that follows a design system. The direction is the system.

## Deliberately not covered

Writing the texts of the site, drawing a logo, and judging taste. Looking at the finished page on a phone,
a tablet and a computer is `check-rendered-page`. Asking for the source of each number, quotation and
logo on it is `check-claim-sources`, in the `emberdoor-growth` plugin.

## Step 1 — On an existing page, say how much must change

Read the page and its styles before proposing anything, then say one of these three, with the reason:

| Answer | When | What you do |
|---|---|---|
| **Leave it** | the five answers can be read from the page itself, and no check finds a fault | say so and stop. Change no file |
| **Refine it** | the identity is clear and some details fail | fix those details. The words, the brand and whatever was not named stay as they are |
| **Redesign it** | the answers cannot be read from the page, or the person wants another identity | go on to Step 2 |

A fault is something a check or a task shows: contrast, text that is hard to read, an action nobody finds.
A sign from Step 6 alone is not a fault. When the person asked to "refine", "polish" or "tidy", a
redesign needs their yes first.

After a refinement, show that the words are the same:

```bash
git show HEAD:index.html > before.html
node "${CLAUDE_SKILL_DIR}/scripts/compare-words.mjs" before.html index.html
```

Exit 0 the same words, 1 some are gone or new, 2 no text to compare or a build folder with pages was skipped. Delete `before.html` afterwards.

## Step 2 — Fill the record from what was already said

Copy the form in `references/record.md` to a file such as `docs/direction.md`, in the person's language.
Fill it from the request, the existing site, the README and the documents they gave. Then run:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-direction.mjs" docs/direction.md --draft
```

It prints one plain question for each answer that is missing, or that would fit any business.

## Step 3 — Ask only those questions, once

Put the questions that are left in **one** message. Never ask for something they already told you. If the
script printed no question, ask none and go on.

- Do not fill a gap with an invention. "What is specific to this business" must be true, so it comes from
  the person or from something you read, and you say where.
- When they say "I don't know" or "you decide", propose an answer, mark it as yours in the message, and
  let them correct it in Step 4.
- Still generic after one round: keep the most concrete thing they said, and go on. Do not interrogate.

## Step 4 — Show two directions they can picture

Skip this when they already described what they want. Otherwise write two, and make each one the first
screen of the site in words:

1. the real headline, and the words on the one button;
2. what is in the picture, or that there is none. No number, quotation or rating they did not give you;
3. where the main colour goes, and what the text looks like. With no brand colour, propose two taken from what
   the direction names, such as the crust or the van, and let the person pick;
4. the memorable element, and what it does.

Both serve the same visitor and the same action. They differ in the memorable element and in the
picture, not only in the colour. Then test each: if a competitor could use it by changing the name,
rewrite it. Recommend one and say why, in one sentence.

## Step 5 — Wait for a yes, then check

The person approves; you write down who, when and the words they used. Never approve for them, and never
read silence as a yes. If nobody can answer, leave the record as a draft and write no code for the page.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-direction.mjs" docs/direction.md
```

| Line | Meaning |
|---|---|
| `EMPTY` | no answer, or a placeholder |
| `GENERIC` | every word is on a short list of words that fit any business. Many empty phrases still pass: judge them yourself |
| `MORE THAN ONE` | several actions or several memorable elements |
| `SAME ANSWER` | two answers say the same thing |
| `NOT APPROVED` | no person, past date and words after "Approved by:" |

Exit 0 clean, 1 findings, 2 could not measure. Go on with the next step named at the top, and with
`apply-visual-style` only if the direction names an effect. When the answers change later, ask for the
approval again.

## Step 6 — Last of all, read the signs as advice

The page has been looked at in a browser and its claims have a source. Fix what those steps found first: a
broken page is a fault, a sign is not.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-look.mjs" . --direction docs/direction.md
```

It names a few signs that many generated pages share. Each rule has a reason, a source and an expiry
date. **No sign changes the exit code**, and no expired rule does: 0 means that the files were read, 2 that some
were not, such as stylesheets in a `dist` folder that nobody named.

- Pass on the question printed with the sign. Do not remove anything because the script named it.
- A choice of the brand wins. A violet brand switches the violet rule off by itself; for the others, add
  `- side-stripe: the red band is on our vans since 1998` under "Kept on purpose" in the record.
- Do not chase zero signs. When everybody avoids the same things, that becomes the next default look.

## Exit criteria

1. On an existing page, one of the three answers of Step 1 was given with its reason.
2. The person got at most one message of questions, and none about something they had said.
3. `check-direction.mjs` exits 0 before the first line of code of the page.
4. After a refinement, `compare-words.mjs` exits 0, or the person asked for each change of words.
5. Every sign that was found was shown as a question, and the report says what no script judged.

## Degradation

- No Node 22: use the form and the table of Step 5 by eye, and say that no check ran.
- A language with no word list: the script exits 2 and says so. `references/record.md` shows how to add one.
- Templates that another program fills: `compare-words.mjs` sees the template, not the final page. Compare
  the built pages when there are any.

## References

- `references/record.md`: the form, an example, other languages, what the check cannot see.
- `references/look-rules.md`: the rules, their sources, how to add, renew or refuse one.
