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
- **Limits.** 20 seconds for a call, 90 for a reading, 1 MiB for an answer, 4 calls at once, 150 in all, and none twice. No retry: the person can ask again.
- **It stops with what it was for.** When another project is opened, or the window closes, the calls that are going are stopped, no other is made, and the answer is not given to anyone.
- **Nothing on the disk.** A reading is in memory until the next one, or until another project is opened.
- **Names.** An environment is looked for under `forgeEnvironment` of the delivery file, or else its id, without regard to upper and lower case, as GitHub does: ["Environment names are not case sensitive"](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments). Asked on 24 December 2026 for the deployments of `production`, two public repositories answered with those of `Production`. Apart from the case the whole name has to be the same. When what is written there is not a name, the environment is `unreadable`: the facts of another one are never shown in its place.
- **Only for the file as it is.** The delivery file can change after a reading, in the form or by another program. A reading counts only while the file has the platform, the repository and the environments that were read, each under the same name on the platform. The one rule is `readingOf` in `src/core/remote-view.mjs`, and every page and the number in the menu go through it. When it does not count, the pages are as before a reading, and where the app can ask they say to read again. A page reads the file when it is shown, and again after each reading.

## Which deployment is the last one

The one whose **success** came last, not the one that was made last: a release can wait for its approval while a newer one goes ahead.

`created_at` of a deployment is when the deployment was made, and `created_at` of a status is when that state was reported:
GitHub describes both as ["the date and time when the object was created"](https://docs.github.com/en/graphql/reference/deployments).
It promises [no order](https://docs.github.com/en/rest/deployments/deployments?apiVersion=2026-03-10) of the list, and
[deletes the older states after 90 days](https://docs.github.com/en/rest/deployments/statuses?apiVersion=2026-03-10). Read on 24 December 2026.

So the states of all the deployments of an environment are read, up to thirty: one request asks for thirty-one, and the last of them only says that there are more. The last one is **not known** (`last` is null and `more` is true) when:

- there are more than thirty, because one that is not on the page may have been approved later; then their states are not asked for at all;
- two of different commits succeeded in the same second, or one has a success and a failure in the same second;
- another one succeeded after it, and was then reported as failed;
- one has no success left among its states, and the last known success is itself older than 90 days;
- one has more states than were read.

Then no version is shown, and `later` is null too. With `more` false, `last` null means that none counts as succeeded: one that
succeeded and was then reported as failed counts as failed. `later` is the newest one that does not count as succeeded, when it was made
after the last one or when there is no last one.

Each deployment read is one call, and a reading makes 150 at most. Five environments with thirty deployments each need more: four of them
get their version, the fifth is `unfinished`, and so are the checks of all, because they are asked for last. `ended` says it, and reading
again gives the same.

## When something goes wrong

A failure of the first question, about the repository, is the state of the whole reading. After that each part has its own, and
the others stay.

| What happens | How it is seen | What the person reads | What is left | What next |
|---|---|---|---|---|
| There is no delivery file, or it cannot be read | the delivery file | `no-file` in the notice, and the page says what is wrong with the file | nothing was started | write it, or repair it |
| The file names no repository on github.com | the delivery file | `no-repository` | nothing was started | complete the file |
| `gh` is not there, or not signed in | no program; its code 4, or 401 | `no-program`, `signed-out` | nothing else is asked | install it, or sign in with it |
| No access, or no such repository | 403, 404 | `no-access`: GitHub gives the same answer for both | nothing else is asked | ask for access |
| No answer comes | no status line | `offline`, "GitHub gave no answer" | what was read before it stays | try again |
| Too many questions | 429, or 403 with its headers or its words | `limit`, with `until` when GitHub says it | what was read before it stays; no more calls | wait |
| Time runs out, or GitHub is in trouble | the clock; 5xx | `unfinished` | the other parts stay | try again |
| The answer has another form, or is too long | it is checked field by field | `unreadable` | the other parts stay | report it |
| The list was cut, or one run could not be read | the count, or the page is full | `more: true` | what was read is shown | look on GitHub |
| It broke off after the first question | what ended it: a limit, the sign-in, no answer, the time or the number of calls | `ended` says which, in place of "read" | what was read before it stays; the other parts are `unfinished` | what `ended` asks for |
| The repository has another name now | the name in the first answer | `repository` is the present one, `asked` the one of the file | the whole reading | check that it is still yours, and correct the file |
| The delivery file says something else after the reading | the file is compared with what was read | that it has changed, where the app can ask | nothing of the reading is shown or counted | read again |
| The tags could not be read | the state of that question, in `versions` | the commit, and that versions are not known | the rest | try again |
| Another project is opened, or the window closes, meanwhile | the open project says so | nothing: the reading is stopped and dropped | the new project has no reading | ask again |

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
- Only github.com is asked for. The person's own settings of `gh` still count: `api_host` and `http_unix_socket` can send its requests elsewhere, and a project cannot change them.
- Settings of `gh` that are only in the environment, `GH_CONFIG_DIR` and the proxies, are not passed on. Who uses them may read "not signed in" or "no answer", or be read with another account than in the terminal.
