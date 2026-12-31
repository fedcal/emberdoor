# The team of a task

For whoever works on the page of the team (screen E-34, `src/parts/team/`, slice C11 of [the plan](../../../docs/requirements/app-tasks-plan.md)).
What moves a figure to or from its desk is in 3.2 of [the interfaces](../../../docs/requirements/app-tasks-interfaces.md).

## Who decides what

- The program of the plugin `emberdoor-core` proposes the team and judges every choice. The app keeps no copy of its rules.
- A press names only an agent of the program's catalogue, or code that has no writer. Any other text is refused, because its words would go into
  a commit and into the history of the task.
- A press counts only for the version of the analysis and of `team.json` that was on the page.
- A `team.json` that cannot be read, or that says it is of another task, is written over by no choice. Only "Back to the proposal" takes its place, after a
  question of the system that says what it replaces, and which other task the file names. The old file stays in the history of the branch.
  A newer format is treated the same way. In the place of a link or a folder nothing is written, so nobody is asked.
- The engine asks the same program who is in the team. When it refuses the choice in the file, or cannot be asked, nobody moves.
- The page reads again on news of a task only while it is shown. When the analysis, the file, the step and the choices are the same, no program is started.

## Still open

Parts of requirements that this page does not cover yet. Each waits to be assigned.

| Requirement | What is missing |
|---|---|
| 254 | The reason why a department was not called, in the empty rooms of the workspace (E-31). The page of the team says it |
| 259 | A button that opens the exact point of the analysis a reason comes from |
| 260, 274 | The history of the task keeps a line `what: 'team'` for each choice, and no page draws it yet (D5) |
| 261 | The range that was measured, after three similar tasks, and the field for a limit (C5) |
| 274 | What each candidate for a stand-in really knows. The answer of the program has no such field: K3 adds it first, then the texts in two languages |
