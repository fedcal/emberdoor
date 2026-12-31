# Jira Cloud API — the parts that bite

## Two APIs, one product

| Path | Covers |
|---|---|
| `/rest/api/3/` | issues, fields, projects, workflows, permissions, search |
| `/rest/agile/1.0/` | boards, sprints, backlog, epics as a board concept |

Sprints exist **only** in the Agile API. Looking for them under `/rest/api/3/` returns 404 and is
the most common first-hour mistake.

## Auth

HTTP Basic, email plus an API token created from the Atlassian account page. Never a password.

A credential never goes on the command line, where the process list shows it: `-u` and `-H
"Authorization: ..."` are not used. `printf` is a shell builtin, `sed` escapes backslashes and
quotes on the way, and `curl --config -` reads the result on standard input. The command stops before `curl`
when a variable is not set or `sed` fails; otherwise its exit status is the one of `curl`. A command that sends a body from standard input (`--data @-`) cannot
use this form: send the body from a file.

```bash
: "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/myself"
```

An API token can be created without scopes or with them. **Create one without scopes**: it is the only
kind that the Emberdoor desktop app takes today. It can do everything its user can do, so:

- choose a short expiry, such as 30 days. Atlassian allows 1 to 365 days, and an expired token is refused;
- use the account with the fewest permissions that works, and say which account performed a change;
- delete the token on the Atlassian account page when it is no longer needed.

A token with scopes does less harm when it leaks, and only the calls in these pages can use it. It
works on another base address, `https://api.atlassian.com/ex/jira/{cloudId}` (the `cloudId` is
returned by `https://<site>.atlassian.net/_edge/tenant_info`), so set `JIRA_BASE_URL` to that
address; the paths below stay the same. A scope never adds to the user's permissions.

## Project style decides what is possible

```bash
: "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/project/$KEY"
```

`style` is `classic` (company-managed) or `next-gen` (team-managed).

| | company-managed | team-managed |
|---|---|---|
| Schemes | shared objects across projects | project-local |
| Workflow editing | scheme APIs apply | largely UI-only |
| Field configuration | shared, high blast radius | project-local |
| Who administers | Jira admin | project admin |

**The shared-scheme trap:** in a company-managed project, editing a workflow or field
configuration can change six other projects. Always check what references a scheme before
editing; if it is shared, create a project-scoped copy instead, and say which projects were
spared.

## Status categories

Every status belongs to exactly one category:

| `statusCategory.key` | Meaning |
|---|---|
| `new` | not started |
| `indeterminate` | in flight |
| `done` | closed |

Reports read the category, not the name. A status named "Blocked" placed in the `done` category
makes blocked work count as delivered, and nothing in the UI warns about it. **Verify the category
of every status after creating it.**

## Resolutions

`done` category plus a resolution. The resolution is what separates delivered from abandoned —
Done vs Won't Do vs Duplicate. Keep the set tiny and make "not delivered" unambiguous, because
every throughput number downstream depends on it.

## Custom fields

Per-instance ids. `customfield_10016` is story points on one instance and something unrelated on
the next, and the API returns a value either way — so the failure is silent.

```bash
: "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/field"
```

Resolve `Story Points` (company-managed) or `Story point estimate` (team-managed) and `Sprint` by
name, at runtime, every run. Cache within a run, never across runs.

## Search and pagination

```bash
: "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - -G "$JIRA_BASE_URL/rest/api/3/search/jql" \
  --data-urlencode "jql=project = $KEY ORDER BY created ASC" \
  --data-urlencode "fields=summary,status" --data-urlencode "maxResults=100"
```

`/rest/api/3/search` is being removed. The replacement needs a bounded JQL, returns only ids
unless `fields` says otherwise, pages with `nextPageToken` (absent on the last page) and returns
no total. Never present a read as complete while a `nextPageToken` is still pending.

Always `ORDER BY` a stable field. Without it, a paginated read over changing data returns
duplicates and skips items — quietly, and the counts look plausible.

`maxResults` is capped server-side, often below what is requested, and the answer does not say the
value used: count `issues`. An answer can carry `warnings` about a truncated result: treat such a
read as partial.

**An empty result is not proof of an empty board.** A wrong or expired token can get `200` with
`"issues": []`. Before reporting anything about the issues, require `/myself` and
`/project/{key}` to answer 200 with the same address and token, or read through
the script named in the `sync-tracker` skill (`scripts/jira-read.mjs`), which does both. Otherwise report "could not read".

## Errors

Jira returns structured errors with `errorMessages[]` and `errors{}`. A 200 can still carry a
partial failure on bulk endpoints, so parse the body rather than trusting the status code.

| Status | Usual cause |
|---|---|
| 400 | malformed JQL, or a field id that does not exist on this instance |
| 401 | bad token, or email not matching the token owner |
| 403 | authenticated but lacking the project permission |
| 404 | wrong API base path, or no permission to even see the resource |
| 429 | rate limited — honour `Retry-After` |

403 and 404 are frequently interchangeable here: Jira hides resources the caller cannot see.
Report both as "not visible to this account" rather than asserting the resource does not exist.

## Irreversibility

Deleting a status, field, scheme or sprint in Jira is rarely recoverable, and deletion can cascade
into historical issues that referenced it. Deprecate and hide instead. Bulk transitions rewrite
issue history and destroy the changelog that cycle time is computed from — never use one to "fix"
a report.
