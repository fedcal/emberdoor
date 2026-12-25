# The states of the platform and the steps of a task

For whoever builds a step that moves a task, in [the plan](../../../docs/requirements/app-tasks-plan.md). Screen E-03 writes it; the files are read as
[the files of the tasks](project-files.md) says.

## What is in `tracker.json`

```json
{
  "provider": "github",
  "stepStates": { "to-do": "Todo", "in-development": "In Progress", "done": "Done" },
  "otherStates": { "On Hold": "stopped" }
}
```

- `stepStates` has, for each step (`core/tasks/steps.mjs`), the state that the step is **written** as. A step that is not there is **not matched**.
- `otherStates` has states that no step is written as, and the step that each **says** when it is read.
- `provider` is the platform where the project keeps its tasks. There is one map, for that platform: of a task of the other one no state is matched.
- A state is the option of the field `Status` of a board, or a state of Jira, by its name. The key `stateMap`, which other tools read the other way round, is not read and not touched.

## Find the state of a step

```js
import { mapsOf, stateFor, wordsFor } from '../../core/tasks/state-map.mjs';

const maps = mapsOf({
  found: await mainBranchFile.read(folder, 'tracker.json'),   // what counts is the main branch
  delivery: await delivery.text(folder),                      // the fallback; null when there is none
});
stateFor(maps, 'in-development');   // 'In Progress', or null: "not matched"
wordsFor(maps, 'In Progress');      // the words of the framework it stands for (`TaskFacts.mapped`), or null
```

- **`maps.state` is `unreadable` when what counts could not be read** (`maps.why`). Then both answers are null, and that is not "not matched": say so and write nothing.
- **Not matched is an answer.** Write no state, and never take the nearest one. A state that the board does not have any more is refused by GitHub: read the options first (`githubRead.states(place)`).
- `maps.source` is `tracker`, `delivery` or `none`. The delivery file counts only when `tracker.json` says nothing of the steps: a step then has a state only when exactly one of the delivery file means it (`planned` and `ready` are `to-do`, `in-progress` is `in-analysis` and `in-development`, `blocked` is `stopped`, `cancelled` and `done` are themselves; `accepted` and `rejected` are no step). `maps.disagreements` has the states on which the two files differ.
- The main branch is the one that was fetched last, as for every `read` of `tracker.json`. A rule that moves a card without asking fetches it (`latest`), and does not use the delivery file ([automatic.md](automatic.md)).
- `saysOnly(maps, state, step)` is true when that state says this step and no other.

## What the page writes, and when it writes nothing

The difference is shown on the page, then asked in the dialog of the system, and written by F4 in the working folder. Nothing is written when `tracker.json` on the main branch is not the one that was read, when the file of the folder changed, or when the file cannot be read as JSON. Nothing is ever created on the platform.

## Jira

The program has no question for all the states of a project. The page gathers those of the tasks that are here, those to which up to six of these tasks can go now, and those that the file names (`src/parts/taskStates/jira-states.mjs`). It says that there may be others, and never that a state is gone.

A state is reached by a step that Jira offers for that task at that moment (`transitions`). When none leads there the answer is `not-offered`, when it wants something more `needs-fields`: nothing is sent, and no other step is tried.
