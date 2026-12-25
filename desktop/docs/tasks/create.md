# Creating a task, sending one to GitHub or Jira, dividing one

Slice W3 of [the plan](../../../docs/requirements/app-tasks-plan.md), screens E-05 and E-07. Whatever is sent goes through `tasks.writes`: read [writes.md](writes.md) first.

## Every new task is one of this computer first

A task that is typed for GitHub, one that was only here, and each part of a divided one go the same way (`src/parts/taskCreate/road.mjs`):

1. The preview has the key that the task will have here. Nothing is saved yet.
2. After the press the task is saved here, then `writes.send` asks and sends. So an answer that never comes leaves a task in the list, which the write holds.
3. **As soon as GitHub has said a number, the task takes it** (`place.mjs`). The record under the old key goes away in the same step in which the new one comes. The history goes with it and has both keys.
4. When nothing has left the computer, the task that was made for the sending goes away again. One that was here before stays.

Making the issue is the step that cannot be taken back. All that comes after it only reads GitHub and can be done again from the start: `taskCreate.open` does so for a task that has a number in its history and
is still under its old key. It is asked when a project is opened and when the page is shown.

| What went wrong | What the person sees | What is left | Way on |
|---|---|---|---|
| a no in the dialog, or GitHub refused the issue | the form, with all that was typed | nothing new | press again |
| the board or its status failed | "Created in part", each step with its end | the task has its number | go on with what is missing: the issue is not sent again |
| no answer | "Nobody knows" | the task, under its key of here | look for it; say which one it is; or let it go |
| a file could not be written after the issue was made | it is on GitHub and not yet here | the old key, and the number in the history or in the open list | opened again, it takes its number |
| another project was opened in the meantime | nothing of the other project changes | as above | opened again, it takes its number |

## What GitHub gets

- The conditions are boxes under a heading in the text, because GitHub has no place for them. The app keeps them beside the text, and never reads them back out of it.
- **The type** is one that the repository has switched on, and is chosen by the person. GitHub drops it in silence when the account may not push, so then it is not offered, and the page says so. If GitHub drops it all the same, the read back differs and the write is `unknown`.
- **The person** is one of those that GitHub says can have a task there, or nobody. It goes by the number of the account, and the name that the preview shows is the name that is sent. GitHub drops it in silence as it does the type, so the same rules hold: not offered without the right, and `unknown` when it is not read back.
- **The boards** are those linked to the repository, then the others of its owner. When only one of the repository can be written on, it is chosen, and the person can change it.
- A part says "Part of #68" in its text. GitHub puts a line about it on the task that is divided, which stays open and as it is.

## What Jira gets

The road is the same, and the page offers each platform that the project names, the one where it keeps its tasks first (`platforms.mjs`). What differs:

- **The type is needed**, and Jira says which there are. With more than one the person chooses.
- The conditions are plain lines under a heading, without the signs of Markdown.
- There is no board, and the task is given to nobody: the program takes a type, a title and a text. The page says so.
- The parts of a task of Jira are made on Jira, with "Part of PRE-70" in the text.
- A file that names a site and no project is not enough: nothing is guessed.

## Dividing

Each condition has one part (`put[i]` in `src/core/tasks/split.mjs`), so none can be lost or be there twice. Parts with the same title are refused: after a missing answer nobody could tell them apart.
The parts of a task of this computer stay here. Those of a task of GitHub are shown together and sent one by one, each with its own yes, and it stops at the first that is not done. The others are tasks of this computer then, and only those that are missing are created.

## Not done here

- An analysis in `docs/tasks/LOCAL-…` does not move with its task: T7 has to write it first. The page names the folder.
- Nothing was tried on a real GitHub or Jira.
