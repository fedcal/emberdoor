---
name: test-first
description: Turn each new behaviour into a test that is red before the code exists, then make it green. Use before writing code that changes behaviour, in any language.
argument-hint: "[behaviour to implement]"
metadata:
  emberdoor.vertical: workflow
  emberdoor.io: "behaviour -> test + code"
---

# Test first

This is advice: no hook checks the order. It protects behaviour that someone will rely on. A
setting only the loader reads, output a tool rewrites on every run and an experiment you will
delete have none: skip those, and say which you skipped.

1. **Find how this project tests**: its test command and the nearest existing test. Follow them.
2. **Red.** Choose the next thing the code should do and test only that, named after it.
3. **Run it and find out why it is red.** The message should point at what you have not built yet.
   A syntax, import or fixture error means the test never got that far, so repair the test. One
   that is already green is checking something that exists: aim it elsewhere.
4. **Green.** Add only what this test asks for; anything further waits for a test of its own.
5. **Run the affected suite**, then **refactor** with tests green, apart from behaviour changes.
6. Repeat for the next behaviour.

For a bug, the first test reproduces it and fails before the fix.

A test is suspect if it repeats the implementation's own logic to compute the expected value,
asserts only that a mock was called when the call is not the requirement, depends on order, time
or another test's data, or still passes after you delete the code it covers.

If code already exists without a test, do not pretend: add a test, break the code on purpose to
see it fail, restore it, and say this was done after the fact.

## Done when

- [ ] Your report quotes each new test's first run, and it shows the behaviour was not there yet.
- [ ] The whole affected suite passes, with the command and result shown.
