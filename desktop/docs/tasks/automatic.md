# What happens by itself

For whoever builds a step that a rule may let go without asking (W2, T8, D1, D4, J2 of [the plan](../../../docs/requirements/app-tasks-plan.md)), and for whoever draws screen E-30.
This is slice D7, against threat T39. The rules are `automatic` in `tasks.json` ([project-files.md](project-files.md)).

## What a rule lets go

The contract has four names: `taking`, `analysisReady`, `merged` and `done`. **Only `taking` lets something go** (REQ-DESK-195):

- `assignee`, only for the person themselves, and only when nobody has the task;
- `state`, on a board, only out of a state that the group matched to "to do", and only to the one that it matched to "in analysis" ([state-map.md](state-map.md)). The person must have the task, and nobody else beside them.

So these ask: a card without a state, one in any other column, a state that says "to do" beside another step, and a task that somebody else has, also together with the person. **On Jira every change asks**: neither rule knows the form of its changes yet.

The other three are read and written, and let nothing go: no document says what they are about. A change that names one is refused with `no-rule`. When it is decided, their kinds go into `KINDS` of `src/core/tasks/automatic.mjs`.

There is no name for an approval, the answer of a trial or production. A file that has one breaks the contract, and then nothing at all goes by itself.
`merge`, `delete-branch`, `create`, `start-deployment`, `answer-deployment` and `move-main` are refused with any name.

## When a change goes without asking

All of these, or the dialog asks:

1. The person did not ask to be asked. They can only be stricter than the group.
2. The last one that went by itself for this task ended well.
3. The group says `alone-and-tell`, in the file that was fetched from the main branch for this very change. An older copy is never used. When the remote does not answer, it asks.
4. For `state`, the matching is that of `tracker.json`, out of the same fetch. A copy that was fetched before does not count, and neither does the delivery file of the working folder. Its `provider` must be the platform of the task: two platforms can have states of the same name.
5. For `state`, the platform said just now who has the task. When it does not answer, it asks.
6. A first change of the same kind was agreed in the dialog, in this folder, for the same place and with the same account. That dialog says what follows from the yes.

After any outcome that is not `done`, that task asks from then on. For the others the choice holds. Nobody tries again.
That a change goes by itself is on the disk before it is sent, as a task that asks: so a crash leaves a task that asks too.

Nothing is kept to be done later. While the app is closed nothing happens, and nothing starts when it is opened: a step goes when its part asks for it, after it has read the task again.

## Ask for it

```js
const { preview } = await tasks.writes.prepare({ ...change, because: 'taking' });
const { by } = await tasks.writes.send(preview.id);   // 'rule' when nobody was asked, else 'press'
```

- `because` is a name and never a yes. The service answers, not the part.
- **After a `state` that is `done`, read who has the task once more, and tell the person when it is not who it was or could not be read.** `taskTake` does it (`holdersAfter`), by a rule and by a press. Nothing is undone.
- **Tell the person each time `by` is `rule`,** also when a later change fails. The history has it too.
- Everything else is as in [writes.md](writes.md): the preview, the second reading, one call once, the reading back.
- **Each change with a reason waits for a fetch of the main branch,** also in a project without rules, unless the person asked to be asked or the task stopped. How long that takes was not measured. A change without a reason does not wait. One of `state` waits for a reading of the task as well, when the group switched the rule on.

Only this service gives its answer to `writes` (`giveRules`, once, when the app starts), so no part can put its own in its place.

## Read and choose

`taskRules.read` gives `{ state, wasRead, branch, problems, group, mine, mineRead, how, stopped, file, differs }`. `how` is what counts for this person, the stricter of the two, and `ask` for a name that lets nothing go.
`stopped` has `{ name, task, at, outcome }`; `outcome` is null when nobody heard how it ended. `file` is that of the working folder, and `differs` whether it says something else than the main branch, or null when that is not known.

| Command | What it does |
|---|---|
| `taskRules.choose` | `{ name, how }`, with `ask`, or null for "as the group". It stays on this computer |
| `taskRules.preview` | `{ choice }`, some of the names, each `ask` or `alone-and-tell`. It answers as `propose` of F4, or `absent`, `damaged` or why the file was not read |
| `taskRules.save` | `{ id }` of the last difference. It asks in the dialog of the system |

**Without a `tasks.json` none is made.** The file has to say who is in the group and who approves, and nobody chose that here.

## The pages

Approved on 25 December 2026, drawn again after the first E-30 did not agree with the contract.

- **E-30** (`src/parts/taskRules/`), reached from the list of the tasks: the four names, the choice of the group beside that of the person, what never has a choice, and what stopped. For the three names that let nothing go the page says so, and "now for you" says "ask me first" whatever the group chose. Matching what those three do to what the page says they will do is open until their parts send a reason.
- **E-46 and E-47** (`src/parts/taskApprovers/`), reached from E-30 and from the panel of the approval when nobody may approve. They write the first `tasks.json`, or change only `members` and `approvers.analysis` of the one that is there. An account of the file that GitHub did not name stays in sight and stays written until the person takes its tick away.
- The people are those that `GET repos/{owner}/{repo}/collaborators` names with `permissions.push`. GitHub answers it only to somebody who may write, so for everybody else who they are is not known, and nothing is written.
- With no file in the folder, a new one is prepared only when the main branch answers that it has none. When it has one, nothing is prepared and the page says why: the other rules of the group would be lost at the merge.
- With a file in the folder, the page says above the people when the main branch has no file yet, has other people, or has a file that cannot be read as it is. The difference and the dialog say the last two as well. The file can still be changed then: the merge is where the two meet.
- While the main branch is not read nothing is prepared, with or without a file in the folder, as on E-30. So a project without a remote cannot write from this page. When git does not know the main branch here, which is so after a first `push -u`, the page names the way out: `git fetch`, then `git remote set-head origin --auto`.
- The main branch is read again for the difference, and once more after the yes in the dialog. When it changed or did not answer since the difference, nothing is written, and the page goes back to the ticks. What is merged after that last reading is not seen.
- A change that a rule sent is told whatever its end: refused, without an answer, or written there and not kept here. Calls that were all not sent are not told, because nothing left.

## What is not proven

- Nothing was sent to the real GitHub, and no real main branch was fetched for this slice: the platform and the branch of its tests are invented.
- Somebody can take the task between the reading of who has it and the sending. The second reading before a card is sent compares its state, not its people. The card is moved then, and the person is told right after, by the third reading. Somebody who takes it later still is seen at the next reading of the task.
