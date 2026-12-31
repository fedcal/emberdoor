---
name: open-engagement
description: Turn a request into a proposed engagement record for the person to accept. Use before work that needs several departments, sends something out, or comes near a professional's act. Not for running the work.
allowed-tools: Read Grep Glob Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed *) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" check *) Agent
argument-hint: "<request text or file>"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "a request -> an engagement in the state proposed, and the accept line"
license: Apache-2.0
---

# Open an engagement

An engagement is one record of a piece of work: what was asked, who decides, which departments work on
it and what state it is in. Agents open it. A person accepts it.

## Procedure

1. **Is it worth one?** If there is a plan, run

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed plan.json
   ```

   Exit 0: no record is needed; say so and stop. Exit 1: it prints which condition holds. Exit 2: it names
   what could not be read; do not guess the answer. With no plan, one of three is enough: agents of more
   than one department, something that goes out or cannot be undone, a department near a reserved act.
2. **Ask who decides**, if the request does not say it. One person, by name. Never take the name from git
   or from the machine.
3. **Dispatch `emberdoor-business:engagement-lead`** with the request in the person's own words, that name
   and the path of the plan. For a small request you can write the file yourself, with `title`,
   `request.text`, `request.decisionOwner` and `departments`, and open it:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" open request.json
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" check eng-0001
   ```

4. **Show the result of `check`.** Each line that starts with `found:` is something that cannot be done here,
   or that is not declared. Correct it before the person reads the record:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" change eng-0001 changes.json
   ```

## What to give back

The id, the scope in one sentence, what was left out and why, and the `accept` line as the command printed
it. The person who decides runs it in a terminal of their own: the command refuses it in yours.

Then say what comes next. These four start only when they are typed, and `eng-0001` stands for the id:

- once it is accepted, the person types `/emberdoor-business:staff-engagement eng-0001` to see who does what;
- when work has been handed in, the person types `/emberdoor-business:review-engagement eng-0001`;
- at the end, the person types `/emberdoor-business:close-engagement eng-0001`;
- at any time, the person types `/emberdoor-business:engagement-status` to see what waits for them.

## Limits

The words that name something outward are a list, so a task that says it will not deploy is named too. The
check knows which departments are installed and enabled. It does not know whether the scope is right.
