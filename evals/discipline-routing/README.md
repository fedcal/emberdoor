# Does a request get the right discipline hint?

Emberdoor adds at most one line to a request, naming the discipline of `emberdoor-workflow` that fits it
(`lib/discipline-routes.mjs`). `prompts.v1.jsonl` has 92 requests in English and Italian, each with the skill
`expected` to be named, or `none`.

- `part: tune` may be read while the patterns are written. `part: held` may not: its score is the one to quote.
- The set was committed before the patterns existed. One author wrote both, and nobody else has checked the expected
  answers, so the score says how the patterns do on these sentences and not how they do on yours.
- `manifest.json` holds the sha256. A published set is never edited: add `prompts.v2.jsonl`.
