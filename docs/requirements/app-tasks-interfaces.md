# Interfaces of the app's task cycle (2026-12-25)

Text only, except for the contracts of 1.2, whose schemas exist and are marked incubating (slice F3). These are the three interfaces that the slices of the
[plan](app-tasks-plan.md) are written against, so that people can work at the same time without reading each other's code. The reasons are in
[ADR-0013](../adr/0013-merge-to-a-development-branch-then-try.md) and [ADR-0014](../adr/0014-drive-the-installed-claude-code.md), both proposed.

| # | Interface | Made by slice | Used by |
|---|---|---|---|
| 1 | A task, its files in the repository, and its step | F2, F3 | every slice |
| 2 | A platform, and one write on it | F2 (names), W1 (behaviour) | import, taking, creating, merging, publishing, production |
| 3 | The engine that does the work | C1 | every slice marked *Claude* |

**Common rules.** Signatures are in TypeScript notation for reading; the app is JavaScript with comments. Every function returns plain data and never throws for something expected: an expected failure is a value with a `reason`
from a closed list. Text from outside is plain data and never a key of the app's own texts. Times are UTC, `YYYY-MM-DDTHH:MM:SSZ`. An account is `{ provider, accountId }`. Slices use the stand-ins named here in their tests, never a real account.

**How they change.** Until the first release that has the task pages, a change is made here first, in a commit of its own, by whoever owns the interface, and every open slice is told. After that release the two contracts of 1.2 follow the rule for published contracts: a change is a new version.

## 1. A task, its files and its step

### 1.1 The reading copy (`task`, a record of the app, format 1)

It is **not** a contract of the plugins. `tracker-item.v1` has no text, conditions, comments or last value read, and there will be only one `tracker-item.v2`, which milestone M63 decides ([proposal](delivery-cycle-contracts.md)). So the app keeps a record of its own,
through `createRecords` (`desktop/src/services/records.mjs`), and nothing waits for M63.

```ts
interface Task {
  id: string;            // <provider>:<place>#<sourceId>. Two readings of one item give the same id
  // The folder of the task in docs/tasks, and its branches: PRE-70, 70 for a GitHub issue, LOCAL-t7kq4m for a local task.
  // Refused: `..`, a dot or `.lock` at the end, HEAD, and the names that Windows reserves. Git refuses the first four as a branch.
  // ^(?!.*\.\.)(?!.*\.(?:[Ll][Oo][Cc][Kk])?$)(?![Hh][Ee][Aa][Dd]$)(?!(?:[Cc][Oo][Nn]|[Pp][Rr][Nn]|[Aa][Uu][Xx]|[Nn][Uu][Ll]|(?:[Cc][Oo][Mm]|[Ll][Pp][Tt])[0-9])(?:\.|$))[A-Za-z0-9][A-Za-z0-9._-]{0,62}$
  key: string;
  source: {
    provider: 'github' | 'jira' | 'local';
    place: string;       // example/orders, or the Jira site and project; empty for local
    sourceId: string;
    projectItem: string | null;   // the item in a GitHub Project: its status is there, not in the issue
    url: string | null;           // https only; null for local
  };
  fields: {
    title: Field<string>; text: Field<string>; state: Field<string>; assignees: Field<string[]>;   // always there
    priority?: Field<string>; milestone?: Field<string>; labels?: Field<string[]>; conditions?: Field<string[]>;
  };
  comments: { id: string, author: string, at: string, text: string }[];   // at most 500
  unread: string[];      // what could not be read, by name: an attachment, a page of comments. Never silently absent
  readAt: string | null; // null for local
}
/** `read`: the last value read, spelled as on the platform, at most 256 KiB. `base`: what `read` was when the person changed it here. `mine`: their value, not sent yet. */
type Field<T> = { read: T | null, base?: T | null, mine?: T | null };
```

```json example-record=task
{
  "id": "jira:example.atlassian.net/PRE#PRE-70",
  "key": "PRE-70",
  "source": { "provider": "jira", "place": "example.atlassian.net/PRE", "sourceId": "PRE-70", "projectItem": null, "url": "https://example.atlassian.net/browse/PRE-70" },
  "fields": {
    "title": { "read": "Export the bookings of a month" },
    "text": { "read": "The front desk copies them by hand." },
    "state": { "read": "In Progress", "base": "To Do", "mine": "Done" },
    "assignees": { "read": ["5b10a2844c20165700ede21g"] },
    "conditions": { "read": ["The file has one line for each booking"] }
  },
  "comments": [{ "id": "10010", "author": "5b10a2844c20165700ede21g", "at": "2026-12-22T09:10:00Z", "text": "Needed before the end of the month" }],
  "unread": ["attachment: layout.png"],
  "readAt": "2026-12-25T08:00:00Z"
}
```

- A field is **in conflict** when `mine` is there and `base` differs from `read`. The example is one. Both values are shown and the person chooses (REQ-DESK-198).
- `mine` without a conflict is *to be sent*. Nothing sends it without a press (REQ-DESK-199).
- A task on this computer only has `provider: "local"`, a key such as `LOCAL-t7kq4m` (`^LOCAL-t[2-9b-df-hjkmnp-tv-xz]{5}$`), and its values in `read`. Moving it to a platform gives it a new `id`; the old one is kept in the history.
  The `t` is what tells it apart: a Jira key is a project key, a hyphen and a number, so `LOCAL-1` belongs to a Jira project called `LOCAL`; a GitHub issue has a number alone.
- **Two computers of one group (proposed).** A counter would give `LOCAL-t1` to both, and the analyses of both would be in `docs/tasks/LOCAL-t1/`. So the five characters are drawn at random, from a secure source, among 27: digits and small letters
  without vowels, so that they form no word, and without `0`, `1`, `l` and `y`; no server and no name of a computer is needed. That is 14,348,907 keys: with 100 local tasks in a project the chance that any two are the same is about 1 in 2,900.
  To close what is left, the app draws again when the key is already among its own tasks, in `docs/tasks/` or in a branch it knows. The first push of a task's branch must create it: if the platform already has it, the push is refused and the task gets a new key, before anybody approves.
- The source of a task is told by `provider`, never by its key.

### 1.2 Two contracts that the framework reads too

They are in `plugins/emberdoor-core/schemas/`, incubating, with the header and the `description` that the repository asks for; a test compares them with the blocks below. The kernel's own validator reads them, and it knows no reference inside a file: a part that comes twice is written twice.

`approval.v1`: a person's answer, one file for each. It is *stated*: who can write to the repository can write one (ADR-0013, section 4).

```json schema=approval.v1
{
  "type": "object",
  "additionalProperties": false,
  "required": ["schema", "subject", "answer", "by", "ownWork", "at", "enforcement"],
  "properties": {
    "schema": { "const": "approval.v1" },
    "subject": {
      "type": "object",
      "additionalProperties": false,
      "required": ["kind", "id", "version"],
      "properties": {
        "kind": { "enum": ["analysis", "trial"] },
        "id": { "type": "string", "pattern": "^(?!.*\\.\\.)(?!.*\\.(?:[Ll][Oo][Cc][Kk])?$)(?![Hh][Ee][Aa][Dd]$)(?!(?:[Cc][Oo][Nn]|[Pp][Rr][Nn]|[Aa][Uu][Xx]|[Nn][Uu][Ll]|(?:[Cc][Oo][Mm]|[Ll][Pp][Tt])[0-9])(?:\\.|$))[A-Za-z0-9][A-Za-z0-9._-]{0,62}$", "description": "The task for an analysis, the release for a trial" },
        "version": { "type": "integer", "minimum": 1, "description": "Version of the analysis, or number of the try" },
        "document": { "type": "string", "pattern": "^sha256:[a-f0-9]{64}$", "description": "analysis: of the bytes that git stores" },
        "task": { "type": "string", "pattern": "^sha256:[a-f0-9]{64}$", "description": "analysis: of the title, text and conditions as read (1.3)" },
        "commit": { "type": "string", "pattern": "^([a-f0-9]{40}|[a-f0-9]{64})$", "description": "trial: the commit the tried version was built from" }
      }
    },
    "answer": { "enum": ["yes", "no", "withdrawn"] },
    "by": {
      "type": "object",
      "additionalProperties": false,
      "required": ["provider", "accountId"],
      "properties": { "provider": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{0,62}$" }, "accountId": { "type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$" } }
    },
    "ownWork": { "type": "boolean", "description": "true is shown wherever the approval is shown" },
    "at": { "type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$" },
    "enforcement": { "const": "stated" },
    "reason": { "type": "string", "maxLength": 500, "description": "Required by the app for withdrawn. The dialog says that the group will read it" },
    "points": {
      "type": "array",
      "maxItems": 200,
      "description": "trial only: one for each condition. The page never turns an empty one into a yes",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["condition", "answer"],
        "properties": { "condition": { "type": "string", "pattern": "^C[1-9][0-9]{0,2}$" }, "answer": { "enum": ["yes", "no", "not-tried"] } }
      }
    }
  }
}
```

```json example=approval.v1
{
  "schema": "approval.v1",
  "subject": {
    "kind": "analysis",
    "id": "PRE-70",
    "version": 2,
    "document": "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
    "task": "sha256:fcde2b2edba56bf408601fb721fe9b5c338d10ee429ea04fae5511b68fbf8fb9"
  },
  "answer": "yes",
  "by": { "provider": "github", "accountId": "583231" },
  "ownWork": false,
  "at": "2026-12-25T09:30:00Z",
  "enforcement": "stated"
}
```

The kernel's validator has no conditions, so these rules are code, in `plugins/emberdoor-core/lib/contract-rules.mjs`:

- an `analysis` has `document` and `task`; a `trial` has `commit`. Without them nobody knows which version was approved;
- neither has a field of the other;
- only a `trial` has `points`;
- `at` is a time that exists: no 30 February, no hour 24;
- an account, in `by`, `members` and `approvers`, has the form that its platform is known to give. `github` and `gitlab`: a whole number, never a login, which its owner can change and somebody else can take. `jira`: not `unknown`, which Jira answers
  for a damaged record. Its interface description gives no other form than at most 128 characters, so nothing else is refused, and a platform that is not in this list is not checked.
  Read on 2026-12-25: [GitHub](https://docs.github.com/en/rest/users/users), [GitLab](https://docs.gitlab.com/api/users/), [Jira](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json).

**For slices F4 and T8**

- `validate()` applies the schema alone and gives no error for a file that breaks one of these rules. The framework's own entrances apply both: `emberdoor validate`, `contract_validate`, `blackboard_write`, and the hook, which looks only under `blackboard/` and
  so never at `docs/tasks/` or `.emberdoor/tasks.json`. The app cannot import from a plugin, so it writes the rules again and runs the cases of `APPROVAL_RULES` and `LIST_RULES` (`plugins/emberdoor-core/test/task-contract-fixtures.mjs`) against its own reader.
- **Valid does not mean approved.** An `approval.v1` is valid whoever answered: the contract does not know the list. Whether the account is among the approvers on the main branch, whether it is their own work, whether the digests are those of now, and
  whether a later file withdrew it, are decided by T8. Until all four are checked the answer counts for nothing.

`task-rules.v1`: `.emberdoor/tasks.json`, read from the main branch only. A list of approvers that is empty or missing means nobody, never anybody.

```json schema=task-rules.v1
{
  "type": "object",
  "additionalProperties": false,
  "required": ["schema", "members", "approvers"],
  "properties": {
    "schema": { "const": "task-rules.v1" },
    "members": {
      "type": "array",
      "maxItems": 500,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["provider", "accountId"],
        "properties": { "provider": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{0,62}$" }, "accountId": { "type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$" } }
      },
      "description": "The group. Two or more: nobody approves their own work"
    },
    "approvers": {
      "type": "object",
      "additionalProperties": false,
      "required": ["analysis"],
      "properties": {
        "analysis": {
          "type": "array",
          "maxItems": 100,
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": ["provider", "accountId"],
            "properties": {
              "provider": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{0,62}$" },
              "accountId": { "type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$" }
            }
          },
          "description": "Empty means nobody"
        }
      }
    },
    "automatic": {
      "type": "object",
      "additionalProperties": false,
      "description": "Only these can be automatic. An approval, a trial's answer and production have no name here, so a file cannot switch them on",
      "properties": {
        "taking": { "enum": ["ask", "alone-and-tell"] },
        "analysisReady": { "enum": ["ask", "alone-and-tell"] },
        "merged": { "enum": ["ask", "alone-and-tell"] },
        "done": { "enum": ["ask", "alone-and-tell"] }
      }
    },
    "limits": {
      "type": "object",
      "additionalProperties": false,
      "properties": { "openTasksEach": { "type": "integer", "minimum": 1, "maximum": 50 }, "splitAfterDays": { "type": "number", "minimum": 0.5, "maximum": 60 } }
    },
    "analysisLanguage": { "enum": ["en", "it"], "description": "Chooses analysis.md or analisi.md" }
  }
}
```

```json example=task-rules.v1
{
  "schema": "task-rules.v1",
  "members": [{ "provider": "github", "accountId": "583231" }, { "provider": "github", "accountId": "9919" }],
  "approvers": { "analysis": [{ "provider": "github", "accountId": "9919" }] },
  "automatic": { "taking": "alone-and-tell", "done": "ask" },
  "limits": { "openTasksEach": 2, "splitAfterDays": 2 },
  "analysisLanguage": "it"
}
```

The person in Jira and on GitHub is one person with two accounts. Until a project says which go together, only accounts of the forge count for approvals, and an account of Jira is never compared with one of GitHub.

### 1.3 The step

```ts
/** Everything the step depends on, already read. A fact that could not be read is `null`, never a guess. */
interface TaskFacts {
  task: Task;                                   // 1.1
  mapped: string | null;                        // the framework's word for the platform's state; null: the state is not mapped
  analysis: { version: number, document: Sha, blocking: number, missing: string[] } | null;
  approvals: Approval[] | null;                 // every file, oldest first
  taskNow: Sha;                                 // SHA-256 of the canonical JSON of [title, text, conditions], from `read`
  delivery: { state: string, since: string } | null; // from the delivery record. null: no record, or not read
  run: { phase: string, waiting: number } | null;    // from interface 3; always null while the engine is switched off
  me: Account | null;
}

type Step = 'to-do' | 'in-analysis' | 'analysis-ready' | 'in-development' | 'ready-to-merge' | 'merged'
          | 'to-try' | 'ready-for-production' | 'going-out' | 'done' | 'stopped' | 'cancelled';

/** Pure, in desktop/src/core/tasks/step-of.mjs. One main button: `action` is one id or null. */
function stepOf(facts: TaskFacts): {
  step: Step;
  waitsFor: 'me' | 'someone-else' | 'platform' | 'engine' | 'nobody' | 'not-known';
  action: string | null;                        // the id of a panel (below)
  why: [key: string, values: object];           // a text of the app
  lapsed: 'analysis-changed' | 'task-changed' | 'withdrawn' | null;
};
```

| Step | States of the framework it covers | Main button |
|---|---|---|
| `to-do` | `planned`, with or without a person | take, then start the analysis |
| `in-analysis` | `in_analysis` *(new)* | write or read the draft |
| `analysis-ready` | `analysis_ready` *(new)* | approve |
| `in-development` | `assigned`, `in_development`, `in_verification`, `dev_queued`, `in_functional_test`; release `rejected`, after a no | see the result |
| `ready-to-merge` | `mergeable` | merge |
| `merged` | `merged`; release `cut`, and `superseded` or `rolled_back`, after which the task waits for another release | publish for the trial |
| `to-try` | release `in_acceptance` | try |
| `ready-for-production` | release `accepted`, `awaiting_approval`, `approval_expired` | approve production |
| `going-out` | release `deploying`, `verifying`, `rolling_back` | none: waits for the platform |
| `done` | `delivered`, `replaced` (said as such); release `live` | none |
| `stopped` | `blocked`; release `rollback_failed`, which needs a person at once | resume; for the release, open the platform |
| `cancelled` | `cancelled` | none |

A task `in_release` has no step of its own: it takes that of its release. The names are those of `lib/states.mjs` on the delivery branch at `5d139178`, all of them.

When two facts disagree the *earlier* step is shown with the reason. A state this table does not know gives `not-known`, with the native word beside it. Example: a task in development whose text changed after the approval.

```json example-result=stepOf
{ "step": "analysis-ready", "waitsFor": "me", "action": "analysisApproval", "why": ["task.why.lapsed", { "version": 2 }], "lapsed": "task-changed" }
```

**How a slice draws a step.** `definePart` gains one place, `task`. Such a part has `panel: { steps: Step[], order: number }` in place of an icon and a heading, its screen gets `{ taskId }`, and the task page shows it in those steps. `action` is the id of a part. A part is never told about another one.

## 2. A platform, and one write on it

### 2.1 Reading

```ts
/** One for each platform, in the main process. `local` is one too, so no screen asks which platform it has. */
interface TaskPlatform {
  id: 'github' | 'jira' | 'local';
  /** What this account can do here, asked before a button is drawn. A missing right is a sentence, not a failed press. */
  abilities(place: string): Promise<Read<{ account: Account, can: Record<ChangeKind, boolean | 'not-known'> }>>;
  places(): Promise<Read<Place[]>>;                                    // what can be imported from
  list(place: string, filter: Filter, onPage: (n: number) => void, stop: AbortSignal): Promise<Read<Task[]>>;
  read(id: string): Promise<Read<Task>>;                               // directly, never through a search that lags
}
/** `partial` says how far it got. An empty list is `ok` with no items; "could not read" is never an empty list. */
type Read<T> = { state: 'ok', value: T, at: string } | { state: 'partial', value: T, at: string, reason: Reason } | { state: 'not-read', reason: Reason };
type Reason = 'no-network' | 'not-signed-in' | 'no-right' | 'not-found-or-no-right' | 'too-many-requests' | 'unexpected-answer' | 'stopped' | 'too-large' | 'program-missing';
```

### 2.2 Writing: one path

```ts
/** desktop/src/services/tasks/writes.mjs. The only way in the app to change something on a platform. */
interface PlatformWrites {
  /** Reads now and says what would change. Sends nothing. */
  prepare(change: Change): Promise<{ state: 'ready', preview: Preview } | { state: 'no', reason: Reason | 'already-so' | 'changed' | 'not-allowed' }>;
  /** Asks the person in a dialog of the system, or relies on a rule where the kind may have one; reads again; sends each call once; reads back. */
  send(previewId: string): Promise<WriteResult>;
  /** After `unknown`: only reads, and says whether it happened. */
  look(writeId: string): Promise<WriteResult>;
}
```

```json schema=change
{
  "type": "object",
  "additionalProperties": false,
  "required": ["kind", "place", "target", "with"],
  "properties": {
    "kind": { "enum": ["state", "assignee", "create", "comment", "fields", "close", "branch", "commit", "pull-request", "review-request", "merge", "delete-branch", "start-deployment", "answer-deployment", "move-main"] },
    "place": { "type": "string", "maxLength": 200 },
    "target": { "type": ["string", "null"], "maxLength": 300, "description": "The id of a task, a branch, a pull request or a run. null for create" },
    "with": { "type": "object", "description": "By kind, checked by the adapter against a closed list: merge has { head, base, method }, move-main has { commit, expected }" },
    "because": { "type": "string", "maxLength": 100, "description": "A step of an automatic rule, or empty for a press" }
  }
}
```

```json schema=write-result
{
  "type": "object",
  "additionalProperties": false,
  "required": ["writeId", "outcome", "account", "at", "calls"],
  "properties": {
    "writeId": { "type": "string" },
    "outcome": { "enum": ["done", "cancelled", "refused", "partly", "unknown"] },
    "account": { "type": "string", "description": "As shown in the dialog" },
    "at": { "type": "string" },
    "by": { "enum": ["press", "rule"] },
    "calls": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["what", "before", "after", "outcome"],
        "properties": {
          "what": { "type": "string" },
          "before": { "type": ["string", "null"] },
          "after": { "type": ["string", "null"] },
          "readBack": { "type": ["string", "null"], "description": "Absent: not read back, so the outcome cannot be done" },
          "outcome": { "enum": ["done", "refused", "unknown", "not-sent"] },
          "reason": { "type": "string" }
        }
      }
    }
  }
}
```

```json example=change
{ "kind": "merge", "place": "example/orders", "target": "pull/118", "with": { "head": "9fceb02d0ae598e95dc970b74767f19372d61af8", "base": "develop", "method": "squash" }, "because": "" }
```

```json example=write-result
{
  "writeId": "w-0007",
  "outcome": "partly",
  "account": "octocat",
  "at": "2026-12-25T10:00:00Z",
  "by": "press",
  "calls": [
    { "what": "issue", "before": null, "after": "Export the bookings of a month", "readBack": "Export the bookings of a month", "outcome": "done" },
    { "what": "add to the Project", "before": null, "after": "Orders", "outcome": "unknown", "reason": "no-network" },
    { "what": "status", "before": null, "after": "To do", "outcome": "not-sent" }
  ]
}
```

Rules that W1 proves once, for everybody:

- `done` needs a `readBack` equal to `after`. The outcome of the whole is `unknown` or `partly` if one call is.
- After `unknown` nothing is sent until `look` has found out. Resuming sends only the calls that are `not-sent`, or that `look` found not done.
- The kinds `merge`, `start-deployment`, `answer-deployment`, `move-main`, `delete-branch` and `create` never accept a rule: `because` must be empty.
- Approving an analysis and answering a trial are **not** kinds. They go through the service of approvals, which alone holds the function that writes an `approval.v1`, and uses `commit` underneath.
- **git runs nothing of the project.** A commit is made without the working folder: objects written directly, the reference sent with its expected old value, hooks and filters of the repository switched off. A project that refuses unsigned commits refuses these, and the page says so.

The stand-in is `desktop/test/tasks/platform.mjs`: a platform in memory that can answer late, refuse, answer twice, or change a value between two readings. The stand-in for `gh` that exists (`desktop/test/e2e/stand-in-gh.mjs`) is changed once, by F2: it then reads its answers from one file for each slice.

## 3. The engine

```ts
/** desktop/src/core/engine/port.mjs. Nothing outside desktop/src/computer/engine/ knows which program is behind it. */
interface TaskEngine {
  /** Without starting a model. Each piece: 'ok' | 'missing' | 'too-old' | 'not-known'. */
  check(project: string): Promise<{ program: Piece, signedIn: Piece, plugins: Piece, version: string | null }>;
  /** One phase of one task. The caller has already checked the approval. Asks the person before the first run in a project. */
  start(order: PhaseOrder): Promise<{ state: 'started', runId: string } | { state: 'no', reason: EngineReason }>;
  /** The answer comes from a dialog of the system or, for a question with choices, from the page. */
  answer(questionId: string, reply: { allow: boolean } | { choices: Record<string, string> }): Promise<'taken' | 'too-late'>;
  tell(runId: string, text: string): Promise<'taken' | 'over'>;       // to the whole team
  stop(runId: string, when: 'now' | 'after-this-phase'): Promise<void>;
  subscribe(listener: (event: EngineEvent) => void): () => void;
}
type EngineReason = 'switched-off' | 'program-missing' | 'too-old' | 'signed-out' | 'plugins-missing' | 'mode' | 'not-approved' | 'running' | 'declined' | 'failed';
```

```json schema=phase-order
{
  "type": "object",
  "additionalProperties": false,
  "required": ["taskId", "phase", "folder", "team", "materials"],
  "properties": {
    "taskId": { "type": "string" },
    "phase": { "enum": ["draft", "analysis", "analysis-changes", "tests", "code", "checks", "documents", "changes"] },
    "folder": { "type": "string", "description": "The worktree of the task, made by the app. Never the folder where the person works" },
    "team": { "type": "array", "items": { "type": "string" }, "description": "Names of agents of the plugins" },
    "materials": { "type": "array", "items": { "type": "object", "additionalProperties": false, "required": ["what", "outside"], "properties": { "what": { "type": "string" }, "outside": { "type": "boolean", "description": "true: written by somebody else. The adapter marks it as data" } } } },
    "approval": { "type": ["string", "null"], "description": "Path of the approval.v1 that allows it. null only for draft, analysis and analysis-changes" },
    "resume": { "type": ["string", "null"] },
    "limitUsd": { "type": ["number", "null"], "minimum": 0.01 }
  }
}
```

```json schema=engine-event
{
  "type": "object",
  "additionalProperties": false,
  "required": ["v", "runId", "taskId", "seq", "at", "kind"],
  "properties": {
    "v": { "const": 1 },
    "runId": { "type": "string" },
    "taskId": { "type": "string" },
    "seq": { "type": "integer", "minimum": 1 },
    "at": { "type": "string" },
    "kind": { "enum": ["ready", "worker-started", "worker-busy", "worker-ended", "question", "question-closed", "handoff", "waiting-for-service", "quiet", "phase-ended", "run-ended"] },
    "worker": { "type": "object", "additionalProperties": false, "required": ["id"], "properties": { "id": { "type": "string" }, "agent": { "type": ["string", "null"] }, "parent": { "type": ["string", "null"] } } },
    "tool": { "type": "string", "maxLength": 100, "description": "Its name and nothing of what was given to it" },
    "status": { "enum": ["completed", "failed", "stopped", "not-known"] },
    "question": { "type": "object", "additionalProperties": false, "required": ["id", "about"], "properties": { "id": { "type": "string" }, "about": { "enum": ["permission", "choice"] } } },
    "handoff": { "type": "object", "additionalProperties": false, "required": ["file", "valid"], "properties": { "file": { "type": "string" }, "valid": { "type": "boolean" } } },
    "ended": { "enum": ["finished", "stopped", "limit", "signed-out", "no-network", "program-ended", "plugins-missing", "mode", "refused"] }
  }
}
```

```json example=phase-order
{
  "taskId": "jira:example.atlassian.net/PRE#PRE-70",
  "phase": "code",
  "folder": "/Users/example/work/orders-pre-70",
  "team": ["emberdoor-dev:spring-engineer", "emberdoor-quality:test-strategist"],
  "materials": [{ "what": "docs/tasks/PRE-70/analisi.md", "outside": false }, { "what": "text of the task", "outside": true }],
  "approval": "docs/tasks/PRE-70/approvals/1.json",
  "resume": null,
  "limitUsd": null
}
```

```json example=engine-event
{ "v": 1, "runId": "r-3", "taskId": "jira:example.atlassian.net/PRE#PRE-70", "seq": 14, "at": "2026-12-25T10:12:03Z", "kind": "question", "worker": { "id": "t-2", "agent": "emberdoor-dev:spring-engineer", "parent": null }, "question": { "id": "q-1", "about": "permission" } }
```

- **An event has no text of the conversation, no path outside the repository and no input of a tool.** What a question is about is asked for by its id, held in memory, and gone when it is answered.
- `quiet` is sent by the port itself after 60 seconds without news. No screen decides that a worker is still busy.
- `phase-ended` with `completed` is sent only after the document or the commit of that phase was found and passed its check.
- The approval is checked twice: by the caller to draw the button, and by the port before `start`. The second one counts.
- With the engine switched off, `start` answers `switched-off`, and the package holds no other implementation.

The stand-in is `desktop/test/engine/stand-in.mjs`. It replays a list of events with their times: a whole analysis, a question that waits, a crash in the middle, silence, forty workers.
