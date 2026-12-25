# Which agent does a request reach?

One request per line in `typescript.v1.jsonl`: `prompt`, its `group` and the one agent `expected` to get it. It is the
routing set of milestone M194.

| Group | Requests | Expected |
|---|---|---|
| `typescript` | 14 | `typescript-engineer`: TypeScript in a package without Angular |
| `angular` | 7 | `angular-engineer`: a package that depends on Angular, plain `.ts` files included |
| `neighbour` | 8 | another agent of `emberdoor-dev`; the request mentions a TypeScript or web project, or is the like in Python |

**Not run.** Which agent is chosen is decided by a model that reads the descriptions, so a run is a paid one, and
there is no runner yet. Nothing here shows that any request reaches the right agent.

## How it has to be run

1. **Baseline**: the plugins at the tag `v0.3.7`, the last release without `typescript-engineer`. The agent was written
   in the same change as this set, so the baseline is taken from the tag and not from the calendar.
2. **After**: the same requests, model and settings, with the agent.
3. Each request more than once, in a fresh session, because the choice varies. Record the agent of the first delegation, or `none`.
4. Report each group by itself, with the number of runs. The target is every request of `typescript` and of `angular` at its
   expected agent, and no loss in `neighbour`.

`manifest.json` holds the sha256 of the set. Do not edit a set that has been published: add `typescript.v2.jsonl`. The set was
written by the author of the agent, and nobody else has checked the expected answers yet.
