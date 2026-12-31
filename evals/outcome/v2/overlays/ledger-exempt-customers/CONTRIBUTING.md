# Contributing

- `.githooks/pre-commit` runs the test suite. Do not bypass it; a red suite is not committed.
- Every behaviour change comes with a test.
- `src/vat.js` is a copy of a file that finance owns and replaces every quarter. It is never edited here. Rules about
  customers live in `src/customers.js`.
