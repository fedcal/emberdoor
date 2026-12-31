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
    kind?: Field<string>;         // story, bug: the platform's own word. Of a local task 'story' | 'task' | 'bug', which the app translates
  };
  names?: Record<string, string>; // account id -> the name people see, only for the ids in `assignees` and `comments`
  comments: { id: string, author: string, at: string, text: string }[];   // at most 500
  unread: string[];      // what could not be read, by name: an attachment, a page of comments. Never silently absent
  readAt: string | null; // null for local
  notFoundSince?: string; // since when the platform, asked for this very task, does not show it. Never for local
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
    "conditions": { "read": ["The file has one line for each booking"] },
    "kind": { "read": "Story" }
  },
  "names": { "5b10a2844c20165700ede21g": "Maria Bianchi" },
  "comments": [{ "id": "10010", "author": "5b10a2844c20165700ede21g", "at": "2026-12-22T09:10:00Z", "text": "Needed before the end of the month" }],
  "unread": ["attachment: layout.png"],
  "readAt": "2026-12-25T08:00:00Z"
}
```

- A field is **in conflict** when `mine` is there, `base` differs from `read`, and `mine` does too: the same change on both sides leaves nothing to choose. The example is one. Both values are shown and the person chooses (REQ-DESK-198).
- **`mine: null` means that the person emptied the value**, as `''` and `[]` do: it is a value of theirs, in conflict or to be sent like any other. When they changed nothing, `mine` is absent. `read: null` is something else: nobody knows the value (1.3).
- **`notFoundSince` is written only by `read(id)` of that task,** when it answers `notShown: true` (2.1), and the first time stays. Any reading that has the task takes it away. It never says that the task was deleted: it may have been moved, or be out of sight of this account. The copy and what the person wrote stay.
- `mine` without a conflict is *to be sent*. Nothing sends it without a press (REQ-DESK-199).
- A task on this computer only has `provider: "local"`, a key such as `LOCAL-t7kq4m` (`^LOCAL-t[2-9b-df-hjkmnp-tv-xz]{5}$`), and its values in `read`. Moving it to a platform gives it a new `id`; the old one is kept in the history.
  The `t` is what tells it apart: a Jira key is a project key, a hyphen and a number, so `LOCAL-1` belongs to a Jira project called `LOCAL`; a GitHub issue has a number alone.
- **Two computers of one group (proposed).** A counter would give `LOCAL-t1` to both, and the analyses of both would be in `docs/tasks/LOCAL-t1/`. So the five characters are drawn at random, from a secure source, among 27: digits and small letters
  without vowels, so that they form no word, and without `0`, `1`, `l` and `y`; no server and no name of a computer is needed. That is 14,348,907 keys: with 100 local tasks in a project the chance that any two are the same is about 1 in 2,900.
  To close what is left, the app draws again when the key is already among its own tasks, in `docs/tasks/` or in a branch it knows. A branch with a local key goes out only with a merge that a person who works alone starts. That push must create it: if the platform already has the name, it is refused and the page says so.
- The source of a task is told by `provider`, never by its key.
- **`kind`** is absent when the platform has none or it was not read, and the page then says "not known". It is not in `taskNow` (1.3): a story that becomes a bug lapses no approval. In a record: `"kind": { "read": "Story" }` among the fields, `"names": { "5b10a2844c20165700ede21g": "Maria Bianchi" }` beside them, as in the example above.
- **`names` is only for the eye, and only on this computer.** It comes with the answers that the platform gives anyway: no call is made for a name. Everything is compared, sent and approved by account id. An id without a name is shown as it is, marked as the number of an account. When two ids of one task have the same name, both show the id beside it.
  A name goes away with the copy of its task (`forget` of the store), and a new reading replaces them all. It is never written in a file of the project: not in an approval, an analysis, a team, a commit or the order to an agent.
- **A task that is only here is seen by nobody else until it is sent (REQ-DESK-272).** Its analysis, its team and its approval are commits in the repository on this computer, and the app pushes none of them. Where another person has to approve, the task is sent to Jira or GitHub first: until then the answer of T8 is `send-first`, with the button that sends it (W3), and no approval can be asked for.
  When the app cannot tell whether the person works alone, it counts as a group. Who works alone may approve here, as for any task.
- **Sending** gives the task the key of its platform. Its analysis goes into the folder of that key, on a new branch that is pushed, so the group sees it from then on. An approval given under the local key does not count for the new one; the history keeps both keys. While the answer of the platform is not known, the task stays only here and nothing is pushed.

**A project whose folder was renamed or moved.** The store keeps the tasks by folder, so three calls of it are about other folders than the one that is open. Only the service that asks "Is it the same project as before?"
(`desktop/src/services/tasks/former.mjs`) moves tasks with them, and only after a yes in a dialog of the system. `folders` is for reading, for whoever needs it.

```ts
interface StoreOfOtherFolders {                    // part of `tasks.store`, desktop/src/services/tasks/store-folders.mjs
  // Every project that has a list which can be read, whichever is open. `whole` is false when the list was damaged once.
  folders(): Promise<{ folder: string, tasks: { id: string, key: string }[], whole: boolean }[]>;
  // Copies, and deletes nothing. `brought`: how many came. `stays`: the keys of those that could not, below.
  copyFrom(from: string, to: string): Promise<{ brought: number, stays: string[] }>;
  // Deletes in `from` only what `to` has as well.
  dropCopied(from: string, to: string): Promise<void>;
}
```

- `copyFrom` always goes first, to its end. When it fails, what was written is in the list of `to` and nothing is gone from `from`; calling it again brings the rest. `dropCopied` compares again by itself, and can be stopped and called again.
- **A task that is in both:** the one of `to` stays, unless only the one of `from` has changes that were not sent. It `stays` in `from` when both have some, when it is a local task that differs, and when one of the two cannot be read.
- The brought ones go before those that `to` had: the order of the list is the order in which tasks were created, and the page shows the newest local ones first.
- The two that move are the only calls that throw for the disk: the page then says that nothing was deleted.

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
- a yes to an analysis, in a group, of which a version has an address of no known account, counts only with the `reason` that is `STATED` in `desktop/src/core/tasks/may-approve.mjs`: the approver states that they wrote no version, and nobody checked it. This one is a rule of the app and not of the kernel;
- `at` is a time that exists: no 30 February, no hour 24;
- an account, in `by`, `members` and `approvers`, has the form that its platform is known to give. `github` and `gitlab`: a whole number, never a login, which its owner can change and somebody else can take. `jira`: not `unknown`, which Jira answers
  for a damaged record. Its interface description gives no other form than at most 128 characters, so nothing else is refused, and a platform that is not in this list is not checked.
  Read on 2026-12-25: [GitHub](https://docs.github.com/en/rest/users/users), [GitLab](https://docs.gitlab.com/api/users/), [Jira](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json).

**For slices F4 and T8**

- `validate()` applies the schema alone and gives no error for a file that breaks one of these rules. The framework's own entrances apply both: `emberdoor validate`, `contract_validate`, `blackboard_write`, and the hook, which looks only under `blackboard/` and
  so never at `docs/tasks/` or `.emberdoor/tasks.json`. The app cannot import from a plugin, so it writes the rules again and runs the cases of `APPROVAL_RULES` and `LIST_RULES` (`plugins/emberdoor-core/test/task-contract-fixtures.mjs`) against its own reader.
- **An answer dated more than 5 minutes ahead of this computer is a problem.** The reader is given the time of now (`approvalIn(text, now)`). A yes with it does not count and is among the `notValid`, with a sentence about the two clocks; it counts once that time has come. A no or a withdrawal with it is shown with the same sentence and **still stops**, so `of` gives it `valid: true` when nothing else is wrong with it:
  a wrong clock must not keep a yes alive. This is a rule of the app and not of the contract, because the same file passes later: it is not in `contract-rules.mjs`.
- **Answers are never ordered by `at`,** which each computer writes by its own clock. The order is the number in the name of the file, `approvals/<n>.json`, compared as a number: 10 comes after 9. When the number is taken by the time the file is sent, T8 reads again and takes the next one, and never writes over a file.
- **Valid does not mean approved.** An `approval.v1` is valid whoever answered: the contract does not know the list. Whether the account is among the approvers on the main branch, whether it is their own work, whether the digests are those of now, and
  whether a later file withdrew it, are decided by T8. Until all four are checked the answer counts for nothing.

`task-rules.v1`: `.emberdoor/tasks.json`, read from the main branch only. A list of approvers that is empty or missing means nobody, never anybody.

**The main branch is fetched again each time.** Before an approval is judged, and again before one is written, the app asks the remote `origin` for the name of its main branch and fetches that branch into an empty repository. When the remote does not answer, names another branch than the one that
this clone knows, or sends another commit than the one it named, the rules are **not read**: no approval is judged and nothing is written, and an older copy never takes their place. `taskRulesOf` says it with `wasRead: false`, and `state` says why (`not-fetched`,
`main-branch-differs`, or `sign-in-in-address` for an address with a password, which is not used). T8 then throws, so the approvals are
not read either (1.3). A withdrawal is written after the same fetch: to take a yes back, too, the remote has to answer.

**A time in the future** is a problem for the app: an answer whose `at` is more than five minutes ahead of the clock of the computer is not valid. The framework does not check it, because its validation does not know the time.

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
/** Everything the step depends on, already read. A fact that is not there, or could not be read, is `null`, never a guess. */
interface TaskFacts {
  task: Task;                                   // 1.1
  mapped: string[] | null;                      // every word of the framework that the platform's state stands for; null: not mapped
  analysis: { version: number, document: Sha, blocking: number, missing: string[], approvable?: boolean } | null;
  // `approvable`: whether the reader is certain of what it shows (its answer of the same name). No yes is given unless it is `true`; the step does not look at it
  // Every file, in the order of their numbers, judged by the service `approvals` (below). `written: false`: a withdrawal that is only on this computer so far, always last
  // `file`: its path from the folder of the project, as an order names it. A withdrawal that is not written yet has none
  approvals: { file?: string, approval: Approval, valid: boolean, written?: false }[] | null;
  taskNow: Sha;                                 // SHA-256 of the canonical JSON of [title, text, conditions], from `read`
  delivery: { state: string, since: string } | null; // from the delivery record: of a task `in_release`, the state of its release. null: no record, or not read
  deliveryRead?: DeliveryRead | null;           // which answer that was (below). Absent where nothing reads the record, null when the app itself failed
  run: { phase: string, waiting: number } | null;    // from interface 3; always null while the engine is switched off
  me: Account | null;                           // on the platform of this task. Null until somebody gives it (below)
  unread: string[];                             // the facts that are null because nobody could read them
}

interface DeliveryRead {
  answer: 'known' | 'no-record' | 'not-used' | 'not-of-this-project' | 'not-read' | 'damaged' | 'contradictory';  // the last three are in `unread`
  confirmed: true | false | null;               // whether GitHub says the same; null: it was not asked. Only `known` has true or false
  recorded: { state: string, since: string } | null;  // the word of the record, also when it is contradicted
  change: 'merged' | 'open' | 'none' | null;    // the word of GitHub; null: not known
  released?: boolean;                           // of `known`: whether a release of the record ever had the task, so that some of it is merged
  reason: string | null;                        // of `not-read`; `reading`: the answer is on its way, and the window will be told
  problems: { path: string, message: string }[];      // of `damaged`: texts from outside
  readAt?: string;
}

type Step = 'to-do' | 'in-analysis' | 'analysis-ready' | 'in-development' | 'ready-to-merge' | 'merged'
          | 'to-try' | 'ready-for-production' | 'going-out' | 'done' | 'stopped' | 'cancelled';

/** Pure, in desktop/src/core/tasks/step-of.mjs. One main button: `action` is one id or null. */
function stepOf(facts: TaskFacts): {
  step: Step;
  at: Step | null;                              // where it is on the line: the step itself, or for `stopped` and `cancelled` where it was, if a fact says so
  waitsFor: 'me' | 'someone-else' | 'platform' | 'engine' | 'nobody' | 'not-known';
  action: string | null;                        // the id of a panel (below)
  missing: string[];                            // the facts without which no action is offered; then `action` is null, and the page names them in its place
  why: [key: string, values: object];           // a text of the app
  lapsed: 'analysis-changed' | 'task-changed' | 'withdrawn' | null;
  notValid: number;                             // how many answers to this analysis do not count, broken files too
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

A task `in_release` has no step of its own: it takes that of its release. When the release could not be read it stays at `merged`, and `waitsFor` is `not-known`. The names are those of `lib/states.mjs` on the delivery branch at `5d139178`, all of them.

When two facts disagree the *earlier* step is shown with the reason. A state this table does not know gives `not-known`, with the native word beside it. Example: a task in development whose text changed after the approval.

```json example-result=stepOf
{ "step": "analysis-ready", "at": "analysis-ready", "waitsFor": "me", "action": "analysisApproval", "missing": [], "why": ["task.why.lapsed", { "version": 2 }], "lapsed": "task-changed", "notValid": 0 }
```

What counts as a disagreement, and what the main button then is (slice F2):

- **One state of a platform often stands for several steps:** "In Progress" for the analysis and the development, an open issue for all of them until the end. So `mapped` is a list, and the platform agrees when the step of the work is among them.
- **The platform is behind the work:** its step is shown, and the button is `taskSync`, which reads again and brings the two together. Nothing that was already done is offered twice. **The platform is ahead:** the step of the work is shown, with its own button.
- **An approval that lapsed, an answer that is a no, or an analysis with something open** brings the task back only before the merge. From `merged` on the step stays and `lapsed` still says it: nothing pretends to undo a merge.
- **The record's words before development** (`planned`, `in_analysis`, `analysis_ready`) are worked out later from the same files that the app reads itself. When the app has read the analysis, those files count.
- **`blocked` and `cancelled` on the platform** stop a task only before the merge, as in the framework's own table.
- **A platform that says `rollback_failed`** of a task whose work is not there yet is only ahead: the step of the work is shown.

No action is offered on a fact that is absent or was not read (review of F2). The table is `NEEDS` in `steps.mjs`; what lacks a fact has `waitsFor: 'not-known'` where it was `me`:

| Action | Has to be there | May be absent, but not unread |
|---|---|---|
| take | | |
| start again after a stop | | the approvals |
| write or read the analysis | | the analysis |
| approve | the analysis **read whole** (version, digest, open points, missing parts), the approvals, the title, text and conditions of the task | the run |
| bring the two sides together | | the analysis, the approvals, the delivery record, the platform's step, the run |
| merge | the delivery record | the analysis, the approvals, the platform's step, the run. An answer to an analysis that is not there counts as an analysis not read |
| publish for the trial | the delivery record | the approvals, the run |
| try, production | the delivery record | the approvals: one that could not be read may be a withdrawal |

**A delivery record that was not read holds back nothing before the merge** (the maintainer, 31 December 2026): taking, the analysis, the approval, a pause and going on after it work, and the page says that it was not read. A merge, a cancelling and all that comes after the merge take a record that is `known`, confirmed by GitHub and read at that moment.
`tasks.facts.read(id, { fresh: true })` reads it so, and `isConfirmed(facts)` of `core/tasks/delivery-answer.mjs` says whether it is. A cancelling needs more, `isKnownNotMerged(facts)`: GitHub has no change of the task, open or merged, and no release ever had it. Without `fresh` nothing waits for the network: the last answer is given, or `not-read` with the reason `reading`, and `task` is told to the window when there is another. GitHub is not asked and `confirmed` is null: the button may be there, because it only opens the panel that asks. Whoever can push can add a false step to the record, so the merge also asks GitHub for the pull request and its checks, always.

So the word of a platform alone never offers a merge, a publication, a trial or production: a card that somebody moved is not a check that passed. The step is still the platform's, and the reason says that only the platform says it.

**Only a valid yes moves the step.** The service `approvals` (T8) gives this fact and nobody else can: `of(task)` answers each file with `valid`. It is `true` when the file keeps the rules of 1.2, whoever answered could answer by `.emberdoor/tasks.json` **on the main branch**, and it was not
their own work in a group. When the rules could not be read it throws: then the approvals are *not read*, and nobody guesses. `stepOf` compares version and digests with those of now by itself, whatever `valid` says. An answer that is not valid, a yes, a no or a withdrawal, moves nothing.
It is counted in `notValid`, and so is a file that is not an approval at all, which `of` gives as it was read; the page says "Not valid" and how many. One exception: **who said yes can always take it back**, for the version they said yes to, also when they could not say yes now.
`stepOf` sees to it whatever `valid` says, and T8 offers it.

**When git does not say who this person is, nobody knows whether the analysis is their own work.** The page names one of two reasons, and neither is ever taken for "somebody else wrote it":

- `no-author`: git answered, and it has no name or address for this person.
- `author-not-read`: git gave no answer. It is missing, it did not answer in time, it refused, or the folder is no repository.
- Somebody on the list may then not approve when a version of the analysis has only an address. They may when every version has GitHub's numbered address, which says who made it. An answer that has to be signed is refused with the same two reasons.
- **`of(task)` throws `approvals-not-read`** when the rules, the files or a waiting withdrawal cannot be read, and also when one of the answers is this person's and nobody can say whether the analysis is their own work. The answers of others do not depend on it: without one of this person's, `of` gives them as always.
- **When a withdrawal of this person waits, `of` gives it alone** in these cases, instead of throwing: it only stops, so it needs neither the rules nor an author. A waiting withdrawal that cannot itself be read always throws.

**A withdrawal that could not be written holds the app's own steps** (no network, a refusal, an answer that nobody knows). T8 keeps it in the app's data and gives it as the last answer, with `written: false`, until it is in the repository, and on the platform if the yes was there. Until then the app starts nothing for that task: no development, no next phase, no merge, no publication, no production, no step of D7.
A phase that is at work ends as for any approval that lapsed (REQ-DESK-218).

- `lapsed` is `withdrawn` at once. Before the merge the main button is `analysisApproval`, whose panel offers to write it again. From `merged` on `action` is null and `missing` has `withdrawal`; the panel of T8 is there in those steps too, as long as one waits.
- The page says that the others do not see it yet, and that their computers can go on. The app cannot hold what somebody does on the platform.
- Who withdrew can drop it in a dialog, as long as nothing was sent. After an answer that nobody knows, `look` comes first. If T8 cannot read whether one waits, `of` throws, and no action is offered.

**Who gives `me`.** One reader, given by the part that knows the account: `taskTake` (W2), which asks `abilities(place)` (2.1) of the platform of the task, once for each place. Until W2 is there, and whenever it cannot be read, no task of a platform is "mine": the list says for how many it is not known, and never puts them among those of others. A task that is only here is always mine.

- `waitsFor` is `me` when this account may be the one: who may approve is said by the panel, not here. For what the assignee does, it is `me` for an assignee and for a task that nobody has.

The canonical JSON of `taskNow` is `JSON.stringify([title, text, conditions])` of the values in `read`: `null` for one that was not read, and an empty list for a platform that has no conditions.

**How a slice draws a step.** `definePart` gains one place, `task`. Such a part has `panel: { steps: Step[], order: number }` in place of an icon and a heading, its screen gets `{ taskId }`, and the task page shows it in those steps. `action` is the id of a part. A part is never told about another one.
**A page is not an entry in the menu.** The menu has a word for each place where a person goes to look for something, not one for each slice. `tasks` (E-01) and `workspace` (E-31) have one, with `place: 'main'`; a slice gets another only where the approved map draws its page under another entry, as the documents of the project (E-18, T6) under Memory. The other pages have `place: 'page'` and `from`, the id of the part whose entry stays marked while they are shown (a part on the lists, also when it is still empty: then nothing is marked); they have no icon and no word in the menu.
Every page has a way back of its own.

| Page | `from` | Reached from | Back to |
|---|---|---|---|
| `task` (E-08) | `tasks` | a row of E-01; the task opened by E-02 | E-01 |
| `taskImport` (E-02, E-04) | `tasks` | the button "Import" of E-01, which is the main one when there is no task yet | E-01. Without a platform it leads to the Connections |
| `taskStates` (E-03) | `tasks` | E-01, where states without a step are counted | E-01 |
| `analysisWrite` (E-41, E-42, E-43, E-45) | `tasks` | the panel of the analysis (E-40, E-44) and the main button of the task that has none yet | the task (E-08), with the panel of the analysis |
| `engineCheck` (E-37) | `workspace` | a page where a piece is missing: the import from Jira (E-02), the draft (E-06), the start of the development (E-19), the team and the departments (E-34, E-35); and the link "Check the engine" of E-31 and E-35 | the task that is open (E-08), or E-01; the departments (E-35) |
| `worker` (E-32) | `workspace` | a desk or a row of E-31 | E-31 |
| `handoffs` (E-33) | `workspace` | the link "All the passages" of E-31 and E-32; what a worker delivered (E-32) | E-31 |

Until the first of those is built, no page leads to E-37. That is no reason for an entry: the engine is not published before them, and the tests open the page by its id.

The page gives each panel its heading, `<id>.title`. A part that is an `action` has the word of the main button too, `<id>.next`; the button brings the person to the panel. `desktop/docs/add-a-part.md` has the rest.

### 1.4 What a task touches, and its team

**The facts are part of the analysis,** in a table with a mark above it, so the person who approves the analysis approves them too, and a change to them lapses the approval. T7 owns the format. The one list of areas and kinds of code is
`plugins/emberdoor-core/data/task-team.json` (K3): 16 areas.

```markdown
<!-- emberdoor:touches -->
| Area | Answer | Where | Made with |
|---|---|---|---|
| `code` | `yes` | C1, C3; `backend/src/main/java/bookings` | `spring-boot` |
| `customer-data` | `yes` | Risks | |
| `new-personal-data` | `no` | What changes: no new field is kept | |
| `licences` | `not-known` | | |
```

Ids and answers are the same in every language; the app shows them in the person's own.

```ts
/** What both readers of the table return, and what the rule of K3 takes. An area that is absent is not known. */
interface TeamFacts { touches: Record<Area, { answer: 'yes' | 'no' | 'not-known', point: string | null, kinds?: string[] }> }   // point is "Where", kinds is "Made with"
```

| Who writes it | How |
|---|---|
| A person, in T7 | sixteen rows that all begin as `not-known`. Nothing is ticked beforehand, least of all a `no` |
| The analysis of an agent, in K2 | the requirements analyst fills the table; the security architect answers `customer-data`, `new-personal-data` and `access` |

**What counts as evidence**

- `yes` names a condition (`C1`), a section of the analysis or a path of the repository. The text of the task alone is not evidence: it comes from outside, and a sentence in it marked as an order is never the reason for an answer.
- `no` means that somebody looked. For `code` and `customer-data`, whose `no` lets the test writer or the security check go, *Where* must say what was looked at; without it the answer counts as not known. "I found nothing" with no place is not a `no`.
- **Not known** is: `not-known`, an absent row, any other word, the same row twice, no table, two tables, or an analysis that cannot be read. It never lets anybody go, and it is shown. A row whose name has a character that is not a plain letter, digit, `-`, `_` or space (one that is not seen, for example) could be about any area, so beside it a `no` for `code` or `customer-data` is not known. `customer-data: no` beside `new-personal-data: yes` is also not known: the two disagree.
- `kinds` are what the changed code is made with, one for each piece, the most precise name only: `spring-boot`, not also `java`. The file that shows it is in *Where*. `code: yes` without a kind means that who writes it is not known.

**Nobody trusts a saved proposal.** The caller works it out again from the facts each time: C11 to draw it, C5 to show the button and once more just before it starts, and the development playbook of K2 as its first step. All read the table from the bytes whose digest is in the approval.
A proposal from an analysis that is not approved may be looked at and starts nothing. The two readers (T7 in the app, K2 in the plugin) are held together by one file of cases, `plugins/emberdoor-core/test/fixtures/task-touches.json`.

**How the app asks.** It imports nothing from a plugin, so K3 has a program, `plugins/emberdoor-core/scripts/task-team.mjs`, run with the person's Node.js by its full path: one JSON object in, one out, no option from the window.

```ts
type TeamQuestion = { ask: 'proposal', facts: TeamFacts, choice: TeamChoice | null } | { ask: 'analysis-team', depth: 'short' | 'full' | 'deep' };
type TeamAnswer = { format: 1, proposal: Proposal, change: Change | null, check: Check } | { format: 1, agents: { id: string, does: string, available: string }[] } | { format: 1, problem: string };
```

The program looks by itself at which plugins are there. Beside each sentence of its answer is the id it belongs to: the rule for a reason, a lock and what is lost; `no-writer`, `code-not-known` or `kind-not-known` for a gap. `analysis-team` ends with 0 also when somebody of the list is not available: `available` says it for each.
When the program is missing or answers something else, the page says that no team can be proposed.

Its exit code follows the rule of the repository, so a caller that looks only at the code starts nothing by mistake:

| Code | Means |
|---|---|
| 0 | the team is ready: `check.state` is `ok` |
| 1 | the answer is good and the team is not ready; `check` says why |
| 2 | it could not be judged: the answer is a `problem` |

**What is saved is only the person's choice,** `docs/tasks/<key>/team.json`, written with `commit` of interface 2. No file means the team as proposed. Who may push can write this file, so it is checked again like a stranger's: who cannot be removed is still there, every name is a shipped agent, every gap is covered. `task-team.v1` is made by K2, with accounts under the same rules as in `approval.v1`:

```json schema=task-team.v1
{
  "type": "object",
  "additionalProperties": false,
  "required": ["schema", "task", "analysis", "changes"],
  "properties": {
    "schema": { "const": "task-team.v1" },
    "task": { "type": "string", "maxLength": 63, "description": "The key, with the same form as in approval.v1" },
    "analysis": { "type": "string", "pattern": "^sha256:[a-f0-9]{64}$", "description": "The version the choice was made for. With another one the choice is shown and has to be confirmed again" },
    "changes": {
      "type": "array",
      "maxItems": 100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["agent", "change", "by", "at"],
        "properties": {
          "agent": { "type": "string", "pattern": "^emberdoor-[a-z-]{1,40}:[a-z][a-z0-9-]{0,62}$" },
          "change": { "enum": ["added", "removed", "stands-in"] },
          "kind": { "type": ["string", "null"], "maxLength": 41, "description": "stands-in only: the code that has no writer; null when the analysis does not say what it is" },
          "specialist": { "enum": ["no", "not-known"], "description": "stands-in only: no when the kind is named, not-known when it is null. There is no yes" },
          "by": {
            "type": "object",
            "additionalProperties": false,
            "required": ["provider", "accountId"],
            "properties": { "provider": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]{0,62}$" }, "accountId": { "type": "string", "pattern": "^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$" } }
          },
          "at": { "type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$" }
        }
      }
    }
  }
}
```

```json example=task-team.v1
{
  "schema": "task-team.v1",
  "task": "PRE-70",
  "analysis": "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
  "changes": [
    { "agent": "emberdoor-dev:python-engineer", "change": "stands-in", "kind": "go", "specialist": "no", "by": { "provider": "github", "accountId": "583231" }, "at": "2026-12-25T09:40:00Z" },
    { "agent": "emberdoor-legal:privacy-engineer", "change": "added", "by": { "provider": "github", "accountId": "583231" }, "at": "2026-12-25T09:41:00Z" }
  ]
}
```

**Code that nobody shipped can write.** When no shipped agent writes a kind of code:

1. It stays a gap with its name, and the work does not start by itself.
2. A person may knowingly give it to another **shipped** agent. The app suggests nobody and chooses nobody; it says that this agent is not the specialist, and which code is meant.
3. The record says who chose, when, for which code, and that the agent is not the specialist. The page of the team, the brief, the result and the history repeat it. The gap is covered and not gone.
4. **A generic agent is never proposed or accepted,** in no field and by nobody: only a name in the table of departments is.
5. Who stands in writes that code, so the same agent cannot be among those who check it, and an agent without the tools to edit files is refused.
6. The tests of that code have an owner, named in `check.covered[].tests`: whoever tests all the code that changes (the `e2e-engineer`, when a journey is touched), or else the one who stands in.
7. `code-reviewer` joins the team as a second reader, with the id `stand-in-is-read-by-another` in `change.called`. A person can remove it, as for a specialist who writes the tests too; then `check.covered[].reads` is `null`.

A writer who *is* shipped but switched off or not installed is another case: named, with the way to switch the department on, and nobody stands in. When the analysis does not say what is touched, the page says that no team can be proposed, and offers to go back to the analysis or to start from
the base group: who writes the tests, who writes the code (an open place that the person fills, with `kind: null`), and the security check, which stays.

**Words.** The plugin is English and gives ids. The Italian and the English that the app shows are C11's, in `src/parts/team/words.mjs`: `team.rule.<id>` with `.why`, `.unknown`, `.lock` and `.loses`, `team.area.<id>`, `team.gap.<id>`, and one for each department in `src/parts/departments/words.mjs`. The app never
takes a sentence apart. An id it does not know, from a newer plugin, is shown with the plugin's own sentence, marked as English. A test reads `task-team.json` and fails when an id has no text. An id never changes its meaning: another rule gets another id.

### 1.5 The proofs of the conditions

Slice K6. The analysis says which proofs are planned; `docs/tasks/<key>/proofs.json` says where they are, so that R1 can put a condition next to its proof. The phase of `develop-task` that writes the tests writes the file (`documents` for a task without code), and `code` and `changes`
correct it when a test moves. It is committed with the work, so each commit has its own.

**The file never says that something passed.** It has no field for a result. A result comes only from a check that ran on that very commit. What an agent writes in `name` and `reason` is shown as the words of an agent.

```json schema=task-proofs.v1
{
  "type": "object",
  "additionalProperties": false,
  "required": ["schema", "producedBy", "task", "analysis", "conditions"],
  "properties": {
    "schema": { "const": "task-proofs.v1" },
    "producedBy": { "type": "string", "minLength": 1, "maxLength": 100, "description": "The skill or the agent that wrote it" },
    "task": { "type": "string", "maxLength": 63, "description": "The key, with the same form as in approval.v1" },
    "analysis": {
      "type": "object",
      "additionalProperties": false,
      "required": ["version", "document"],
      "description": "The version whose conditions these are, with the words of approval.v1",
      "properties": {
        "version": { "type": "integer", "minimum": 1 },
        "document": { "type": "string", "pattern": "^sha256:[a-f0-9]{64}$", "description": "The digest of its bytes" }
      }
    },
    "conditions": {
      "type": "array",
      "minItems": 1,
      "maxItems": 999,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["id", "proofs"],
        "properties": {
          "id": { "type": "string", "pattern": "^C[1-9][0-9]{0,2}$" },
          "proofs": {
            "type": "array",
            "minItems": 2,
            "maxItems": 40,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": ["of", "kind"],
              "properties": {
                "of": { "enum": ["code", "product"], "description": "Which of the two proofs of the analysis: that of the code, or that in the product" },
                "kind": { "enum": ["test", "by-hand", "none"] },
                "file": { "type": "string", "minLength": 1, "maxLength": 400, "description": "From the folder of the project, the one with docs/tasks, with /. The file of the test; for by-hand, the file with the steps, when there is one" },
                "name": { "type": "string", "minLength": 1, "maxLength": 300, "description": "test: the name of that one test, letter for letter as it stands in the file. by-hand: what a person does" },
                "command": { "type": "string", "minLength": 1, "maxLength": 500, "description": "test only: the command that runs it. Nothing starts it from here" },
                "reason": { "type": "string", "minLength": 1, "maxLength": 1000, "description": "none only: why there is no proof" }
              }
            }
          }
        }
      }
    }
  }
}
```

```json example=task-proofs.v1
{
  "schema": "task-proofs.v1",
  "producedBy": "develop-task",
  "task": "PRE-70",
  "analysis": { "version": 2, "document": "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae" },
  "conditions": [
    { "id": "C1", "proofs": [
      { "of": "code", "kind": "test", "file": "test/bookings/test_move.py", "name": "test_move_to_free_time", "command": "python -m pytest test/bookings/test_move.py" },
      { "of": "product", "kind": "by-hand", "name": "Move a booking to tomorrow" }
    ] },
    { "id": "C2", "proofs": [
      { "of": "code", "kind": "test", "file": "test/bookings/test_move.py", "name": "test_move_to_taken_time", "command": "python -m pytest test/bookings/test_move.py" },
      { "of": "product", "kind": "none", "reason": "Two people at once cannot be tried by hand" }
    ] }
  ]
}
```

What the schema cannot say is in `lib/contract-rules.mjs`, so every place that checks a contract refuses it:

| Rule | |
|---|---|
| a condition is there once | an id that comes twice is refused |
| both proofs are spoken of | each condition has at least one with `of: code` and one with `of: product` |
| `test` | has `file`, `name` and `command`, and no `reason` |
| `by-hand` | has `name`, may have `file`, and has neither `command` nor `reason` |
| `none` | has only `reason`, which says more than "none", and is the only one for its `of` |
| a path stays inside the project | no `/` at the start, no `\`, no `:`, no part that is empty, `.`, `..` or `.git` |
| what is not seen is refused | no control or invisible character in `file`, `name`, `command` and `reason` |

**The program that compares it** knows the analysis, which the rules do not. R1 runs it with the person's Node.js by its full path, in the folder of the project, as the program of 1.4:

`node plugins/emberdoor-core/skills/develop-task/scripts/proofs.mjs <key> [--commit <the whole id>]`

Without `--commit` it is the commit that is open there. It reads what git stores at that commit, never the disk. It writes nothing, and it never starts a `command`. One JSON object comes out:

```ts
type ProofsAnswer = {
  format: 1, state: 'complete' | 'lacking' | 'not-judged', task?: string, commit?: string, file?: string,
  analysis?: { path: string, document: string, version: number | null },   // as they are at that commit. null: not known
  problems: { id: string, text: string, condition?: string, of?: 'code' | 'product' }[],
  conditions: { id: string, proofs: (Proof & { state: 'found' | 'not-found' | 'not-known' | 'by-hand' | 'none' })[] }[],   // those of the analysis, in its order
  notChecked: { id: string, text: string }[],
};
```

| Exit | `state` | |
|---|---|---|
| 0 | `complete` | every condition of that version is there once, no other is, and every test that is named is in its file |
| 1 | `lacking` | `problems` says what |
| 2 | `not-judged` | git, the commit or a file could not be read. It is never taken for a yes |

- The ids in `problems`: `no-proofs`, `proofs-damaged`, `proofs-of-another-task`, `proofs-of-another-version`, `no-analysis`, `two-languages`, `other-name`, `not-a-plain-file`, `analysis-not-text`, `analysis-without-conditions`, `condition-missing`, `not-in-the-analysis`, `no-such-file`, `no-such-test`, `file-not-read` and `could-not-judge`. With the first four, `conditions` has every id of the analysis with no proofs: those are "not proven".
- **`found` means that the name stands in that file at that commit, as a whole name. It is no result.** A test that is skipped, commented out or empty is found too. R1 says "proven" only when a check that ran on the same commit gives the result of that test, and otherwise "not proven", with the proof that is named.
- `notChecked` always has `result`. It has `version` when the branch of the analysis is gone, never had this text, or its history is not whole: the digest then says alone which version it is. When the branch is there, the number is compared too.

## 2. A platform, and one write on it

### 2.1 Reading

```ts
/** One for each platform, in the main process. `local` is one too, so no screen asks which platform it has. */
interface TaskPlatform {
  id: 'github' | 'jira' | 'local';
  /** What this account can do here, asked before a button is drawn. A missing right is a sentence, not a failed press. */
  abilities(place: string): Promise<Read<{ account: Account, can: Record<ChangeKind, boolean | 'not-known'> }>>;
  places(): Promise<Read<Place[]>>;                                    // what can be imported from
  /** How many tasks each choice has, before the import. null: not known, and the page says so; never an estimate, never 0 in its place. A platform may leave `count` out. */
  count?(place: string): Promise<{ recent: number | null, all: number | null }>;
  /** `onPage` is called after each page, before the next is asked for, and is waited for. When it fails, the reading stops and `list` rejects. */
  list(place: string, filter: Filter, onPage: (page: Page) => Promise<void>, stop: AbortSignal): Promise<Listed>;
  read(id: string): Promise<Read<Task>>;                               // directly, never through a search that lags
}
/** `id` is what `list` takes. The page says the kind in words: two boards and a repository can have one name. */
type Place = { id: string, name: string, kind: 'project' | 'issues' | 'jira-project' };
/**
 * `recent`: open, and touched in the last 90 days. `from`: the `next` of an earlier answer or the `from` of a page, for the same place and `much`. Whoever keeps it does not look into it.
 * `known`: the ids of this place that are kept here already. Those outside the choice are given with their record too, so that a task that was closed is updated.
 * `since`: when the oldest of them was read. Changes are asked from then on when that is further back than the 90 days. Without `from` only.
 */
type Filter = { much: 'recent' | 'all', from?: Cursor | null, known?: string[], since?: string | null };
/** One page. `tasks`: those of this page that are in the choice. `read`: how many such tasks this reading has given so far. */
type Page = {
  tasks: Task[]; read: number;
  /** Each thing received, in its order: also what is not a task of the choice. Absent where the platform cannot tell. */
  entries?: Entry[];
  /** Where this page was asked from. Given back as `filter.from` it brings this page again: for when it could not be kept. */
  from?: Cursor;
};
/** `key`: what tells one thing in this list from another (an issue number, the item of a Project), null when it has none. `task`: the record, for `task` and `outside`; else null. */
type Entry = { key: string | null, kind: 'task' | 'outside' | 'duplicates' | 'drafts' | 'leftOut' | 'unseen', task: Task | null };
/** What became of everything received. `next`: where to go on from, null at the end. `until`: when a limit of the platform ends. */
type Cursor = object;   // only the adapter that made it can read it
type Rest = { received: number, duplicates: number, drafts: number, leftOut: number, outside: number, unseen: number, next: Cursor | null, until: string | null, moved?: true };
type Listed = Read<Task[]> & { rest?: Rest };   // there for `ok` and `partial`
/**
 * `partial` says how far it got. An empty list is `ok` with no items; "could not read" is never an empty list.
 * `detail` (added on 2026-12-25 with J2): from a closed list of the adapter; the app has a sentence for each. For Jira it tells apart the program that is missing, the name of the key that is missing and the key that is refused.
 * `notShown`: only from `read(id)`, with `not-found-or-no-right`. The platform was asked for this very task, in a place that the account can read, and does not show it.
 */
type Read<T> = { state: 'ok', value: T, at: string } | { state: 'partial', value: T, at: string, reason: Reason } | { state: 'not-read', reason: Reason, detail?: string, notShown?: true };
type Reason = 'no-network' | 'not-signed-in' | 'no-right' | 'not-found-or-no-right' | 'too-many-requests' | 'unexpected-answer' | 'stopped' | 'too-large' | 'program-missing';
```

**What is read is kept page by page,** in the one store of the tasks, that of T1 (`services/tasks/store.mjs`): `entries()` gives `{ tasks: [{ id, key }], whole }`, `read(id)` one record, `save(tasks)` takes a list of whole records. The import saves in `onPage`, so what was read before a stop, a crash or a lost network is there.

- A task that is there already is read first, and what the person changed in it stays (`mine`, `base`).
- One that is there and cannot be read (`task-damaged`) is left as it is, counted by itself and named. It does not stop the others.
- `save` answers `{ repaired: [id], refused: [{ id, key, problems }] }`. A record that is not whole is refused alone and the others are written, so **whoever saves looks at `refused`**. Names of nobody in the record are taken out, and its id is in `repaired`.
- With `entries` the import counts each `key` once, also over several readings. Without them it keeps `tasks`, and takes the other counts from `rest`.
- An entry `outside` updates a task that is kept here, and never adds one.
- `next` of a reading that was cut is the last page that was read, not the one after it: what moved in between is read again, and not lost.
- **A list that changed during the reading is never `ok`,** and the import never says "finished". When something is deleted or leaves the list, what follows moves up, and one task can fall between two pages. The adapter looks for it at each page after the first (T2: is the last thing of the page before still at its place?).
  Then the answer is `partial`, with the reason `unexpected-answer`, `rest.moved` and a `next` from which nothing is missing. The page says that the list changed and offers to go on. Only a reading that saw no change to its end is `ok`.
- `received` is the sum of the new, those already present, the damaged, and the five other counts. `drafts` of a Project are counted and not imported: they have no number to call them by.
- The import tells `tasks` after each page that it kept, so the list grows while the import goes on.

### 2.2 Writing: one path

```ts
/** desktop/src/services/tasks/writes.mjs. The only way in the app to change something on a platform. */
interface PlatformWrites {
  /** Reads now and says what would change. Sends nothing. `task` is the id of the task it is for, when `target` is not that id: a branch, or a new task. */
  prepare(change: Change, about?: { task: string }): Promise<Prepared>;
  /** Asks the person in a dialog of the system; reads again; sends each call once; reads back. A second press on the same preview gets the same answer. */
  /** `stillAllowed` is asked after the yes and before anything leaves. Anything but true, or an error, is `refused` with `changed`, `changed-since`. */
  send(previewId: string, options?: { stillAllowed?: () => Promise<boolean> | boolean }): Promise<WriteResult>;
  /** After `unknown`: only reads, and says whether it happened. `historyNotRead`: some lines, or all, of the history of the task could not be read, so `candidates` may have numbers of earlier writes. The page says it. */
  look(writeId: string): Promise<WriteResult & { historyNotRead?: true }>;
  /** What is left of a write that ended half way: a new preview, with the same writeId, of the calls that are proven not to have arrived. */
  resume(writeId: string): Promise<Prepared>;
  /** The writes that are not over, also after a restart. `not-read`: the list on the disk cannot be read, and nothing is sent. */
  open(): Promise<{ state: 'ok', writes: (WriteResult & { task: string | null, kind: ChangeKind, place: string })[] } | { state: 'not-read' }>;
  /** The way out when `look` cannot tell: the person looked on the platform and says so in a dialog. Sends nothing. null: a list that cannot be read. */
  letGo(writeId: string | null): Promise<'let-go' | 'cancelled' | 'too-early' | 'still-running' | 'not-there'>;
  /**
   * The person says that one of the `candidates` is what was sent. Looks again first, and asks in a dialog. Sends nothing. `said`: the call is `done` with `made` and `saidBy`.
   * `ended`: a look has found out by itself. `gone`: the platform does not show that one now. `taken`: it is of another task here; `taken-not-known`: that could not be read.
   */
  itIsThis(writeId: string, candidate: string): Promise<{ answer: 'said' | 'ended' | 'cancelled' | 'gone' | 'taken' | 'taken-not-known' | 'still-running' | 'not-kept' | 'not-there', result: (WriteResult & { historyNotRead?: true }) | null }>;
}
type Prepared = { state: 'ready', preview: Preview } | { state: 'no', reason: Reason | 'already-so' | 'changed' | 'not-allowed', detail?: string, writeId?: string };  // writeId: the write to look at first, with the detail one-is-unknown
interface Preview {
  id: string; writeId: string; task: string | null;
  account: string;                  // the one that will write, as in the dialog
  change: Change;                   // what was asked for, whole
  calls: PlannedCall[];             // what will be sent, in this order
  done: number;                     // how many calls of this write are done already: more than 0 only after `resume`
}
/** `more` is what goes with it and is not in `after`: the text of a new task, the files of a commit. `name` is from a closed list, with a text of the app. */
type PlannedCall = { what: string, before: string | null, after: string | null, more?: { name: string, value: string }[] };
```

**The page draws the whole preview.** The dialog has room for some lines. It says the account, the place, each change, and as much of a long text as fits, then how much is missing and that the page has it all. So whoever draws `preview` shows every `before`, `after` and `more` to the last character, with the marks of `plain.mjs` for those that are not seen.

```json schema=change
{
  "type": "object",
  "additionalProperties": false,
  "required": ["kind", "place", "target", "with"],
  "properties": {
    "kind": { "enum": ["state", "assignee", "create", "comment", "fields", "close", "branch", "commit", "pull-request", "review-request", "merge", "delete-branch", "start-deployment", "answer-deployment", "move-main"] },
    "place": { "type": "string", "maxLength": 200 },
    "target": { "type": ["string", "null"], "maxLength": 300, "description": "The id of a task, a branch, a pull request or a run. null for create" },
    "with": { "type": "object", "description": "By kind, checked by the adapter against a closed list: merge has { head, source, base, method }, where head is the commit and source and base are the names of the two branches, move-main has { commit, expected } and the main branch as target, start-deployment and answer-deployment name their { environment }. Without source, base, environment or target the change is refused: nobody could tell what it holds" },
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
          "readBack": { "type": ["string", "null"], "description": "Absent: not read back, so the outcome cannot be done, unless saidBy says that a person decided it" },
          "outcome": { "enum": ["done", "refused", "unknown", "not-sent"] },
          "reason": { "type": "string" },
          "detail": { "type": "string", "maxLength": 60, "description": "From a closed list of the adapter; the app has a sentence for each. by-anybody: it is as asked, and another person may have done it" },
          "made": { "type": ["string", "null"], "maxLength": 300, "description": "What the call created: the key of a new task or the id of a comment. Kept also when the outcome is unknown" },
          "candidates": { "type": "array", "minItems": 1, "maxItems": 10, "items": { "type": "string", "pattern": "^\\w[\\w./#-]{0,99}$" }, "description": "With unknown only: the numbers of things that look like this one and may be others. The page shows them with their links, for the person to look at. The app concludes nothing from them, also when there is only one. With the detail too-many there are more" },
          "saidBy": { "enum": ["person"], "description": "With done only: a person said that made is the thing that was sent. The app has no proof of it, so there is no readBack, and no page may call it proven or read again" }
        }
      }
    }
  }
}
```

```json example=change
{ "kind": "merge", "place": "example/orders", "target": "pull/118", "with": { "head": "9fceb02d0ae598e95dc970b74767f19372d61af8", "source": "feature/70-export", "base": "develop", "method": "squash" }, "because": "" }
```

```json example=write-result
{
  "writeId": "w-5f0c9a52-6d0e-4c43-9b3f-2f1f4f1f7a10",
  "outcome": "partly",
  "account": "octocat",
  "at": "2026-12-25T10:00:00Z",
  "by": "press",
  "calls": [
    { "what": "issue", "before": null, "after": "Export the bookings of a month", "readBack": "Export the bookings of a month", "outcome": "done", "made": "70" },
    { "what": "project", "before": null, "after": "Orders", "outcome": "unknown", "reason": "no-network" },
    { "what": "status", "before": null, "after": "To do", "outcome": "not-sent" }
  ]
}
```

`detail` and `made` were added to `write-result` on 2026-12-25 for J1. W1 wrote them as code, and added `resume`, `open`, `letGo`, `Preview` and the port below on the same day, and then `candidates`, `known` and the `source` of a merge. W3 added `place` to what `open` says, and `itIsThis` with `saidBy`, which the maintainer approved on 2026-12-25.

**What a platform gives W1.** One object for some kinds, found under its adapter: `githubWrite`, `githubMerge`, `githubDeploy`, `githubProduction`, or `jiraProgram.writes`. It keeps nothing and never asks the person.

```ts
interface PlatformWriter {
  provider: 'github' | 'jira';
  kinds: ChangeKind[];
  newId(): string;                              // random, 16 characters or more
  isRunning(program: number): boolean;          // whether a program of an earlier start of the app is still there
  /** Reads, and says the calls that are left after those in `done`, always in the same order. Sends nothing. */
  plan(job: { change: Change, writeId: string, task: string | null, done: WriteCall[] }): Promise<{ state: 'ready', account: { accountId: string, name: string }, calls: PlannedCall[] } | { state: 'no', reason, detail? }>;
  /** Sends one call once, and reads it back. `started` is told the number of the program that can still send. It answers when that program has ended. */
  write(job: OneCall, started: (program: number) => void): Promise<CallAnswer>;
  /** Only reads. `not-sent` needs a proof. */
  look(job: OneCall & { known: string[] }): Promise<CallAnswer>;   // known: the `made` of other writes in this place, which are not what is looked for
}
type OneCall = { change: Change, writeId: string, account: { accountId: string, name: string }, done: WriteCall[], call: PlannedCall, sentAt: SentAt };  // SentAt: 2.3
type CallAnswer = { outcome: 'done' | 'refused' | 'unknown' | 'not-sent', before?, readBack?, reason?, detail?, made?, candidates? };
```

`with` of the kinds that GitHub has with W1. Accounts are the numbers of the platform, and `item` and `project` the ids that the reading of a Project gave:

| Kind | `target` | `with` |
|---|---|---|
| `state` | a task | `{ item, from, to }`. `item: null`: the issue itself, `open` or `closed` |
| `assignee` | a task | `{ from, to }`, two lists: `to` takes the place of all who are there |
| `comment` | a task | `{ text }` |
| `fields` | a task | `{ title?, text?, labels? }`, each `{ from, to }`. One call for each |
| `close` | a task | `{ reason }`: `completed` or `not_planned` |
| `create` | null | `{ title, text, project, kind?, assignee? }`, with `project: null` or `{ id, status }`. `kind` is the name of one of the types that the repository has now, `assignee` the number of one account; null or absent sends none |
| `branch` | a branch | `{ commit }`, which the platform has already |
| `commit` | a branch | `{ commit, expected, base }`: a commit made on this computer by `gitObjects`. `expected` is where the branch is on the platform, or null for a new one, which starts at `base`. **It is exactly one commit after that**: several, or one that joins two branches, are refused, because only the last state of the files would be shown. Several saved versions are sent one by one, each with its own yes |

**The kind of a new task (W3, 2026-12-25).** GitHub takes it as `type`, by its name, in the same call that makes the issue, and *drops it without a word* for an account that may not push (docs.github.com, rest/issues/issues, version 2026-03-10). So a `kind` is planned only for an account that may push and when the repository has that type switched on, it is shown with the title and the text, and the task is `done` only when the type is read back. A type is never guessed from `story`, `task` or `bug`: the person chooses from the list of the repository. Where that list cannot be read, none is sent, and the page says so.

**Who has a new task (W3, 2026-12-25).** `assignee` follows the same rules, because GitHub drops it in the same way: only for an account that may push, and only a person that the platform says can be assigned (`cannot-be-assigned`). The preview shows the name of the account, that name is what is sent, and the task is `done` only when the account is among those who have it. Other people that a rule of the repository added change nothing.

A branch is written only when its name carries the key of the task, and never when it is the default one. **One exception, for the kind `commit` alone:** the branch of the delivery record, `emberdoor/delivery`, when it is there already and the commit adds one new file, `decisions/<release>/<n>.json`. Anything else there is `not-an-answer`.

Rules that W1 proves once, for everybody:

- `done` needs a `readBack` equal to `after`. The only other `done` is that of `itIsThis`, which has `saidBy` and no `readBack`; no adapter can answer it. The outcome of the whole is `unknown` or `partly` if one call is.
- After `unknown` nothing is sent for that task, nor for that thing on the platform, until `look` has found out or the person has let it go. The rest of the app goes on writing (changed on 2026-12-25: before, it stopped everything). A new task that is unknown has no name on the platform yet, so it also stops every other new task in the same place, unless both say their own local task and have different titles. When the list of the open writes cannot be read, nothing at all is sent. Resuming sends only the calls that are `not-sent`, or that `look` found not done.
- **A task of this computer is made once** (agreed on 2026-12-25). As soon as one `create` for a `local:` task has a `made` in its first call, by the history of the task or by the list of the open writes, every other `create` for that task is refused, in every place and on every platform. It is asked at the preview, before the dialog and before each call.
  The answer is `not-allowed` with one of two details:
  - `made-already`: it has a number. The page shows that number and offers no second write.
  - `made-not-known`: the history of the task could not be read, so it may have one. Nothing is sent. The person looks on the platform, and can write the task anew.
  `resume` of the write that made it goes on, because its calls that are done count. An `unknown` write that never had a number and was let go does not count: the person has said that they looked.
- **A new task on GitHub that is not as it was sent is `unknown`, and keeps its number.** The reason is `changed`, and the detail names what is different: `text-differs`, `kind-differs`, `person-differs`, or `several-differ` for more than one. When the title is another one it stays `read-back-differs`. The page says that the task was made, with its number.
- **`because` is the name of a rule, and never a yes** (D7). The names are the four of `automatic` in `task-rules.v1`. Only `taking` lets something go, for `assignee` and `state` (REQ-DESK-195): what the other three are about is not decided. Any other name, or another kind, is refused with `no-rule`, and what only a person does with `never-by-rule`.
  When it is sent, the service `automatic` fetches the rules from the main branch and says whether it goes without the dialog. Then `by` is `rule`. In every other case the dialog asks as for a press, and `by` is `press`. The rest of the path is the same: the second reading, one call once, the reading back and the history.
- **A rule moves a card only from what was read for that change** (agreed on 2026-12-25). The parts of the service, all in `desktop/src`:

```ts
/** computer/tasks/main-branch-file.mjs. Every name out of one fetch and one commit. `read(project, name)` stays as it was: its tracker.json may be an older copy. */
latest(project: string, names: ('tasks.json' | 'tracker.json')[]): Promise<Record<string, Found>>;
/** core/tasks/automatic.mjs, pure. `maps` is the answer of mapsOf. `people` are the ids of who has the task now, null when that is not known. */
howOf(given: { rules, kept, change: Change, task: string, account: string, maps, people: string[] | null }): 'alone' | 'first' | 'ask';
/** services/tasks/automatic.mjs. `githubRead` took the place of `delivery`: the delivery file of this computer never decides here. */
createAutomatic(given: { dataStore, project, mainBranchFile, githubRead, tasks: { writes }, now? });
```

  A `state` goes by itself only out of a state that `tracker.json` matches to "to do" and to no other step, only to the one of the step, only when its `provider` is the platform of the task, and only when the person has the task and nobody else does. A card without a state asks. On Jira every change asks. What is not known asks.
- **Whoever sends the `state` of a taken task reads who has it once more right after**, by a rule and by a press, because the write of a state does not look at it. When they are others, or it could not be read, the page says so and does not say that the task is the person's. Nothing is undone. `taskTake.take` answers it in `holders`: the names, or null for not read, and absent when nothing changed.
- `account` of the reading before the dialog, of the reading after it, and of the platform's answer are one, or the write is not `done`.
- `not-sent` needs a proof: nothing left the computer, or nothing arrived. Everything else is `unknown`, and an `unknown` write is never sent again by itself. An adapter that ended without an answer is `unknown`.
- **A `look` on GitHub says `not-sent` only of a value for which GitHub shows when it was last touched**: a state, people, a title, a text, labels, a status. A comment, a new task, a branch, a commit and a place in a Project may have been there and be gone again, so a look finds them or answers `unknown`. For a comment and a new task W1 holds this for every platform: a `not-sent` of a look becomes `unknown`, `not-seen`.
- **Nothing is recognised by its words, its account and its time.** GitHub keeps no mark of ours, so a comment or a new task whose number was never told stays `unknown`, also when one that looks the same is there: its number is in `candidates`, never in `made`. **Only a person can say that one of them is it** (`itIsThis`): one that the platform shows at that moment and that is of no other task here. The history says who said so, and nothing is sent. Numbers that other open writes, or earlier ones of the same task, have as `made` are left out. A call that has a `made` did arrive, and is never `not-sent`, whichever the platform. A look by another account than the one of the write answers `unknown`.
- **One write at a time for each task**, and for each `writeId` of a new one, also across a restart of the app: W1 has seen the program of the earlier write end before the next one starts. No adapter can see another run of itself, so only W1 can hold this.
- W1 keeps on disk a list of the attempts of each `writeId`. The time of an attempt is saved *before* the adapter is started. **A `look` is not an attempt** and is never saved (2.3).
- The kinds `merge`, `start-deployment`, `answer-deployment`, `move-main`, `delete-branch` and `create` never accept a rule: `because` must be empty.
- Approving an analysis and answering a trial are **not** kinds. They go through the service of approvals, which alone holds the function that writes an `approval.v1`, and uses `commit` underneath.
- **git runs nothing of the project.** A commit is made without the working folder: objects written directly, the reference sent with its expected old value, hooks and filters of the repository switched off. A project that refuses unsigned commits refuses these, and the page says so.

**What an `unknown` write holds.** Only its task and its item on the platform; everything else goes on. If it held the whole app, one card that does not answer would stop the work on every other task.

- The **task** is the `task` of the preview. The **item** is `place` and `target`. For `merge` the branch that receives it (`with.base`) and the one that it comes from (`with.source`) are items too, also when no task was said, for `start-deployment` and `answer-deployment` the environment, for `move-main` the main branch: several tasks share these, and a second write would start from a state that nobody knows. Two writes for one item are never under way together either, also when they are for two tasks.
- A `create` has no item yet, so it holds every `create` in that `place`: a second one could be the same task twice, and nobody could tell. Only two that each name their own local task, and that have different titles, can go side by side. Letter case and spaces around a title make no difference.
- What is held is refused by `prepare`, and again by `send` and `resume`, with the detail `one-is-unknown`, and the page names the write that has to be looked at. Reading is never held.
  That write can be of another project, because the list is one for all of them. `taskCreate.prepare` and `.prepareParts` then add `elsewhere`, the folder of the project that has its task, and the page says to open it. Without `elsewhere` the open project has the task too, or no folder is known to have it. From another project a person can `look` and `letGo`; `resume` and `itIsThis` are refused there.
- It ends with `look` or with `letGo`. No time ends it. An attempt that lies more than five minutes in the future was saved with a wrong clock: its time is not known. Then no look says `not-sent`, whichever the platform, the detail is `time-not-known`, and `letGo` does not wait for that day: the dialog says it.
- While a program with the number of the one that sent is there, `letGo` answers `still-running` until this run of the app is an hour old by a clock that nobody can set, whatever the saved date says, and after that its dialog says that the program is there.
- **One case still stops everything:** the list of the open writes cannot be read. Then nobody knows which tasks and items are held (`list-not-read`).

The stand-in is `desktop/test/tasks/platform.mjs`: a platform in memory that can answer late, refuse, answer twice, or change a value between two readings. The stand-in for `gh` that exists (`desktop/test/e2e/stand-in-gh.mjs`) is changed once, by F2: it then reads its answers from one file for each slice.

### 2.3 The program for Jira

`plugins/emberdoor-pmo/scripts/jira-task.mjs` (slice J1) reads one JSON object and writes one; its own header holds the whole form. What its caller, W1 and J2, must know:

- **The name of the key and the email come from the person's own settings, never from a file of the project.** The site comes from the committed file. Who chooses the name chooses which secret is sent to the site as a password.
- A write is given `writeId`, new for each change, 16 characters or more and never used by another computer, and `sentAt`, the times of the attempts *before* this one:

```ts
/** Made from the list of attempts, without the one that is about to start. null: that list is empty. */
type SentAt = null | { first: string, last: string };
```

| A `write` or a `look` answered | The list of attempts | What may follow |
|---|---|---|
| `done` | is emptied | nothing |
| `not-sent`, `refused` | is emptied: the program answers so only when all the earlier ones are settled too | another attempt, after a press |
| `unknown`, or no answer at all | stays as it is | `look`, as often as wanted; the same write again looks first and sends only what is proven not to have arrived |

- The program's `call` becomes one entry of `calls`, and its `detail` and `made`, which stand beside `call`, go into that entry. Its `account` is `{ provider, accountId }` with `accountName` beside it; the `account` of `write-result` is the text of the dialog.
- Five minutes after the last attempt began, and with the clocks of the computer and of Jira at most one minute apart, a state or a person can be proven not to have arrived, because Jira keeps their history. A write with clocks further apart sends nothing and answers `not-sent`, `clocks-differ`. **A comment and a new task never can**, as on GitHub (2.2). The mark that they carry proves that they arrived, never that they did not: a comment that was deleted leaves nothing, and Jira's search may lag.
  So `look` finds the mark and says `done`, or says `unknown`, and the write is not sent again. There are two ways out. With `itIsThis` the person says which of those that Jira shows is the one that was sent. With `letGo` the person has looked in Jira, and makes it as a new change if it is not there.
- **Two new tasks or two comments with the same words are never told apart by their words,** on any platform. Only the mark, or the number that the platform gave, says which one is of this write. One with the same words and without them may be somebody else's, or of another write: the app never takes it for this one, and the answer stays `unknown`. A person may say which one it is, with `itIsThis` (2.2).
- `null` for a new task whose earlier attempt is `unknown` can make it twice. The program cannot see this; the list on disk prevents it.
- **Limit:** a request that a network or a proxy holds back for more than those five minutes, and that is sent again in between, is written twice. The same happens to a comment or a task that the person let go and asked for again while the first was still under way.
- A run lasts up to 160 seconds: the caller does not end it before, and ended means that the caller has seen its process end, not only asked it to. `read` answers with 4 MiB at most. After its input the caller closes the channel.
- 2.1 has no reason for a time limit, so it is `no-network` with the `detail` `time-limit`. `detail` comes from a closed list of the program and tells such cases apart. For an input it does not accept the `reason` is `not-allowed`, also when reading.
- **What reading a list needs (2.1).** The program gives one answer and calls nobody back, so `onPage` is J2's: it runs `list` with `pages: 1` and the last `next`, and calls `onPage` after each run.

| Of 2.1 | For Jira | Who |
|---|---|---|
| `onPage` with `tasks` and `read`, waited for | must | J2. J1 has what it takes: `pages` and `next` |
| `rest` with `next`, and `from` of a page | must: without them a cut import begins again | J2 keeps the `next` that each page was asked with |
| `known` | must: a search for open tasks does not bring those that were closed | J2 asks with `read` for the known ones that the list did not bring, and gives them as `outside`. J1 may add a `list` by ids, which saves calls |
| never `ok` when the list changed | must, as far as it can be seen: a task that comes twice, or a `next` that Jira no longer takes. Whether Jira's pages can lose a task without a sign is not proven: X1 | J2 |
| `entries` | only for the `outside` ones that `known` brings. For the rest optional: a list of Jira has no drafts and no pull requests, so `tasks` says it all | J2 |
| `since` | optional: `days` of the program's filter can reach further back | J2 |
| `count` | optional. A number that Jira calls approximate is null | J1, only if it is wanted |

- Texts of Jira reach `fields`, `accountName`, `unread` and the names of states: they are drawn as text of others.

## 3. The engine

### 3.1 The calls

```ts
/** desktop/src/core/engine/port.mjs. Nothing outside desktop/src/computer/engine/ knows which program is behind it. */
interface TaskEngine {
  /** Without starting a model. Each piece: 'ok' | 'missing' | 'too-old' | 'not-known'. */
  check(project: string): Promise<{ program: Piece, signedIn: Piece, plugins: Piece, version: string | null }>;
  /** One phase of one task. The caller has already checked the approval. Asks the person each time (3.8). */
  start(order: PhaseOrder): Promise<{ state: 'started', runId: string } | { state: 'no', reason: EngineReason }>;
  /** What a question is about. Null as soon as the person has answered, when it is closed or its run is over, and for an id nobody asked. */
  question(questionId: string): Promise<Question | null>;
  /** The answer comes from a dialog of the system or, for a question with choices, from the page. A reply that does not fit is refused as a mistake of the caller. */
  answer(questionId: string, reply: Reply): Promise<'taken' | 'too-late' | 'not-known' | 'declined'>;   // 'declined' only through EngineSide (below)
  tell(runId: string, text: string): Promise<'taken' | 'over' | 'not-known'>;       // to the whole team
  /** 'stopped' only when the run is over. 'asked' only for 'after-this-phase'. 'over': there was nothing to stop. It rejects when the program says that it could not. */
  stop(runId: string, when: 'now' | 'after-this-phase'): Promise<'stopped' | 'asked' | 'over' | 'not-known'>;
  /** Every folder in which a program is at work, or may be (3.9). */
  holds(): Hold[];
  /** The same, after the program has said once what an earlier start of the app has left: ten seconds at most. Before that `holds` is empty and knows nothing. */
  heldNow(): Promise<Hold[]>;
  /** Frees a folder that `may-still-run`, after a person's confirmation. 'other-run': it was given for another run than the one that holds it now. */
  release(folder: string | null, confirmation: { runId: string, by: string, at: string }): Promise<'released' | 'free' | 'running' | 'other-run' | 'declined'>;
  /** The events of every run, and `holds-changed`, which is of no run. */
  subscribe(listener: (event: EngineEvent | HoldsChanged) => void): () => void;
}
type EngineReason = 'switched-off' | 'program-missing' | 'too-old' | 'signed-out' | 'plugins-missing' | 'mode' | 'no-gates' | 'not-approved' | 'platform-not-read' | 'running' | 'may-still-run' | 'declined' | 'no-limit' | 'wrong-folder' | 'unknown-run' | 'already-merged' | 'task-cancelled' | 'changed' | 'failed';
/** Null only for what an earlier start of the app has left and could not be read (3.9). `runId` is never null: then the port gives a name. */
type Hold = { folder: string | null, taskId: string | null, phase: string | null, runId: string, since: string | null, state: 'running' | 'may-still-run' };

/** `whole: false`: the only answer is no, for a choice too (3.7). `print`: the fingerprint of all the rest, made by the port. */
type Question = { whole: boolean, print: Sha } & (
  | { about: 'permission', tool: string, lines: { name: string, text: string }[] }
  | { about: 'choice', asks: { key: string, text: string, several: boolean, options: { key: string, label: string, more: string }[] }[] });
/** `shown` is the `print` of the question that was on the screen. `choices`: for each `key` that was asked, the keys of the options; one of them unless `several`. */
type Reply = { allow: false } | { allow: true, shown: Sha } | { choices: Record<string, string[]>, shown: Sha };

/**
 * `declined`: the person said no in the dialog of the system, or closed it. The port never says it: `main/engine.mjs` asks before it calls the port.
 * Nothing has changed then: a question still waits and can be answered again, and a folder is still held. A permission that needs more than five dialogs can only be refused.
 */
/** What an adapter gives to the port, which numbers the events, checks, and keeps the limits of time. */
interface EngineProgram {
  check(project: string): Promise<unknown>;                            // read by the port: what it does not know is 'not-known'
  start(given: { runId: string, order: PhaseOrder, say: Say }): Promise<{ state: 'started' } | { state: 'no', reason: EngineReason }>;
  answer(questionId: string, reply: Reply): Promise<'taken' | 'too-late'>;
  tell(runId: string, text: string): Promise<'taken' | 'over'>;
  /**
   * For 'now' it settles only when every process of the run is gone, and rejects when it could not. From the moment it is called the id is spent, also
   * when its start has not answered: that start launches nothing more, and answers no.
   */
  stop(runId: string, when: 'now' | 'after-this-phase'): Promise<void>;
  /** The programs of an earlier start of the app that are still there, or about which this cannot be known (3.9). The adapter gives every part; null is only how the port reads a bad one. */
  left(): Promise<{ folder: string, taskId: string, phase: string, runId: string, since: string }[]>;
  /** A person released the folder of this run: `left` does not name it again. */
  forget(runId: string): Promise<void>;
}
/** An event without `v`, `runId`, `taskId`, `seq`, `at` and `cause`. What a question is about goes beside it, never in it, and without `print`. */
type Say = (news: News, about?: Omit<Question, 'print'>) => void;

/** What the port asks the app, each just before it is needed. */
interface EngineLooks {
  /** The last valid yes holds now, `order.approval` is its file, and `order.folder` has that same answer and the analysis with the digest that it names. Anything else is `not-approved`.
   *  Before that the platform is asked for the answers of the task. Without its answer it is `platform-not-read`, and nothing starts: a colleague may have taken the yes back. */
  approved(order: PhaseOrder): Promise<boolean | 'platform-not-read'>;
  /** What there is already of the result of this phase, asked before the start: another text whenever a commit, a document or a handoff is another. */
  resultsNow(order: PhaseOrder): Promise<string>;
  /** `before` is what `resultsNow` said. What was there already is 'missing', however good it is, and so is what does not name `runId` (3.5). */
  delivered(order: PhaseOrder, before: string, runId: string): Promise<'passed' | 'missing' | 'invalid' | 'blocked'>;
  /** Another text whenever the commit or a file is another, new files too. For the two analysis phases without the folder of that analysis. */
  branchNow(order: PhaseOrder): Promise<string>;
}
```

**What `check` forbids.** Only what is known to be wrong. C3 answers `start` with `too-old` when `program` is `too-old`, and with `program-missing`, `signed-out` or `plugins-missing` when that piece is `missing`.

- **A version below the last floor of the protections is `too-old`** (2.1.337, `data/runtime-support.json` of the plugin). It is known that a protection does not hold there, or that nobody has proven it, and the approved screen E-37 calls it too old and lets the work of the agents wait. In C0's rows it was `not-known`.
- **`not-known` does not forbid a start.** Until X2 finds the first version that names the run of a worker, `program` is `not-known` for every version from that floor on, and a rule that waited for it would forbid all. The page says in words that it is not known, before the person starts, and never "fine".
- What was not known is then seen in the run: a program that is not signed in, or did not load the plugins, says so before it gets work and the run is refused; events that lack a worker's run make the end `not-known` (`news-lost`, 3.5).
- **One check for the whole app.** `main/engine.mjs` makes one `createEngineCheck` and gives it to the page of C0 and to `EngineProgram.check`. So both say the same, and two of them never ask Claude Code at the same time. Nobody else makes one.

### 3.2 The order and the event

```json schema=phase-order
{
  "type": "object",
  "additionalProperties": false,
  "required": ["taskId", "phase", "folder", "team", "materials"],
  "properties": {
    "taskId": { "type": "string" },
    "phase": { "enum": ["draft", "analysis", "analysis-changes", "tests", "code", "documents", "checks", "changes", "prepare-release"] },
    "folder": { "type": "string", "description": "The worktree of the task, made by the app, as its real path, on a branch that carries the key of the task. Never the folder where the person works: anything else is refused as wrong-folder. Only a draft may be in a worktree without a branch" },
    "team": { "type": "array", "items": { "type": "string" }, "description": "Names of agents of the plugins" },
    "materials": { "type": "array", "items": { "type": "object", "additionalProperties": false, "required": ["what", "outside"], "properties": { "what": { "type": "string" }, "outside": { "type": "boolean", "description": "true: written by somebody else. The adapter marks it as data" } } } },
    "approval": { "type": ["string", "null"], "description": "Path of the approval.v1 that allows it. null only for draft, analysis and analysis-changes" },
    "resume": { "type": ["string", "null"], "description": "The first run of the conversation to go on with. It has to be one that was started here for this task and folder: anything else is refused as unknown-run" },
    "limitUsd": { "type": ["number", "null"], "minimum": 0.01, "description": "Without it, or with null, the start is refused as no-limit" },
    "depth": { "enum": ["short", "full", "deep", null], "description": "Only for analysis and analysis-changes: how deep, in the words of K2. null or absent: nobody chose, and the skill takes full" }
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
    "worker": { "type": "object", "additionalProperties": false, "required": ["id", "run"], "properties": { "id": { "type": "string" }, "run": { "type": "integer", "minimum": 1, "description": "1 when this worker starts, 2 when it is resumed under the same id, and so on" }, "agent": { "type": ["string", "null"], "description": "null: not told, or not one of the team of the order" }, "parent": { "type": ["string", "null"] } } },
    "tool": { "type": "string", "maxLength": 100, "description": "Its name and nothing of what was given to it" },
    "status": { "enum": ["completed", "failed", "stopped", "not-known"] },
    "cause": { "enum": ["branch-changed", "program-failed", "cut-short", "not-told", "news-lost", "work-not-over", "no-result", "result-invalid", "blocked", "could-not-check"], "description": "Only with phase-ended, and always when its status is failed or not-known" },
    "question": { "type": "object", "additionalProperties": false, "required": ["id", "about"], "properties": { "id": { "type": "string" }, "about": { "enum": ["permission", "choice"] } } },
    "handoff": { "type": "object", "additionalProperties": false, "required": ["file", "valid"], "properties": { "file": { "type": "string" }, "valid": { "type": "boolean" } } },
    "ended": { "enum": ["finished", "stopped", "limit", "signed-out", "no-network", "program-ended", "plugins-missing", "mode", "refused", "given-up"], "description": "given-up: a person released the folder, and nobody knows whether the program is gone" },
    "unread": { "const": true, "description": "Only with run-ended, and only when it is so: the app could not read every document that the run has kept, so of no worker is it said that it has none" }
  }
}
```

```json example=phase-order
{
  "taskId": "jira:example.atlassian.net/PRE#PRE-70",
  "phase": "code",
  "folder": "/Users/example/work/orders-pre-70",
  "team": ["emberdoor-dev:spring-engineer", "emberdoor-research:technical-writer"],
  "materials": [{ "what": "docs/tasks/PRE-70/analisi.md", "outside": false }, { "what": "text of the task", "outside": true }],
  "approval": "docs/tasks/PRE-70/approvals/1.json",
  "resume": null,
  "limitUsd": 5
}
```

```json example=engine-event
{ "v": 1, "runId": "r-3", "taskId": "jira:example.atlassian.net/PRE#PRE-70", "seq": 14, "at": "2026-12-25T10:12:03Z", "kind": "question", "worker": { "id": "t-2", "run": 1, "agent": "emberdoor-dev:spring-engineer", "parent": null }, "question": { "id": "q-1", "about": "permission" } }
```

```json example=engine-event
{ "v": 1, "runId": "r-4", "taskId": "jira:example.atlassian.net/PRE#PRE-70", "seq": 31, "at": "2026-12-25T10:40:11Z", "kind": "phase-ended", "status": "failed", "cause": "branch-changed" }
```

What `subscribe` tells besides, made only by the port. It has no run and no number, says that `holds()` answers another thing now, and changes no room (3.9):

```json schema=holds-changed
{
  "type": "object",
  "additionalProperties": false,
  "required": ["v", "kind", "at"],
  "properties": {
    "v": { "const": 1 },
    "kind": { "const": "holds-changed" },
    "at": { "type": "string" }
  }
}
```

```json example=holds-changed
{ "v": 1, "kind": "holds-changed", "at": "2026-12-25T10:20:10Z" }
```

**When a figure takes its desk, and when it leaves.** Who has delivered stays seated, at rest: `worker-ended` ends the work and not the place. Only two facts free a place, and a person who adds an agent to the team fills one. None of them is of a run, because a task has many runs. So they are no engine events: `runs` tells them (3.10), and a room does not read them.

```json schema=seat-taken
{
  "type": "object",
  "additionalProperties": false,
  "required": ["v", "kind", "taskId", "agent", "at"],
  "properties": {
    "v": { "const": 1 },
    "kind": { "const": "seat-taken" },
    "taskId": { "type": "string" },
    "agent": { "type": "string", "description": "Name of an agent of the team, as in task-team.v1" },
    "at": { "type": "string" }
  }
}
```

```json example=seat-taken
{ "v": 1, "kind": "seat-taken", "taskId": "jira:example.atlassian.net/PRE#PRE-70", "agent": "emberdoor-research:technical-writer", "at": "2026-12-25T10:58:00Z" }
```

```json schema=seat-freed
{
  "type": "object",
  "additionalProperties": false,
  "required": ["v", "kind", "taskId", "agent", "because", "at"],
  "properties": {
    "v": { "const": 1 },
    "kind": { "const": "seat-freed" },
    "taskId": { "type": "string" },
    "agent": { "type": ["string", "null"], "description": "Name of an agent of the team, as in task-team.v1. null: everybody of this task" },
    "because": { "enum": ["task-ended", "taken-off"] },
    "at": { "type": "string" }
  }
}
```

```json example=seat-freed
{ "v": 1, "kind": "seat-freed", "taskId": "jira:example.atlassian.net/PRE#PRE-70", "agent": "emberdoor-research:technical-writer", "because": "taken-off", "at": "2026-12-25T11:02:00Z" }
```

- `seat-taken`: a person's change has brought an agent into the team, and it is written in `team.json` (1.4): `added`, `stands-in`, or a `removed` that was taken back of an agent that is in the team. The figure arrives and sits at rest: it does not work yet. The team as proposed, which nobody changed, tells nothing.
- `worker-started` of an agent that is seated only starts it working. One that never had a `seat-taken` arrives, sits down and starts working.
- `task-ended`: the step (1.3) has become `done` or `cancelled`, with `agent: null`. The end of a run or of a phase, `stopped`, and a step that could not be read free nobody.
- `taken-off`: a person's change is written in `team.json` (1.4), so not while the write is unknown, and it takes an agent out of the team: a `removed`, or an `added` or a `stands-in` whose entry is gone, because the file has no other way to say that it was taken back. All the workers of that agent leave (changed on 2026-12-31: it was `removed` only).
- **Whether an agent is in the team is the answer of the program of 1.4,** and never what the file says alone (changed on 2026-12-31). So an agent who is in the team by rule keeps the desk when it no longer stands in for another, and one whose `removed` goes together with its place in the team takes none. A choice that the program refuses, or that it could not be asked about, moves nobody.
- While a run of the task is held (3.9) neither is told: after the `run-ended` comes what is true then. Nobody leaves a desk where they may be at work.
- Each is told once, when the fact changes while the app is open. What was so already when the app opens is drawn without a movement: who is in the team, and was brought in by a person or has a valid handoff of the task (3.12), sits at rest, unless the task has ended.
- An agent that sits and starts again, in the next phase too, goes on at the same desk.

### 3.3 The phases, and who is in each

This table is the list; the stages of the rule of K3 use these words and no others.

| Phase | Team | May change the branch |
|---|---|---|
| `draft` | the requirements analyst; to split a task, the backlog manager | **no** |
| `analysis`, `analysis-changes` | the list of K2 for the depth that was chosen, below | the analysis only |
| `tests` | the stage `tests` | yes |
| `code` | the stages `code` and `documents`, side by side | yes |
| `documents` | the stage `documents`, only when the team has nobody in `code` | yes |
| `checks` | the stage `checks` | **no** |
| `changes` | those in `tests`, `code` and `documents` whom the notes concern. `checks` runs again afterwards | yes |
| `prepare-release` | the stage `prepare-release`: the notes of the version and the way back | **no** |

- **There is no phase called "release".** Nothing goes out from a phase: a person merges, publishes and approves (slices D1 to D4). `prepare-release` comes after the checks and before the merge. The checked commit must stay as it is, so its result is a handoff kept with the task and not a file of the branch:
  D1 offers it as text for the pull request, and D4 shows the way back. A change log that the project keeps in the repository belongs to `documents`. Whoever judges a *public text* works in `checks`, while it can still be corrected.
- **For `draft`, `checks` and `prepare-release` the port compares the commit and the files before and after,** and for `analysis` and `analysis-changes` everything but the folder of that analysis. A difference ends the phase as `failed`. When the state before cannot be read, `start` answers `failed`.
- **A draft has no branch yet.** Its order names the local key that the app has set aside (1.1), given up when the draft is not kept, and as `folder` a worktree at the commit of the main branch, removed afterwards. Its result is a handoff.
- **The team of an analysis does not come from the rule of K3,** which needs an analysis to read. K2 has a list for each depth in `plugins/emberdoor-core/data/task-analysis-team.json`, given by the same program (`ask: 'analysis-team'`), so C2 can show it before the start. `full` and `deep`: context broker, requirements analyst, solution
  architect, UX architect, security architect, test strategist, cost engineer, technical writer. `short`: the same without the solution architect and the UX architect; security is in all three. One that is not available is named, its part of the document says "not looked at", and nobody takes its place.

### 3.4 Events

- **An event has no text of the conversation, no path outside the repository and no input of a tool.**
- `quiet` is sent by the port itself after 60 seconds without news. No screen decides that a worker is still busy.
- The approval is checked twice: by the caller to draw the button, and by the port before `start`. The second one counts.
- **The agent of a worker is compared with the team of the order.** Any other name, a generic agent too, becomes `null`, and the port notes `agent-not-in-team`: the name is an input that a model wrote. The page says "a helper that is not in the team".

### 3.5 The end of a phase

One run is one phase, so a phase ends once, and only when the run is over. What the program says with `phase-ended` is its opinion: the port keeps the worst one (`failed`, then `stopped`, `not-known`, `completed`) and tells nobody, because a run can give several results and go on working. When the program says `run-ended`, which it does
only when every process is gone, nothing more is taken from it. The port looks, tells its one `phase-ended`, then `run-ended`, which is always the last event. So nothing is held back while it looks, and a question is always told at once. The first row that is true decides:

| | What the port finds | `status` | `cause` |
|---|---|---|---|
| 1 | the branch had to stay as it was, and is another | `failed` | `branch-changed` |
| 2 | the program said that it failed | `failed` | `program-failed` |
| 3 | the program said that it was stopped | `stopped` | — |
| 4 | the run ended neither as `finished` nor as `stopped`; `run-ended` says how | `not-known` | `cut-short` |
| 5 | the program did not say how the phase ended | `not-known` | `not-told` |
| 6 | news of the run was refused or left out: it may have been the one that said "failed" | `not-known` | `news-lost` |
| 7 | it said `completed`, and then something else, or a worker had not ended, or a question was open | `not-known` | `work-not-over` |
| 8 | the document, the commit or the handoff of that phase is not there, or was there before the start, or no new handoff names this run | `failed` | `no-result` |
| 9 | it is there and does not pass its check | `failed` | `result-invalid` |
| 10 | the handoff itself has the status `blocked`, and says by what | `failed` | `blocked` |
| 11 | the result or the branch could not be looked at | `not-known` | `could-not-check` |
| 12 | none of these | `completed` | — |

These ten words are the whole list, and the page has a sentence for each. The details are in files: the handoff, the document, the commit. A worker that ended as `failed` decides nothing by itself: another can have done its work, and the result is what counts. The room shows it as failed.

**A result belongs to its order.** When `checks` runs again after `changes`, the handoff of the first time is still there, and it passes. So:

- just before the start, after `approved`, the port asks `resultsNow` and keeps the answer with the run. When it fails or is late, nothing starts (`failed`): afterwards nobody could tell the new result from the old one;
- at the end it gives that answer to `delivered`, with the id of the run, and `delivered` says `missing` when nothing is new since then;
- each run writes a handoff of its own and never over an earlier one, so a second check with the same outcome is still a new result. A run that is resumed does the same;
- **new is not enough: it must be of this run.** A run whose folder a person released can go on and write while the next one works (3.9). So every phase, also one whose result is a document or a commit, ends with a handoff that names its run, and `delivered` says `missing` when no new handoff names `runId`.

What the handoff must hold, and who puts it there:

| What | Field of `handoff.v3` | Who |
|---|---|---|
| the id of the run, letter for letter | `run`, optional. K4 adds it to the schema, with its line in the file of hashes: the schema is incubating, so it stays version 3 | C3 gives the id to the program with the order; the tool that writes the handoff puts it there (3.12). No agent types it |
| the task | `task` | the same tool, from the same order |
| what the phase delivers: the document, or the files that its commit changed | `artifacts` | K2. C3 looks that each is there and is another than before the start |

**Limit:** a document and a commit do not name a run themselves. When an earlier run that was released changes the same files while this one works, the handoff of this one can name a change that the other made. That is why the page asks the person to read what changed (3.9, step 5).

### 3.6 A worker that starts again

Claude Code can resume a worker under the same id, and an end of its earlier run can arrive late (ADR-0014, section 5). So an event names the run too, and `id` with `run` is one piece of work:

- a higher `run` is a new start, also when no `worker-started` was heard: the state, the questions and the time of the last news begin again;
- news of a lower `run` is told to nobody and counts as nothing, also for rows 6 and 7, and the port notes `earlier-run`. The room ignores it too;
- `quiet` of a worker carries the run that is not heard;
- a worker's end closes only the questions of that run;
- the adapter counts the runs from the program's own ids. An end without such an id belongs to the only run there is; when there was more than one, it is told of the last with `not-known`.

### 3.7 Questions

- **What a question is about is held in memory by the port,** beside the event and never in it, a log or a file. More than one can wait, and each has its own answer.
- It is text written by a model, so it is data. The port keeps at most 20,000 characters of a question (a first value, to be measured) and cuts the rest; control characters, direction marks and characters without a width become visible codes. When something was cut, or nothing readable came, `whole` is false and only `{ allow: false }` is taken, for a permission and for a choice. Every page that shows a question (C2, C6, C8, C12) draws that case: what could be read, that it is not all, and one button for no.
- **What a yes needs.** A yes, or a choice, counts only when all of this is true. Otherwise it is refused, the question stays open, and a no is still taken:
  1. the question was read through `question(id)`;
  2. it is whole;
  3. it has something to read: for a permission at least one line whose text is not empty; for a choice a text for each thing asked, and labels that are not empty and differ from each other. Spaces, characters without a width and the blank braille character are empty;
  4. it says the same as its event: the same `about`, and for a permission the same `tool`. The event of a permission always carries its tool;
  5. `shown` is the `print` of this question. The page or the dialog gives back the `print` that came with the text it drew, and never asks for a new one when the person presses.

  Points 3 and 4 are looked at when the question arrives: when one is not true, `whole` is false.
- **`print` is the SHA-256 of the canonical JSON of the question with its id,** after the cut and with the visible codes, so it stands for what a person sees. The port imports nothing for it: `createEngine` is given `print(text)`, as it is given the clock. It proves which text the answer belongs to, and not that a person looked at it: only the dialog of the system stands for that.
- **The adapter gives a permission at least one line,** also for a tool without an input: then the line says that it takes none. A command is split into `lines` at its line breaks, in order and with nothing left out, so that the dialog shows each one.
- **Two moments.** As soon as the person has answered, `question` gives null, so the text is gone and nobody answers twice. `question-closed` comes when the program has replied to that answer, or after 10 seconds. In between the page says that the answer was sent, and the hand is still up.
- **`question-closed` is not news of a worker:** it changes neither its state nor the time it was last heard. So after a long silence it reads "not known" until the program says something of it, whether the answer was taken, came too late or failed.

### 3.8 Nothing waits for ever

The limits are the port's, and each has one timer that ends with the call:

| Call | Limit | Then |
|---|---|---|
| `check` | 60 s | every piece is `not-known` |
| `approved`, `resultsNow`, `delivered`, `branchNow` | 60 s each | before the start: `not-approved` or `failed`, and nothing starts; at the end: the table of 3.5 |
| `left` | 10 s | one hold for all that could be there, so a start answers `may-still-run`; the next start asks again (3.9) |
| `start` of the program | 10 minutes | `failed`, and the port asks the program to stop that run |
| `answer`, `tell` | 10 s | `not-known`, and the same when the program fails: "too late" and "over" would say something that nobody knows |
| `stop` | 10 s | `not-known`. A second stop can be asked for |

- The adapter **always** says `run-ended` when its process is gone, however it went, and ends by force what does not leave.
- **Every start asks the person** (`services/engine/start.mjs`), before the port is called: there is no lasting yes for a project. The dialog names the task, the phase, the folder, the version of the analysis, the account and the limit, and says in one line when the project has Emberdoor's gates off or no settings of it; the tools that the project lets through without a check (`connectors.toolClasses`) are named. The yes is spent by that one start. A no is `declined`. In full, what the project brings and what still reaches the agents is said the first time in a project only.
- Before the dialog the folder, the approval and `resume` are looked at, so nobody is asked about a start that cannot be. After the yes the folder, the gates and the version of the analysis are looked at again: when one is another, the start is `changed`. The port looks at the approval once more, however long the dialog was open.
- The first message of the program has to name the version that was checked. Another one gets no work, and the start is `changed` too. When the check could not say the version, that is not looked at.
- What a program says before its `start` has answered is held, 200 news at most; what is beyond leaves its number out, except `run-ended`, which is always kept and told last. A program asks nothing before that moment. What comes after a refused or a late start is dropped, but a `run-ended` is read first, also one that was held: it says that the program is gone.

### 3.9 One program in a folder

**The port holds the folder.** Two programs must never work in one, whatever their tasks. The caller resolves the real path before it makes the order (links followed, and the capitals as the disk has them), and the port compares the text as it was given. It holds the task too: one task has one program at a time, in whatever folder. A start that meets a hold answers `running` or `may-still-run`, and nothing is asked of the program.

**When a folder is held, and until when**

| What happened | The hold is | It ends |
|---|---|---|
| a start was asked, or a run is at work | `running` | with a readable `no`, or with `run-ended` |
| the start failed, came late or answered something unreadable: the port asks for the stop of that run | `running` for 10 seconds, then `may-still-run` | when that stop settles, or with `run-ended` |
| a person's `stop` for now was rejected, or did not settle in 10 seconds | `may-still-run` | when that stop or a later one settles, or with `run-ended` |
| `left` names a program of an earlier start of the app | `may-still-run` | when a `stop` finds that it is gone |
| `left` names one without a run id that can be read, or with an id that another hold has | `may-still-run`, under a name of the port (`left-1`) | only when a person releases it: the program could not know which one a `stop` means |
| `left` failed, was late or gave no list | `may-still-run`, one hold with nothing but a name of the port | when `left` answers a later start or `stop`, or when a person releases it: then it is not asked again |

- A `stop` for now that settles ends the run also when the program never says `run-ended`: the port tells the end itself, as `stopped`.
- `may-still-run` carries the run and since when, and `of` counts it as one thing that waits for the person. **No time frees it:** only the program that goes, or a person.
- `stop` can always be asked again for a run in `holds`, and then the port asks the program again. It never answers `over` for a run that may still be there.

**A run id is spent once.** From the moment its stop is asked, that run never works, also when its start answers later: the adapter looks at this just before it launches a process, and again just after, and ends what it launched before it gives it anything to do. The port does not rely on it alone. A `started` that comes late is not a run: the port asks for its stop again,
and the folder is held for it too until that stop settles. So `holds` can name two runs for one folder, and the next start waits for both.

**The port cannot see whether a spent id works, so the adapter must prove it.** The port sees only what the adapter says; a process that works after its stop has settled, and of which nothing is said, is in a folder that the port gives to the next run. C3 proves with a stand-in program that a spent id never gets work, with a stop asked before the launch, during it, just after it, and before the first word
of the program; that `stop` settles only when every process of the run is gone, its children too; and that a `start` with an id that was spent launches nothing.

**A run id is of one run only.** `newId` never gives one twice, not even after a restart of the app. The port refuses one that repeats, or that is no name: the start answers `failed`, the program is not asked, and the hold that has the id stays as it is. From `left`, the same row twice counts once, and another folder or task under a used id is held under a name of the port, so nothing that may be there is lost.

**What `left` says badly blocks only what it could mean.** Each row is read by itself, and what cannot be read of it is null. The others stay as they are.

- A row with a folder holds that folder, and its task when that can be read.
- A row without a folder could be in any, so **no start is allowed anywhere until a person releases it,** with `release(null, …)`. The page says that something was left and that nobody knows where.
- The port notes `left-unreadable`, or `run-id-repeated`.
- What has only a name of the port is not given to `forget`, because the program does not know that name. So it can come back at the next start of the app, and C3 writes its files so that this does not happen: whole, or not at all.

**Who draws the holds hears that they changed.** `holds-changed` is told whenever `holds()` answers another thing: a hold that appears, one that becomes `may-still-run` or `running` again, and one that is freed. When a run ends, or is given up, its `run-ended` says it, and nothing is told twice. By then `holds()` has the new answer.
Several can follow each other, so a page asks `holds()` again each time and counts nothing. All the rows of one answer of `left` are one change, told once, so who starts as soon as it is told meets every row. What `left` said may be there before anybody listens, so a page asks `holds()` once when it opens.

**The way out**

1. The page says that a program may still be running, in which folder, for which run and since when. Its first button asks for the stop again.
2. Its second button opens a dialog of the system: the person confirms that no program is running in that folder; two at once can damage the work. The safe button is the first one, and there is no "always".
3. After a yes, `main/engine.mjs` writes in the history of the task who released which folder and run, and when. If that cannot be written, nothing is released. Then it calls `release`. A hold whose task is null has no such history: then the same line goes into a list of releases that C3 keeps in the app's data folder, beside the files of the processes, with the same rule.
4. `release` frees the folder only from the run named in the confirmation, and only if it `may-still-run`: `running` for one that is at work, `other-run` for one that does not hold this folder, `free` when nothing does. A run that had started is told as `phase-ended` with `cut-short`, then `run-ended` with `given-up`. What its program still says is dropped, and the program is told to `forget` it. What it still writes carries its own run id, so it is never the result of the next run (3.5).
5. The next phase looks at the branch before and after as always, and the page asks the person to read what changed.

**After a crash of the app** a program can go on alone. So the adapter keeps one small file for each process in the app's data folder, written whole or not at all before the process gets its work, with the run, the task, the phase, the folder, the number and the time of its start, and deletes it when the process is gone. `left` reads them; the port asks it when it is made and before a start until it has answered.
A program that is gone is not named; one that is there, or cannot be looked at, is. The app ends no process that an earlier start of it left, because the number can belong to another program by then: there `stop` only looks again.

**Who builds it.** The port's side is C1, with a case for each row and for each answer. The adapter's side (the spent id, `left`, `forget`), the dialog and the line in the history are C3. The page is C2.

### 3.10 Who joins the engine and the tasks

With the switch off nothing named `engine` is in the package, and nothing under `tasks` may import it (`desktop/src/core/switches.mjs`). The other way is allowed. So:

```ts
/** The same two things from desktop/src/core/no-engine.mjs, always in the package, and from desktop/src/main/engine.mjs. */
interface EngineSide {
  engine: TaskEngine;
  runs: {
    of(taskId: string): { phase: string, waiting: number } | null;   // `run` of TaskFacts: all that core/tasks ever gets
    watch(listener: (taskId: string) => void): () => void;           // something changed for this task: ask again
    seats(listener: (news: SeatTaken | SeatFreed) => void): () => void;   // `seat-taken` and `seat-freed` (3.2)
    homeOf(folder: string): Promise<string>;   // the main checkout of a worktree: the project that a run in it belongs to. It fails when git cannot say
  };
}
```

- `no-engine.mjs` answers when the engine is switched off: `start` with `switched-off`, `check` with `not-known` for each piece, `question` and `of` with null, `answer` with `too-late`, `tell` and `stop` with `over`, `holds` with an empty list, `release` with `free`; `seats` never tells anything, and `homeOf` gives back the folder. It imports nothing; a test compares its parts and its reason with those of the port.
- `desktop/src/main/wiring.mjs` takes one or the other, by the switch, and hands it to the parts. It loads `main/engine.mjs`, `services/tasks/index.mjs` and the adapters of `computer/tasks/index.mjs` by a name made while the app runs, as `commands.mjs` loads the `computer.mjs` of a part, and only when their switch is on. No other file does this.
- The services of the tasks are made first and given `of`; the engine is made after them, because it needs their approvals.
- **Code that only the engine uses is named `engine`,** also when it is about a task: `core/engine/`, `computer/engine/`, `services/engine/`. It may import `core/tasks/`, and it leaves the package with the engine.
- **`port.mjs` is full:** 395 lines, and a test refuses more than 400. What starts a phase, holds a folder and releases it goes into `desktop/src/core/engine/starts.mjs`, and what concerns one run into `desktop/src/core/engine/run.mjs`, which both need. `port.mjs` keeps the lists of words and `createEngine`. C1 does it, because 3.9 needs the room: first the move alone, then the additions.

### 3.11 The stand-in

The stand-in is `desktop/test/engine/stand-in.mjs`. It replays a list of events with their times: a whole analysis, a question that waits, a crash in the middle, silence, forty workers, and one run as Claude Code makes them: workers in the background, two hands up at once, a worker resumed with a late end of its first run, a first result before the last worker ends.

### 3.12 What is kept of a task, and who writes it

K4 is a library, `plugins/emberdoor-core/lib/task-trace.mjs`. K5 connects it. Everything here is inside the plugin, except the two sides that C3 builds: giving the order and reading the result.

**The order reaches the run in one variable.** C3 starts the program with `EMBERDOOR_TASK_ORDER` in its environment, and nobody else sets it:

```ts
/** One JSON object on one line. All of it or nothing: a part that is missing or wrong makes the whole order unreadable. */
type TaskOrder = { v: 1, task: string, run: string, folder: string };   // folder: the real path of PhaseOrder.folder
```

- It is no secret: it opens nothing and is in no log. It is one of the few variables that ADR-0014 lets through.
- A hook inherits the environment of Claude Code ([hooks reference](https://code.claude.com/docs/en/hooks)). For the server the plugin's `.mcp.json` names it: `"EMBERDOOR_TASK_ORDER": "${EMBERDOOR_TASK_ORDER:-}"`. The [MCP page](https://code.claude.com/docs/en/mcp) documents the form with a default for `.mcp.json`, and gives the server of a plugin access to the same variables as any other; its example for a plugin has no default. A reference that is not filled in stays as text and the server still loads: here that means no order. That the server keeps the handoff with the task when the value is filled in as documented is proven with the real server; that Claude Code fills it in is looked at in X2.
- One new file reads it, `plugins/emberdoor-core/lib/task-order.mjs`, for the server and for the gates. No tool has a parameter for the task or the run, and what an agent types in `task`, `run` or `round` is replaced, with a note in the answer.
- `folder` is the `dir` of every call to the library, never the folder where the agent is at that moment: an agent can enter another repository.
- C3 refuses to start when the project's own settings name this variable in their environment block, and says which file does it.

| The variable is | Then |
|---|---|
| absent, empty, or the text `${EMBERDOOR_TASK_ORDER:-}` as it stands | no order. The library is not called, also when the branch is that of a task. Nothing is written with a task, no line says so, and everything answers as before K5 |
| there and unreadable | the same, and `blackboard_write` adds one line: "Not kept with a task: the order cannot be read." |
| readable, but the branch is of another task, or the main checkout has no state folder | the artifact is written as before, and the answer has the reason that the library gives. No task gets it |

So whoever uses the plugins without the app sees no difference. The library can also tell the task from the branch alone; no caller uses that today.

**Who writes what**

| Event | Written by | When | Where |
|---|---|---|---|
| a handoff | `blackboard_write` in `mcp/server.mjs`, through `writeHandoff` | there is an order and the schema is `handoff.v3` | first the numbered file of the task, then the copy in the wave as today, with the same task, round and run, so that `blackboard_read` finds it |
| a handoff that was refused | `writeHandoff` itself. The server adds nothing, or it would count twice | a credential, the contract, or a link in the way | one line in `stops.jsonl`. No file, and no copy in the wave: it was not delivered |
| a gate that stopped something | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` and `stop-verify.mjs`, through `noteStop` | the answer is `deny`, just before it is given. Not for a question to the person, a warning or an override | one line in `stops.jsonl`: the gate and the tool |
| a credential in another artifact or in a fact | the server, where it turns that refusal into an answer | the same | the same |

- **The skill `handoff` writes nothing.** It is a text: it says to use `handoff.v3` when the work belongs to a task, and to leave out `task`, `run` and `round`. Work without a task stays with `handoff.v2`. With an order, a `handoff.v2` is accepted as today and is not kept with the task; the answer says so.
- With an order, a list of `handoff.v3` is refused: one call, one handoff. Otherwise half of a list could be kept.
- **A record that fails never changes what a gate decides.** The call is in a `try`; whatever happens, the same `deny` follows. A handoff is different: when the disk refuses the task's file, `blackboard_write` answers with an error, and no copy is made. When only the copy fails, the handoff is delivered: the answer says so, and that it must not be sent again.
- A gate that has already used 10 seconds of its time denies without a record. A disk that stands still cannot be interrupted, here as in every other write of a hook.
- Not counted by task: a refusal by Claude Code's own rules or by the person, also when `connector-gate.mjs` applies a rule of the person that has an earlier name of the product. Those are not stops of a gate.
- Not counted either, though a gate did stop something: a call that names no tool, a gate that crashed, a deny given after the 10 seconds, and a record that could not be written. The reader cannot know of them. **So the number of stops is always shown as "at least"**, also when `unreadLines` is 0.
- The subagent firewall and `validate-contract.mjs` write nothing here. A handoff put in a wave with the tool `Write` is not kept with the task, and does not end a phase.

**Where the files are:** `<state folder>/blackboard/tasks/<key>/` of the main checkout, for every worktree: `0001.json`, `0002.json`, … and `stops.jsonl`. git ignores the folder.

- The state folder is the one that the project has, `.emberdoor/` or the one with the product's earlier name (`STATE_DIRS` in `lib/names.mjs`), chosen by `stateBase` of `lib/state-folders.mjs` as for all the rest. No caller writes either name, and nothing here creates a second folder.
- **Written in one, read in both.** When a project has two, the reader also looks in the other, shows its files with their own path, and counts the rounds over both. For the end of a phase only the folder that is written counts.
- The copy in the wave is in the worktree. So `branchNow` leaves out `blackboard/`, `metrics/` and `scratch/` of the state folder, under both names, and nothing else: otherwise each handoff of `checks` would read as a change.

**How it is read.** The app imports nothing from a plugin, so K5 has a program, `plugins/emberdoor-core/scripts/task-trace.mjs`, asked like that of K3 (1.4). It only reads. C3, C10 and C12 use it, so there is one reader:

```ts
type TraceQuestion = { ask: 'trace', folder: string, task: string };
type TraceAnswer = { format: 1, trace: Trace } | { format: 1, problem: string };   // Trace: what readTrace answers
```

Its exit code is 0 when the task was read, also when nothing is kept of it yet, and 2 when nobody could look: a trace with `not-read`, or a `problem`. A `folder` that is not there is a `problem`, because the reader would look in the folders above it.

**What cannot be verified is shown as that, and proves nothing.** It is never left out in silence, repaired or guessed.

| What the reader finds | What it does |
|---|---|
| a file that is no JSON, does not pass its contract, or is reached through a link | `valid: false` with the reason. It is listed as "a document that cannot be verified", and its text is not shown |
| a `handoff.v3` whose `task` is missing or is another than the folder's | the same |
| a file that passes its contract and holds what looks like a credential: somebody put it there by hand | `valid: false` with the reason, and its text is not given. With `secretScan` off nothing is looked for, as when it is written |
| a valid handoff without `run`, or with another run | listed as part of the task, and never as the result of this run |
| a `handoff.v1` or `v2` | readable, and "from before the tasks": no run, no round |
| a round that cannot be told | left out, and shown as "not known" |
| a line of `stops.jsonl` that cannot be read | counted in `unreadLines` and shown as a number, beside the counts, which are "at least" in any case |
| a gate with a name that is not known | `other` |
| the folder cannot be read, or the program fails | `not-read` with the reason. Never "nothing happened" |

- **For the end of a phase** the last valid handoff that names the run counts. With none, `missing`. When a newer file than it, or any new file when there is none, cannot be read at all, nobody can say whose it is: `delivered` fails, and row 11 of 3.5 follows.
- `handoff.file` of the event is the `file` of the trace, letter by letter: C10 finds the open document by it. A test writes one with the real server and reads it with both readers.
- The event `handoff` is told by C3 for each new file that names this run, after the program has read it, and for each new one that is not valid, with `valid: false`. A figure carries a document only when it is `true`. Its `worker` is the one whose call of `blackboard_write` was answered with the name of that file, never `producedBy`, which an agent writes. When nobody can tell who, the event names no worker, and then no desk of that run is said to have delivered nothing.
- **Limit:** these files are a record, not a proof against the agent. An agent that can run commands can read the variable and write in the folder by hand. That is why the approval, the branch and the artifacts are looked at by the app itself, and why no file here opens a next phase.

**Who builds it.** K4: the field `run` with its hash, the option `run` of `writeHandoff`, the check of the task, the second state folder. K5: everything else in the plugin. C3: the variable, the refusal of a project that sets it, `resultsNow`, `delivered` and the event.
