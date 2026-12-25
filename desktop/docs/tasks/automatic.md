# What happens by itself

For whoever builds a step that a rule may let go without asking (W2, T8, D1, D4, J2 of [the plan](../../../docs/requirements/app-tasks-plan.md)), and for whoever draws screen E-30.
This is slice D7, against threat T39. The rules are `automatic` in `tasks.json` ([project-files.md](project-files.md)).

## The four names

| Name | The step | What may go without the dialog |
|---|---|---|
| `taking` | in analysis | `assignee`: only for the person themselves, and only when nobody has the task. `state` |
| `analysisReady` | analysis ready | `state` |
| `merged` | merged | `state` |
| `done` | done | `state`, and `close` with the reason `completed` |

- A `state` is only the one that the group matched to that step ([state-map.md](state-map.md)), on a board. Any other value asks.
- There is no name for an approval, the answer of a trial or production. A file that has one breaks the contract, and then nothing at all goes by itself.
- `merge`, `delete-branch`, `create`, `start-deployment`, `answer-deployment` and `move-main` always ask, whatever name they bring.

**No document says what the four names mean.** This table is what the app takes them for, because each is the name of one of its steps. See the open choices.

## When a change goes without asking

All of these, or the dialog asks:

1. The group says `alone-and-tell`, in the file that was fetched from the main branch for this very change. An older copy is never used. When the remote does not answer, it asks.
2. The person did not ask to be asked. They can only be stricter than the group.
3. A first change of the same kind was agreed in the dialog, in this folder, for the same place and with the same account. That dialog says what follows from the yes.
4. The last one that went by itself for this task ended well.

After any outcome that is not `done`, that task asks from then on. For the others the choice holds. Nobody tries again.
That a change goes by itself is on the disk before it is sent, as a task that asks: so a crash leaves a task that asks too.

Nothing is kept to be done later. While the app is closed nothing happens, and nothing starts when it is opened: a step goes when its part asks for it, after it has read the task again.

## Ask for it

```js
const { preview } = await tasks.writes.prepare({ ...change, because: 'taking' });
const { by } = await tasks.writes.send(preview.id);   // 'rule' when nobody was asked, else 'press'
```

- `because` is a name and never a yes. The service answers, not the part.
- **Tell the person each time `by` is `rule`,** and say what was written. The history has it too.
- Everything else is as in [writes.md](writes.md): the preview, the second reading, one call once, the reading back.
- Each change with a reason waits for a fetch of the main branch. A change without one does not.

Only this service gives its answer to `writes` (`giveRules`, once, when the app starts), so no part can put its own in its place.

## Read and choose

`taskRules.read` gives `{ state, wasRead, branch, problems, group, mine, mineRead, how, stopped, file, differs }`. `how` is what counts for this person, the stricter of the two.
`stopped` has `{ name, task, at, outcome }`; `outcome` is null when nobody heard how it ended. `file` is that of the working folder, and `differs` whether it says something else than the main branch, or null when that is not known.

| Command | What it does |
|---|---|
| `taskRules.choose` | `{ name, how }`, with `ask`, or null for "as the group". It stays on this computer |
| `taskRules.preview` | `{ choice }`, some of the names, each `ask` or `alone-and-tell`. It answers as `propose` of F4, or `absent`, `damaged` or why the file was not read |
| `taskRules.save` | `{ id }` of the last difference. It asks in the dialog of the system |

**Without a `tasks.json` none is made.** The file has to say who is in the group and who approves, and nobody chose that here.

## Open choices: there is no page yet

The approved E-30 and the contract do not agree, so nothing was drawn. The maintainer chooses:

1. **Eleven rows or four names.** E-30 has a choice for eight steps. The contract has none for asking for the analysis, starting the development, merging, deleting the branch, publishing and sending back, and three of these may never go by a rule (`NEVER_BY_RULE`). Its row for the state "at each step" is three names in the contract.
2. **Three words or two.** E-30 has "by hand", "ask me" and "by itself". The contract has the last two.
3. **What the four names mean,** as in the table above.
4. **Where a person is stricter.** E-30 draws one choice for the project, and not one for the group beside one of the person.
5. **The file.** The dialog of E-30 names `.emberdoor/delivery.json`. The contract and F4 have `tasks.json`.
6. **A project without `tasks.json`:** who writes the first one, with the members and the approvers.

Until there is a page, a person cannot switch a rule off for themselves in the app. **So the switch `tasks` must not go on in a release before E-30 is there.**

## What is not proven

- Nothing was sent to the real GitHub, and no real main branch was fetched for this slice: the platform and the branch of its tests are invented.
- Only `taking` has a caller (W2). The other three are tested as rules, and no part asks for them yet.
