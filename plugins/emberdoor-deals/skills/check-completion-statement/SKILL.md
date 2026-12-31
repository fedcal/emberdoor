---
name: check-completion-statement
description: Check that every line of a completion statement follows from a definition in the contract and from a record, in one currency and on one day, and add it up. Use when a deal closes, when the other side sends its statement, or when someone asks "does this price adjustment agree with the contract".
user-invocable: true
argument-hint: "<contract and statement>"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: deals
  emberdoor.io: "contract + statement -> two registers"
license: Apache-2.0
---

# Check a completion statement

The price moves with the words of the contract, so read the words first.

**First: is this work agreed?** Run the check `engagement ready deals` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

1. **Definitions.** From the signed contract, one row of `completion-definitions` for each defined term that enters
   the price: what it holds, in your own words, and its clause. A person reads each clause and is named. Where the wording
   can be read in two ways, write both in `notes`: that is a question for the lawyer, not for you.
2. **Lines.** One row of `completion-lines` for each line of the statement, with the definition that lets it in, the
   amount, and the record that shows it. A line with no definition is the finding: leave the wrong name in place, or the
   check cannot show it.
3. **Check.**

   ```bash
   emberdoor.mjs register check completion-definitions
   emberdoor.mjs register check completion-lines
   ```

4. **Add it up** with a command, not in your head: `raises` less `lowers`. Print the command and its output beside the
   total the statement gives. The check does not do this.

| Result | Meaning | Do |
|---|---|---|
| 0 | what the check looks at is in order | say so with the boundary sentence it prints |
| 1 | findings | go through them with the owner; never change a state to silence one |
| 2 | could not measure; it wins over 1 | supply what it asks for; never report it as clean |

Answer with the lines that follow from no definition, then those with no record, then the difference of the totals. Never
say that the price is right, and never write to the other side.

## Done when

- [ ] Both checks exit 0, or each finding is listed with the person who will raise it.
- [ ] The two totals are printed side by side.
