# Security review: configuration layers (M95) and the gates of the security levels (M97)

- **Date:** 2026-12-31
- **Reviewer:** `emberdoor-dev:appsec-reviewer`, an agent that wrote none of the code, in three readings.
- **Reviewed tree:** branch `wave/kernel`. First reading: base `36a45c224` to `5c41a3e56`. Second: to `a6a7b1dd9`. Third: to `eae11b15b`.
- **Written down by:** the agent that built the code, from the reviewer's three reports. The findings, their
  severity and the verdicts are the reviewer's. The column "What was done" is the builder's.
- **Verdict:** first reading `block`; second reading "not yet, one small fix"; third reading `join`, with no critical,
  high or medium finding. What was changed after `eae11b15b` is marked *not read yet* below. **The box of M97 that asks
  for this review stays open:** one low finding of the third reading (T4) is neither fixed nor on a gate page.

This file describes classes of problem and no command that gets round a gate, because it lives in a public
repository. What stays uncaught is on the page of each gate, form by form.

## What was reviewed

| Gate or part | Since | Benign corpus |
|---|---|---|
| `git-hook-bypass` | M97 | at least 30 commands, 0 stopped |
| `secret-path-read` | M97 | at least 30 commands, 0 stopped |
| `commit-scan`, and the refusal of a commit that adds a credential | M97 | 33 ordinary commits, 0 stopped (none existed at the first reading) |
| `hooks-off` | M97 | 38 ordinary commands, 0 stopped (added after the third reading, *not read yet*); the reviewer's own ordinary edits were not asked about |
| The write gate on every configuration layer, the layers themselves, locks and session records | M95 | 44 ordinary commands, 2 refused (L6) |

Method: the code read from the input to the decision; the real hooks started as processes in throwaway projects
with a home folder of their own; the same 213 commands on the base and on the branch; the code broken on purpose in 23
places in the first reading (22 noticed) and in 15 in the second (14 noticed).

## Findings

| Id | Severity | What was wrong | What was done | State |
|---|---|---|---|---|
| H1 | high | Taking a plugin's entry out of the settings switched its gates off, and nothing asked | The entry taken away counts as switched off; `claude plugin disable`, `uninstall` and `marketplace remove` are asked about (`d692a99fe`) | closed for file tools and the plain shell forms; the rest is S1 |
| S1 | medium | The same change through the shell, with the settings file named by way of the home folder, was not recognised | The one function that places what a command writes fills in the home folder and the current one; a settings file in a folder that is not told is asked about (`11fc15f36`, `580af1b3e`) | closed at the third reading |
| M1 | medium | A `secretPaths` pattern written as the documentation shows matched nothing | A pattern with no root is compared with the project's folders (`d692a99fe`); a folder's name covers its content (`bf62e586d`) | first part closed at the second reading, the rest at the third |
| M2 | medium | The commit scan passed over what it had not read, in silence | Files that git calls binary are read or refused, and what was not read is named to the person (`2d1bb32fd`, `ddbfbbe83`); a commit that ends a merge is read whole (`bf62e586d`) | first part closed at the second reading, the rest at the third |
| M3 | medium | A team file cut short loosened a level, and the message did not say so | Every level is at `locked` while the file cannot be read and may have held one, and each refusal says it (`2d1bb32fd`, `ddbfbbe83`) | closed; a test for the sentence was added in `bf62e586d` |
| M4 | medium | A project looser than the person's own global setting was not announced | One line at session start and in `emberdoor doctor` (`42c12abd1`) | closed |
| L1, L2 | low | Two ways to set or remove a hooks folder were taken for a read, or filtered out too early | `d692a99fe` | closed |
| L3, L4 | low | Forms that `git-hook-bypass` and `secret-path-read` do not see were not named | Published on both gate pages, English and Italian | published as residuals |
| L5 | low | A `HOME` that points inside the project is read as the person's own file | It is announced at session start with the file's name; Claude Code ignores `HOME` from project settings | accepted, announced |
| L6 | low | Two honest commands on Emberdoor's own files are refused | They stay refused; the message says to type them in a terminal | accepted |
| L7 | low | The time each command costs was understated | Measured again and written on the limits page | published |
| L8 | low | No test held the refusal when the table of levels is broken | A test was added | closed |
| T1 | low | A worktree made and removed in one command went without a question in four cases where something could still write in it | Those cases are asked about; the page names what stays unseen (`dbc716e23`) | repaired, *not read yet* |
| T2 | low | The plan lint took a page about a rejected thing for the thing | A text about it no longer counts (`dbc716e23`). An install written with a version stays a note | repaired, *not read yet* |
| T3 | low | A masked check written after `time` was not named | It is named (`dbc716e23`) | repaired, *not read yet* |
| T4 | low | Two spellings of a change to the person's settings file were not recognised | The target folder of a copy is read in each way it can be written (`c15623188`); the other spelling waits for the shared reader of shell words | first part repaired, *not read yet*; second **open** |

## Looked for and not found

- A tracked local file, a local file that is a link, or a nested folder that switches a gate off: not believed.
- A personal file that appears during a session: held until the next one, then announced.
- A personal time limit that starves the session start: the loosening is not recorded, so it is not believed.
- A broken table of levels: refuses where a level is set. A broken hook registry: the gates go on.
- A hook that opens a network connection: none.

## What stays uncaught

The pages of [`git-hook-bypass`](https://emberdoor.federicocalo.dev/en/reference/gates/git-hook-bypass/),
[`secret-path-read`](https://emberdoor.federicocalo.dev/en/reference/gates/secret-path-read/),
[`commit-scan`](https://emberdoor.federicocalo.dev/en/reference/gates/commit-scan/) and
[`hooks-off`](https://emberdoor.federicocalo.dev/en/reference/gates/hooks-off/) list it under "Does not
catch". The common part: these gates read the text of a command. A program that the command starts, and a command
put together while it runs, are not seen.

## Not covered

Windows and Linux. The managed file at its real path, which needs an administrator. A real Claude Code session.
PowerShell forms beyond the test suites. Eight parser modules were attacked from outside and not read line by line. The
gates of M93 had another reader, whose report is not in this record.

## Tests

| Reading | Files | Result |
|---|---|---|
| First, M95 | 14 | 561 pass, 0 fail |
| First, M97 and the link check | 10 | 280 pass, 0 fail |
| Second | 23 | 1189 pass, 0 fail |
| Third | 25 | 756 pass, 0 fail |
