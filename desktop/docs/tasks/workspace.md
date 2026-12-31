# The workspace

Slice C9 of [the plan](../../../docs/requirements/app-tasks-plan.md), screen E-31, REQ-DESK-250 to 253 and 273. The part is `workspace`, behind the switch
`engine`. To see it, write `{ "format": 1, "tasks": true, "engine": true }` in `out/switches.json`.

| File | What it does |
|---|---|
| `src/core/engine/places.mjs` | from news to desks: who sits, how it is, and the news behind each movement |
| `src/parts/workspace/` | listens to the engine, answers `workspace.read`, and draws the page |
| `src/ui/room.jsx`, `src/ui/theme/room.mjs` | the house, its rooms and its desks |
| `src/ui/figures.jsx` | the only file that reads `brand/source/figures`. It turns their text into nodes |
| `src/web/drawings.jsx` | makes the nodes, adopts the sheet and looks after the movements |

## Rules

- **Only news changes a desk.** An event of the engine, `seat-taken` or `seat-freed`. The page has no timer: while a program is held, the computer's
  side tells the window each minute, because the page says for how long.
- **"Nobody" is said only when no program is at work, nor may be.** `engine.holds()` says which are there. One that works without an agent at a desk is a
  sentence with its phase and since when, never a figure. `may-still-run` is said as that. A question that no desk shows counts for the person too.
- **A run belongs to the project of its own folder,** that is to the git folder that all its checkouts share (`runs.homeOf`), never to the project that is
  open. Each project has desks and a last fact of its own. A run in a folder that nobody knows, or of which git cannot say the project, is shown in every
  project: its program, and its desks while its news wait. When git answers they go to the one project, in their order. If git cannot say the project that is
  open, every program is shown there. A seat names no run: it belongs to the project that is open, from which the change of the team was read.
- **The engine names who delivered a document** (`computer/engine/claude/handoffs.mjs`). When it cannot, no desk of that run is said to have none.
  The same holds when the app could not read every document of a run: `run-ended` says so with `unread`.
- **Who has delivered and goes on is in none of the counts.** The first line of the page then says that, and not that no agent is at work.
- **A desk outlives a run, the key of its figure does not.** The key names the desk, the run and the run of the worker.
- **After its end a worker takes no more news of that run,** with one exception: a valid `handoff`. The engine tells it when the program has read the
  document, and that can be after `worker-ended`. Without the exception the page would say "without a document" of who has delivered one.
- **An empty seat takes only `seat-taken` and `worker-started`.**
- **After 60 seconds without news** `working` and `waiting` are shown as not known. A raised hand stays up: it waits for the person.
- **The stop is the choice "Movement" of the settings.** The house carries `data-motion="none"` then, and also when the computer asks for less motion.
- The figures are hidden from a screen reader. Name, state and fact are written under each one, and are the same in the list.

## What it waits for

- Who sat there already when the app is opened: `alreadySeated` takes `{ taskId, agent, document }`. C3 has to give the list.
- The sheet that goes from one desk to another needs a receiver, and the event `handoff` names none.
- The reason why a room is empty comes from the team (C5). Until then the page says only "Nobody".
- The ornaments of the drawing (roof, walls, garden, hearth) have colours of their own, and those have no home in the kit yet.
