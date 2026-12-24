---
name: test-first
description: Write a failing test, watch it fail, then write the smallest code that passes. Use before implementing a feature or a bug fix in any language.
argument-hint: "[behaviour to implement]"
metadata: { foundry.vertical: workflow, foundry.io: "behaviour -> test + code" }
---

# Test first

This is advice: no hook checks the order. Not for throwaway spikes, generated files or pure
configuration; say so when you skip it.

1. **Find how this project tests**: its test command and the nearest existing test. Follow them.
2. **Red.** Write one test for one behaviour. Its name states the behaviour.
3. **Run it and read the failure.** It must fail because the behaviour is missing, not because of
   a typo, an import or the setup. A test that passes at once tests nothing new: change it.
4. **Green.** Write the smallest code that makes it pass.
5. **Run the affected suite**, then **refactor** with tests green, apart from behaviour changes.
6. Repeat for the next behaviour.

For a bug, the first test reproduces it and fails before the fix.

A test is suspect if it repeats the implementation's own logic to compute the expected value,
asserts only that a mock was called when the call is not the requirement, depends on order, time
or another test's data, or still passes after you delete the code it covers.

If code already exists without a test, do not pretend: add a test, break the code on purpose to
see it fail, restore it, and say this was done after the fact.

## Done when

- [ ] You saw each new test fail for the expected reason, and you report that output.
- [ ] The whole affected suite passes, with the command and result shown.
