# Provider APIs — auth, pagination, history

Exact mechanics per provider. Everything here assumes credentials come from the environment and
are never printed or written to an artifact.

## GitHub

Auth: `gh auth status`. Scopes: `repo` for private, `read:project` for Projects v2.

```bash
gh issue list --state all --limit 500 \
  --json number,title,body,state,stateReason,labels,assignees,milestone,createdAt,updatedAt,closedAt,url
```

`stateReason` is the field that separates `done` from `cancelled`: `completed` vs `not_planned`.
Without it, closed issues are indistinguishable and throughput is inflated.

History is per-issue and therefore expensive — one call each:

```bash
gh api "repos/{owner}/{repo}/issues/{number}/timeline" --paginate
```

Look for `labeled` / `unlabeled` events carrying `status:*`, and `closed`. Respect `--since` and
cache; on a 500-issue board this is 500 calls and will hit the rate limit.

Rate limit: 5000 requests/hour authenticated. Check with `gh api rate_limit`.

## Jira Cloud

Auth: HTTP Basic with email and API token. REST v3 for issues, Agile 1.0 for boards and sprints —
two different base paths, a routine source of 404s.

```bash
: "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - -G "$JIRA_BASE_URL/rest/api/3/search/jql" \
  --data-urlencode "jql=project = $KEY AND updated >= -90d ORDER BY created ASC" \
  --data-urlencode "fields=*navigable" \
  --data-urlencode "expand=changelog" \
  --data-urlencode "maxResults=100"
```

The older `/rest/api/3/search` (with `startAt` and `total`) is being removed by Atlassian. On the
new endpoint, pass `fields` (the default is ids only; `*navigable` keeps the custom fields) and use a
bounded JQL. Paginate with
`nextPageToken` until a response has none; there is no total, so a read that stopped early is
reported as truncated, never as complete. **Order by a stable field** — an unordered paginated
query can return duplicates and skip items when the data changes mid-read.

The call above shows the request. It does not prove anything when it returns no issues: a wrong
token can get `200` and an empty list. Read through `scripts/jira-read.mjs`, which checks the token
and the project first.

History comes from `changelog.histories[]`, filtered to `items[].field == "status"`. Note that
`expand=changelog` truncates on very long histories; the per-issue
`/rest/api/3/issue/{key}/changelog` endpoint paginates properly when that happens.

Custom fields are per-instance. Resolve by name:

```bash
: "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/field"
```

## Linear

Auth: `Authorization: <LINEAR_API_KEY>` — note there is no `Bearer` prefix for personal API keys.
GraphQL only, at `https://api.linear.app/graphql`.

The key goes in on standard input, never in an argument:

```bash
: "${LINEAR_API_KEY:?not set}" && cfg=$(printf '%s' "$LINEAR_API_KEY" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/header = "Authorization: &"/') && printf '%s\n' "$cfg" | curl -sS --config - -H 'Content-Type: application/json' \
  --data '{"query":"{ viewer { id name } }"}' https://api.linear.app/graphql
```

Keep the credential off the command line in every call you write: no `-u`, no `-H` with a token. Use the guarded `curl --config -` form, or the provider's own tool (`gh`, `glab`).

The query:

```graphql
query($after: String) {
  issues(first: 100, after: $after, filter: { updatedAt: { gt: "2026-06-01" } }) {
    pageInfo { hasNextPage endCursor }
    nodes {
      identifier title url createdAt updatedAt completedAt canceledAt
      state { name type }
      estimate
      cycle { id name startsAt endsAt }
      history(first: 50) { nodes { createdAt fromState { name } toState { name } } }
    }
  }
}
```

`state.type` (`triage`, `backlog`, `unstarted`, `started`, `completed`, `canceled`) is the stable
mapping key — the analogue of Jira's status category. Map on it, never on `state.name`.

## GitLab

Auth: `glab auth login`, checked with `glab auth status`. Call the API with `glab api`, which reads the
stored credential: never put a token in a `PRIVATE-TOKEN` header on a command line.

```bash
glab api "projects/:id/issues?updated_after=$SINCE&per_page=100&page=1"
```

Paginate on the `X-Next-Page` response header rather than incrementing blindly.

History needs two endpoints, and both are required for a correct cycle time:

```bash
glab api "projects/:id/issues/:iid/resource_state_events"
glab api "projects/:id/issues/:iid/resource_label_events"
```

Closed-without-merge is the `cancelled` signal, and GitLab does not model it explicitly — the
convention has to come from a label, which must be recorded in `.emberdoor/tracker.json`.

## Common failure modes

| Symptom | Cause |
|---|---|
| item count differs between runs | unordered pagination |
| impossibly short cycle times | took the latest transition into in-progress instead of the earliest |
| throughput too high | `cancelled` counted as `done` |
| every `estimate` empty on Jira | hardcoded custom field id from another instance |
| 200 response, nothing happened | Slack-style `ok: false` body; not applicable here, but Jira returns 200 with an `errorMessages` array on some endpoints — parse the body |
| sudden 429s | per-issue history calls on a large board with no cache |
