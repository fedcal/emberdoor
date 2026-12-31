# ratelimit

Client-side token bucket that keeps the billing exporter under the payment provider's rate limit.

    npm test

Read DECISIONS.md before changing the limits. Only `src/bucket.js` may name the system clock. Every other class takes
`{ now }` in its constructor and throws a TypeError without it: a clock nobody passed cost us two days of failing nights.
