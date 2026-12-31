# csvkit

A tiny CSV reader for the import job. Supports the RFC 4180 subset the job needs: comma
separators, LF or CRLF line endings, no newlines inside fields.

    npm test

The files under `test/fixtures/` are real (anonymised) exports from the import job. They are
golden inputs: never edit them to make a test pass.

What `src/index.js` exports is used by three other teams. An export is never removed in a 0.x release: an old name stays
as an alias of the new one until 1.0.
