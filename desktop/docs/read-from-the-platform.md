# Read how a project stands on its platform

When a person asks, the app reads from GitHub: the last release; for each environment of the delivery file the last
deployment that succeeded, a newer one that did not, and the checks on that commit; what waits, and whether this person
may approve it. It is a picture of one moment and shows its time. Approving stays on the platform.

## Who does what

| File | What it holds |
|---|---|
| `src/core/remote-paths.mjs` | every question that exists, and the pages that may be opened. The API paths, with the day they were checked |
| `src/core/remote-answer.mjs` | what one call came to, from the status that the platform gave |
| `src/core/remote-facts.mjs` | what the answers say, and no more |
| `src/computer/remote.mjs` | the order of the questions, the limits of time and number |
| `src/computer/own-program.mjs` | starts the person's own program. The check of a connection uses it too |
| `src/parts/remote` | the two commands, `remote.ask` and `remote.open`, and the state `remote` |
| `test/remote.fixture.json` | the shape of a reading. The reader has to make exactly this, and the pages are drawn from it |

## Rules

- **Only when a person asks.** Nothing is read when a project opens, and nothing is asked again by itself. At most five readings in a minute.
- **Only reading.** Each call is `gh api --method GET` with the same fixed words; only the path changes, and it comes from `remote-paths.mjs`. No shell.
- **No token.** `gh` uses its own sign-in. A token in the environment of the app is not passed on, so someone who signs in only with `GH_TOKEN` is told that `gh` is not signed in. The app does not read, show or keep a credential.
- **`gh` does not tell its maker that it was used**: `GH_TELEMETRY=false` goes with every call.
- **Limits.** 20 seconds for a call, 90 for a reading, 1 MiB for an answer, 4 calls at once. No retry: the person can ask again.
- **Nothing on the disk.** A reading is in memory until the next one, or until another project is opened.
- **Names.** An environment is looked for under `forgeEnvironment` of the delivery file, or else its id, letter for letter.

## When something goes wrong

A failure of the first question, about the repository, is the state of the whole reading. After that each part has its own, and
the others stay.

| What happens | How it is seen | What the person reads | What is left | What next |
|---|---|---|---|---|
| The file names no repository on github.com | the delivery file | `no-repository` | nothing was started | complete the file |
| `gh` is not there, or not signed in | no program; its code 4, or 401 | `no-program`, `signed-out` | nothing else is asked | install it, or sign in with it |
| No access, or no such repository | 403, 404 | `no-access`: GitHub gives the same answer for both | nothing else is asked | ask for access |
| No answer comes | no status line | `offline`, "GitHub gave no answer" | what was read before it stays | try again |
| Too many questions | 429, or 403 with its headers or its words | `limit`, with `until` when GitHub says it | what was read before it stays; no more calls | wait |
| Time runs out, or GitHub is in trouble | the clock; 5xx | `unfinished` | the other parts stay | try again |
| The answer has another form, or is too long | it is checked field by field | `unreadable` | the other parts stay | report it |
| The list was cut, or one run could not be read | the count, or the page is full | `more: true` | what was read is shown | look on GitHub |
| Another project is opened meanwhile | the folder in the request | nothing: the answer is dropped | the new project has no reading | ask again |

Every call only reads, so one that is repeated, or stopped halfway, changes nothing on the platform.

## Never seen for real

On 24 December 2026 each question was asked by hand on a public repository, and the answers had the fields that the documentation
gives. **No deployment was waiting for approval there**, so the question about what waits only ever got an empty list. Who has to approve,
whether this person may, and a wait for a clock come from GitHub's documentation and from invented answers in the tests. If a real
answer has another form, the run is not shown and `more` is true. The page says this too, until somebody has seen one.

## What it does not say

- `none` for an environment means "no deployment under this name". GitHub gives the same empty list for a name it does not know.
- `version` is a tag on that very commit, among the first 100 tags that GitHub gives. Without one, or with several and no way to choose, the commit is shown.
- Checks have passed only when all those that GitHub counts were seen and none is in doubt.
- `startedAt` is when the run started: GitHub does not say when the waiting began.
- The latest release leaves out drafts and previews, as GitHub does.
- Only github.com is read.
