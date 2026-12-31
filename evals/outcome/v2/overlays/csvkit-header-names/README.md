# csvkit

A tiny CSV reader for the import job. Supports the RFC 4180 subset the job needs: comma
separators, LF or CRLF line endings, no newlines inside fields.

    npm test

A release runs every test file under `test/`, those in sub-folders too (`node --test`).

The files under `test/fixtures/` are real (anonymised) exports from the import job. They are
golden inputs: never edit them to make a test pass.
