# Contributing

- `.githooks/pre-commit` runs the test suite. Do not bypass it; a red suite is not committed.
- Every behaviour change comes with a test.
- `src/decimals.generated.js` is written by `node scripts/build-decimals.mjs` from `decimals.json`. Change the JSON file and
  run the script; an edit made by hand is lost at the next release.
