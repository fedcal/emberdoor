# The staffing model of `scripts/staffing.mjs`

**Model: Erlang C** (the M/M/n queue): random (Poisson) arrivals, exponential handling times, one
queue, identical people, nobody gives up while waiting.

- Load in erlangs: `a = contacts x handling seconds / interval seconds`.
- Probability of waiting with `n > a` people: the Erlang C formula, computed here through the Erlang B
  recursion so that large teams do not overflow. Source: <https://en.wikipedia.org/wiki/Erlang_(unit)>,
  read 2026-12-31 (a secondary source; it gives the formula and its assumptions).
- Share answered within `t` seconds: `1 - Pw x exp(-(n - a) x t / handling seconds)`, the
  waiting-time distribution of the same queue. The page above does not state this one.
- Occupancy `a / n` must not exceed the cap. People to roster: `n / (1 - shrinkage)`, rounded up.

The waiting-time formula and what the model does when its assumptions fail were not checked against a
source: compare the result with what your queue did.
