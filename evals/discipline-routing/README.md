# Does a request get the right discipline hint?

Emberdoor adds at most one line to a request, naming the discipline of `emberdoor-workflow` that fits it
(`lib/discipline-routes.mjs`). `prompts.v1.jsonl` has 92 requests in English and Italian, each with the skill
`expected` to be named, or `none`.

- `part: tune` may be read while the patterns are written. `part: held` may not: its score is the one to quote.
- The set was committed before the patterns existed. One author wrote both, and nobody else has checked the expected
  answers, so the score says how the patterns do on these sentences and not how they do on yours.
- `node evals/discipline-routing/run.mjs` prints precision and recall with their denominators; `--misses` lists what was
  wrong. On 2026-12-31 the held half first gave precision 29/29
  and recall 29/31, the tuning half 28/28 and 28/31. Its misses showed that accented letters ended a word too early; with
  that repaired, both halves gave 31/31 and 31/31. A perfect score on 46 sentences by the same author is not a promise.
- On the 72 requests of `evals/activation`, written for other assets, the patterns gave a hint 7 times. Those
  requests have no expected discipline, so this is a count and not an error rate.
- `prompts.v2.jsonl` has the 65 requests that an independent reviewer wrote on 2026-12-31 after reading the patterns, to make
  them fail: precision 2/28, recall 2/30. That is why `disciplines.routing` is off by default. Nobody has tuned
  the patterns on them; whoever does needs new sentences before quoting a score.
- `manifest.json` holds the sha256. A published set is never edited: add `prompts.v2.jsonl`.
