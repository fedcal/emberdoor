# The approval of an analysis

For slice T8 of [the plan](../../../docs/requirements/app-tasks-plan.md), and for whoever needs a yes after it: C2, C3, W3, W4, D3 and D7.
Which steps a yes opens is in [the frame](frame.md); the form of the file, `approval.v1`, is in the interfaces of the plan.

## Where an answer is

One file for each answer, `docs/tasks/<key>/approvals/<number>.json`, on the branch of the analysis. Nothing is ever changed or deleted:
a withdrawal is one more file. The order is that of the numbers, so 10 comes after 9, and the last one counts. A broken file keeps its number.

- **Only a number is the name of an answer.** `x.json` and `01.json` count for nothing, whatever they say, and the page names them.
- **What cannot be read after the yes that holds may be a withdrawal, so nobody knows** (`standing` in `may-approve.mjs`): `of` throws, no step goes on, and the page names the file. A later answer settles it, and so does a yes that has lapsed.

- **For a task of a platform only the answers on the platform count**, as this computer last saw its branch, or the main branch after the merge. `tasks.approvals.latest(taskId)` asks the platform for both (`computer/tasks/latest-branches.mjs`): the engine does before each phase that needs a yes, and a withdrawal before it is written. **In between the page shows what was last seen**, so a colleague's answer can come later there. A slice that publishes or goes to production has to ask first as well.
- **`latest` never forgets what takes a yes away and is known here: a withdrawal, a no, or a file that cannot be read, which may be one** (`core/tasks/lost-answers.mjs`). Each of them, of the branch or of the main one, has to be in what is read on the platform, under any number, after every yes that it came after here.
  It also has to come after the yes that it names, given no later by the same person to the same text. Otherwise the answer is `gone`: no note of the clone moves, and no phase starts. The clone forgets it, and so the yes can hold again, with a `git fetch --prune` of the person when the branch was deleted. When the branch was made again, any `git fetch` or `git pull` does it, also the one that an editor runs by itself. Writing the withdrawals in the delivery record closes this, and is not built yet.
- **A yes that the platform lost is not missed, and the app never writes it again.** A new one is asked for. So no loss, no new number and no other computer can make an old yes count.
- **The way out of `gone` is `restore(task)`** (`services/tasks/approval-restore.mjs`, `computer/tasks/lost-answers.mjs`). It writes there again only the withdrawals and the noes, in one commit after what the platform has now, under numbers that neither branch has. One that cannot be read stops it (`not-read`). A yes that counts there may stop counting, and then it takes a new one.
- **`analysis-gone`: the platform has no analysis of the task any more.** Nothing moves here, no yes counts, and the app sends no branch back, because an old yes could be in it. Somebody puts it back with git, or makes this clone forget it with `git fetch --prune`.
- **The page shows at once what this computer knows, and then asks.** The first `look(task)` puts no question about the answers; it does wait for the list of who may approve, without which nobody can judge them. `look(task, { ask: true })` comes after it and brings `lost`: `answers-gone`, `analysis-gone` or null. An answer is shared for ten seconds, also that nobody could be asked; a press always asks again, before a first yes too.
- **A computer that never saw that withdrawal cannot know of it**: it reads the yes of the main branch. It was decided on 2026-12-31 that withdrawals will be written in the delivery record too; that is not built. Until then the page says that the branch of a withdrawal has to be merged too (`toMerge` of `look`), before it is
  written and until the main branch has it, and only when a yes to that version holds on the main branch by itself.
- For a task that is only here, the answer is a commit on the branch of this computer. When that branch is open in a folder it is refused as `branch-in-use`, with the `folder` (see [the analysis](analysis.md#versions-on-the-branch-of-the-task)). Those in the repository of this computer count, and only for somebody who works alone.
- It is *stated*: whoever can write in the repository can write or change such a file. The page and the dialog say so.

## Who may

`mayApprove` in `src/core/tasks/may-approve.mjs` answers `{ may, reason, group, ownWork }`. The list is `approvers.analysis` in `tasks.json`,
fetched from the main branch of the platform. Those who ask within ten seconds share one answer, and a yes or a withdrawal always asks
again; an older copy never counts.

| Who | One person alone | A group, or not known |
|---|---|---|
| On the list, not their own work | Yes | Yes |
| On the list, their own work | Yes, and `ownWork` is written | No, `own-work` |
| Not on the list | No, `not-on-the-list` | No, `not-on-the-list` |
| A task that is only here | Yes | No, `send-first` |

- **What is not known counts against the approval.** The group is made of everybody in the rules, everybody who made a version, and who has the task. An address that nobody can match is another person. An assignee on Jira is never compared with an account of GitHub, so there the answer is `not-known`.
- Own work is told by the address that git signs with here, and by the numbered address that GitHub gives to who keeps theirs private.
- **When git does not say who the person is, nobody knows whether it is their own work.** Then somebody on the list may not approve (`author-not-read` when git did not answer, `no-author` when it has no name), unless every version has a numbered address, which says who made it.
  An answer of theirs that is there already cannot be judged either: `of` throws, as for a list that was not read. The answers of the others do not depend on it.
- Without a repository on the platform there is no list, so nobody can approve.

## Giving a yes

`tasks.approvals.approve(task, { version, document, taskNow })` takes what the person had on the page. Everything is read again before the
dialog and after it, and a difference stops it. `whyNotYes` in `services/tasks/approval-look.mjs` is the one question that the page and the press share.

1. The analysis is whole, no question blocks, and every version is on the platform. The reader is certain of what it shows (`approvable`): a link whose address is defined twice may lead elsewhere for somebody else, and then the answer is `not-certain`.
2. The title and the text of the task are read again on its platform. When they cannot be read, or are not whole, there is no yes. The conditions are those of the record, because only the app keeps them. A part without words, such as a picture on Jira, is not compared, and the page says so.
3. The dialog says the version, the fingerprint, whose yes it is, and each no of the analysis that lets the tests or the security check go.
4. The file is one commit. For a task of a platform it is sent at once, with the second dialog that every write has (`tasks.writes`).
   That dialog shows the whole file, because no page does: `written` in `approval-give.mjs` keeps it in a few lines, and a line more would be left out.

What comes back is `{ outcome, reason?, detail? }`: `done`, `cancelled`, `refused`, `unknown`, and for a withdrawal `waits`. **A yes is on the platform
or nowhere**: it is a commit after what the platform has, and no branch of this computer moves for it. So a folder where somebody has the
branch open is in nobody's way, and after a no or a refusal nothing has to be taken away. After `unknown`, `finish` looks first, and when it did not arrive the person can answer again. What arrived is `done` also when this clone cannot note it: then the page says that something was not sent until the next `git fetch`.

## It lapses, and it is taken back

One changed letter of the analysis or of the text of the task ends it (`answerOn` in `core/tasks/step-of.mjs`); a label or a person does not. The page
shows the lines before and after, and says in words when a [byte order mark](analysis.md#versions-on-the-branch-of-the-task) came or went. For the task it needs the words of then, which are only on the computer of who gave the yes.

A withdrawal needs a reason of 200 characters at most, which is what the dialog shows whole. It is written in the data of the app first
(`approval-withdrawals`), so it holds every step at once, also without a network, after a restart, and in the new folder when the project was renamed or moved (it comes before the task does). Then it is sent. Until it arrives the page says
that the others do not see it. While the rules cannot be read either, `of` gives the withdrawal alone, because nobody can judge the other answers: `lapsed` is `withdrawn` at once.
`finish` tries again, without a new question for the withdrawal; `drop` keeps the yes, as long as nothing was sent.

## A version of nobody known

In a group, a version can have an address that belongs to no known account: neither GitHub's numbered address nor one that git has for this person (`user.email`, every value of every one of its settings). The yes is not refused.
The page and the dialog name each address with its versions, and the button says "I did not write it". The file then has `STATED` (`core/tasks/may-approve.mjs`) as its `reason`: "Stated by the approver, not checked: …", without the address.
Every app takes a yes to such a version only with that sentence. When the address is one that git has for the person, the yes is refused as own work. **An old address that git no longer has is not recognised:** then only the word of the person stands.

## The answer to a trial

`tasks.approvals.answerTrial(task, { release, version, commit, answer, points, reason })` (`services/tasks/approval-trial.mjs`). `answer` is `yes`, `no` or
`withdrawn`, and what comes back is as above, without `waits`: a withdrawal that did not arrive has not happened. There is no page yet.

- It is one new file, `decisions/<release>/<n>.json` on the branch of the delivery record, never beside the code. The app adds that one file after the last commit of the record and does nothing else there (`isOneAnswer`). The commit names nobody, as every other one of the record.
- **An empty point is never a yes.** `points` has one entry for each condition, in their order, or nothing is written (`point-empty`).
- **A yes needs a yes to every point**, as E-25 is drawn. Otherwise it is refused before the dialog, as `point-no` or `point-not-tried`, with their names in `points`. The dialog of a no names each point that is not a yes.
- A yes needs somebody whom the delivery file lists for the place of the trial. A no counts from anybody. Who wrote the change may say yes, and `ownWork` says so.
- **What is on trial comes from the port `trialNow(folder, task)`, and nobody gives it yet.** D3 does, in `main/wiring.mjs`: `{ release, version, commit, place, conditions, approvers, ownWork, tip, files }`. Until then every answer is `trial-not-read`.
- With more than about ten points the second dialog has no room for the whole file, and says how many lines it leaves out. The first one has said each point by then: how many are a yes, and the names of all the others. The page of the trial has to show them too.

## For who builds on it

- Ask `tasks.approvals.of(task)`, or better the step. It throws when the rules, the files or a withdrawal that waits could not be read: then nothing may start.
- The function that writes the file stays inside `services/tasks/approvals.mjs`. The rest of the service gets `put`, which is called only after a dialog.
- `test/tasks/approvals.mjs` is a branch, a platform and a dialog in memory, with the real rules, facts and steps. `test/tasks/two-computers.mjs` makes random stories of a platform and two computers, for whoever touches what counts.
- An open write of the task on another branch, or in the record, is not an answer to its analysis: `isAnswerTo` looks at the `target` that `tasks.writes.open()` gives.
- Not here: the state of the task on the platform (W2, W4), sending a local task (W3), a no from the page, and telling somebody that it is their turn.
- `test/e2e/analysis-approval.test.mjs` is the way of a yes in the real app, hidden, with the switch `tasks` on. `gh` is a stand-in, and so is the platform of git (`stand-in-git.mjs`): a folder.
