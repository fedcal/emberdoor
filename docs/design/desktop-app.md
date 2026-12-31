# The desktop app: people, screens, components

Status: the look is chosen (the bold one), and the prototype can be clicked. This page does not say that a
screen exists: the screen map does. Colours are
in [desktop-palette.md](desktop-palette.md), values in `desktop/src/ui/`: `palette.mjs`, `look.mjs`,
`layout.mjs` and `aspect.mjs`. Nobody outside the project has tried it yet.

## Who it is for

1. **The person who follows a project.** Knows what customers need, decides whether a release goes out,
   uses no terminal. We assume a few visits a week, usually because something waits for them. A wrong
   decision costs money and trust.
2. **A developer.** Every day, beside an editor. Wants the exact command and the file, from the keyboard.

Words are written for the first. The second finds the technical detail one step away.

## Tasks

Every screen is judged against these. Steps are presses, plus one when the
control is below the window, with typing counted once, measured by a script in
the prototype with a window of 1440x900, starting from Home. Tasks 5 and 6 need screens that come after the
preview.

| # | The person wants to | Steps |
|---|---|---|
| 1 | know what waits for them | 0 |
| 2 | understand and decide on a release, and see the answer read back | 5 |
| 3 | know why a release is stopped and whose turn it is | 1 |
| 4 | start from an idea, environments included, without spending | 7 |
| 5 | see what an agent is doing, and stop it | 4 |
| 6 | answer an agent that asks a permission | 3 |
| 7 | reach the page that brings the previous version back | 2 |
| 8 | find the failed test, keyboard only (developer) | 6 |

A script proves that a path exists, not that a person finds it. The cheapest study that would: five people
who follow a project, tasks 2, 4 and 7, without help. Target: nine out of ten attempts finished, and at
least 5.5 out of 7 on "how easy was it".

## The four answers

Wherever something is in progress, one component answers the same questions in the same order: **now**,
**whose turn**, **if you do nothing**, **how to stop or go back**. A screen that cannot answer one of them
is not ready.

## Screen map

"Preview" is the first public preview.

| Screen | What it answers | Preview | Exists today |
|---|---|---|---|
| Welcome | open a project, start from an idea, look at an example | yes | opening a folder |
| Home | what needs you now, then what moves | yes | what the project's files say; the rest M169 |
| New project | five steps: idea, people, where the work is kept, environments, before starting | yes | folder today; M168, M159 |
| Cycle, with the detail of a step | every release from idea to customers, and what proves each step | yes | the example; M169 |
| Approvals | what changes, what can go wrong, what is not known, what was checked; then the platform's page | yes | the platform's page, and the example; M169 |
| Connections | active, missing, cannot be checked | yes | M167 |
| About, Contributors | repository, federicocalo.dev, people, documentation, licence, privacy, report a problem | yes | in progress |
| Settings | look, language, updates | yes | partly |
| Checks | what is wrong, its effect, what to do | later | `emberdoor doctor` runs; M168 |
| Environments, inside Cycle | what runs where, who approves, how to go back | yes | use, who approves, address; M168, M169 |
| Updates | what changes, restart now or at closing | later | M170 |
| Costs | what is known and from where; "not known" otherwise | later | no milestone: needs a decision |
| Office | who works on what, who waits for whom | later | M171, and the study on `work/desktop-agents` |
| Conversation, command line | talk to the session or to one agent | later | the study on `work/desktop-agents` |

The preview's navigation has two groups. The project: Home, Approvals, Cycle, Connections. The app: Settings,
Contributors, About. Environments is the second view of Cycle. A later screen is not shown empty: its place, its links, its counts, its search
results and the sentences that name it are all absent until it exists. Home then shows what runs where in
place of problems and spending.

**A project shows only its own facts.** Until M169 the app reads the project's files and not its platform, so Home,
Cycle and Approvals say which versions, tests and decisions are not known, and give the page that has them. An empty list
of approvals would say that nothing waits, and nobody has looked. The biggest sentence of Home and Cycle is never what
the app does not do: Home begins with the checks, then the one thing to connect next (`src/core/next-step.mjs`, from what
is written or was checked), then the environments, with one small sentence on what is not measured. The full screens are **the example**: it opens only
when asked for, says on every page that the data is invented and how to close it, and marks the footer.

Search (Ctrl/Cmd+K) reaches every page and release; nothing paid starts there.

## States

- **Empty** says what the place is for and offers the first useful action.
- **Loading** draws the shape of what arrives. A percentage appears only when both numbers are true.
- **Error** says what happened, what it does not affect, and the next action. Typed text is kept.
- **Cannot be measured** is never drawn as a pass or a warning. No agent is "working" while its source is
  silent.
- **Long names** wrap. Nothing is cut with dots.

## What the app never does

It does not approve in place of the platform, move tasks or send messages by itself, ask for or show a
secret, start a paid run without a clear yes, or give a total when one part is unknown. Allowing one
command for an agent is not approving a release: the two have different words and different places.

## Look

- **Copper means "you can act here" or "this is chosen".** The copper light stands only behind what waits
  for the person. When nothing waits, it is off.
- **Glass only on what floats**: top bar, menus, side panel, search, dialogs. At most two blurred layers,
  never one on another. Decisions and tables stand on sheets, which are not blurred.
- **The line of the cycle** is the signature: top bar, Home, Cycle.
- The app follows the system's light or dark.

| Part | Token | What it is |
|---|---|---|
| Behind everything | `FIELD`, `LIGHTS`, `placeLight` | a blue light always, a copper light only while something waits for the person. Each light is a part of the window, so any size is filled |
| Cards, navigation, footer | `SHEET` | translucent, with a lit upper edge (`shine`) and a soft shadow. Not blurred: only the field passes behind, and it is already soft |
| Top bar, menus, panels | `GLASS` | blurred, `GLASS[theme].blur` |
| Cycle line | `PATH`, `PATH_SIZE` | what is done is lit, the last stretch turns copper towards the person, what has not begun is an unlit track |
| Motion | `ENTRANCE`, `MOTION` | sheets rise once, the light comes up, the path fills. Then nothing moves by itself, except the figures of the agents |

- **Text on a sheet is measured where the light is strongest**, for each light alone and for all together.
  `text-muted`, `text-link` and the edges are stronger there: take them from `ON_FIELD`.
- On the thin glass of the bar only `text-default` may be written: `ON_GLASS` says what may stand where.
- **`SOLID` takes the place of field, sheets and glass** for less transparency, for more contrast, and on a
  computer that draws without its graphics card. Every surface is there with the same names, so nothing changes place or size.
- Forced colours: the system's own edges. A mark made only of a fill and a glow vanishes there, so every step
  of the line has a border, also the one that waits for the person.

### How the light is drawn

React Native has a gradient only as an experimental property, and the app does not need it. `Light` is one
small component of the platform adapter, as `Select` is, placed with `placeLight(light, size)`:

- **In the desktop window** a plain element with a radial gradient in the style. No picture, no change to the
  content policy of the window.
- **On a native target** React Native's own `Image`, stretched, from a picture of 128 x 128 and about 4 KB.
  `node desktop/scripts/light-picture.mjs <directory>` computes the pictures from `FIELD`; nobody draws them, and
  they are not kept in the repository.

**What it costs to draw.** Measured on 2026-12-24 in Electron 45.8.2 with a hidden, off-screen window, on an Apple
silicon Mac: Home and Cycle of the prototype, scrolled one step for each picture. Middle value of several rounds.

| Surface | Graphics card | Full look | With pictures instead of gradients | Without blur | Solid |
|---|---|---|---|---|---|
| 1440 x 900 | on | 7.9 to 8.2 ms | 4.4 to 8.2 | 4.4 to 7.8 | 8.1 to 8.2 |
| 5120 x 2880 | on | 8.7 to 8.9 | 9.1 to 9.6 | 8.8 to 9.3 | 8.7 to 8.9 |
| 1440 x 900 | off | 4.2 | 4.2 | 4.2 | 4.2 |
| 2560 x 1440 | off | 4.2 to 8.4 | 4.7 to 8.7 | 4.4 to 8.5 | 4.8 to 8.3 |

- All are far below the 16.7 ms of a 60 Hz screen, also the slow ones: 95 of 100 stay under 13 ms.
- **On this computer the looks cannot be told apart.** 4.2 and 8.3 are one and two beats of the 240 Hz asked for, not
  two speeds. Gradient or picture makes no difference either, so the desktop keeps the gradient.
- The one trace is without the graphics card at 2560: the drawing process works 3.7 to 4.2 ms for a picture
  with the full look, 2.4 to 3.3 with the solid one. It agrees with being solid there, and does
  not prove it is needed.
- **Whether the graphics card is used was read differently in two starts** of the same engine, minutes apart: `disabled_software`
  in a first short trial, `enabled` in the run of the table, both at the start. The cause is not known. So read it in the
  real app, more than once and also after `gpu-info-update`, before the look depends on it.
- **Not measured:** a slow computer, and any with Linux, which is where the first preview goes; the time spent inside the
  graphics card; a real window on a screen; the entrance. The computer was also busy with other work. Repeat it on
  the Linux machine before the preview, with the real app.

### The figures of the agents

Drawn in `brand/source/figures/`. **Their movement is on by default**: with no choice of the person and no wish of the system,
they move. Each movement still stands for news of a worker, so who is not heard stays still.

| Movement in the settings | The system asks for less motion | The figures |
|---|---|---|
| As the system (the first choice) | no | move |
| As the system | yes | still |
| Always on | yes or no | move: a person chose it, for this app only |
| Nothing moves | yes or no | still |

The window writes the answer on its root, `data-motion="on"` or `"none"`. A stop on a page counts more than all of these, and every
still pose says the same as the movement.

The movements were made again and approved on 2026-12-25. What holds:

- Each agent at work has a play of its own, made from the gestures of its tool (`plays.mjs`, `work.mjs`). The drawings at
  rest have the shapes that were approved before, and a test keeps them.
- **A hand that goes down has a gesture**, and so has a head that comes up after a stop. This replaces the earlier decision
  that the pose changes at once after an answer.
- What goes round lasts as long as the state, and ends with its turn **a minute after the last news**: the figure is then
  still. For who was at work or waited for a service the page then says that it is not known, when it is next drawn. Who
  has finished breathes and looks around until then.
- A delivered sheet stays in the tray until the app knows who receives it. The app draws no sheet between two desks.
- No timer and no loop of frames: the browser is told how many turns there are. A hidden window and a figure out of sight
  are paused.

**Flashes.** `node desktop/scripts/check-flashes.mjs` draws every movement in the real engine and counts them as WCAG 2.3.1
does: it fails when more than a quarter of a field of 10 degrees (341 x 256 pixels) flashes more than three times in a
second. It is run when a movement changes. A thin line that moves over a pixel changes it more often than that: this
happens in small areas of every figure, and the script tells them. The last words of the command are the width of a figure
and, to sweep all of them, a scale (`… all 660 0.25`).

**Large windows.** A walk grows with the zoom, and the field of view does not. The largest figure is the portrait of an
agent's page, 330 px, which is 660 at the largest zoom, 200%. There the walk in and the walk out, as approved, flashed
over up to 132% of the limit. From 175% zoom on (`LARGE_ZOOM`, `src/core/zoom.mjs`) the portrait walks 1.25 times as long,
and on foot it rises less, does not bob and comes from half as far (a wheelchair rolls the same way). The gestures and the
poses at the end are the same. Desks walk as they do at every zoom. `test/e2e/flashes.test.mjs` holds the worst known cases to 80% of the limit.

## Window, width and zoom

What counts is the width the app has **after** the zoom: a window of 960 at 200% has 480. All of it is in
`layout.mjs`, as plain numbers.

| Class | From | Navigation | Page, gap, card, section | Panels |
|---|---|---|---|---|
| `narrow` | 0 | behind "Menu" | 12, 12, 16, 16 | one column |
| `medium` | 640 | icons with their word below, 128 | 20, 16, 20, 20 | the main one alone, two small ones side by side |
| `wide` | 1200 | full, 252 | 28, 22, 26, 28 | main 8 of 12 and side 4 |
| `widest` | 1600 | full, 264 | 40, 28, 32, 36 | main 6, side 3, a third panel 3 |

- **The least window is 960 x 640 and it opens at 1280 x 800.** No screen needs more. `wide` starts at 1200 and
  not before, because beside a full navigation and a side panel the line of five steps has no room.
- Density multiplies the spaces (`spacing(widthClass, density)`), so the two settings work together. No space
  goes under 8. Text sizes do not change with either; titles follow the class (`TITLES`).
- **The cycle line stands upright** when a step would have less than `LEAST_STEP` (92). It is measured, not
  guessed from the class, because the number of steps is free. It never scrolls sideways.
- **Large screens get more columns, not longer lines.** Text stops at `MOST.text`, help at `MOST.detail`,
  forms and choices at their own limit. A form has its steps beside it. Cards with a line stand side by side as
  often as `CYCLE_CARD` fits. A page starts at the left; a button is as wide as its words.
- Under 520 of height (`SHORT`) the top bar scrolls away with the page.
- **Zoom** is 80 to 200%, in the footer and, larger, in Settings: minus, the value, plus, and "Back to 100%"
  when it is not 100. At the ends the button is unavailable and says why. The new value is said once, in the
  middle of the window and to a screen reader, and stays written in the footer.
- **Full screen** has a button in the footer. While it is on, the same button is "Leave full screen", with an
  edge, in every width. Escape closes what is open first, then leaves.
- On macOS the usual title bar needs no space. If it is hidden one day, `windowButtons` gives the space to
  leave, and nothing in full screen.

## Tokens

| Group | File | Holds |
|---|---|---|
| `PALETTE`, `CUES` | palette | colour by role in four themes; the sign and shape of each state |
| `SOLID`, `FIELD`, `LIGHTS`, `SHEET`, `GLASS`, `ON_FIELD`, `ON_GLASS`, `MOST_BLURRED_LAYERS`, `PATH`, `PATH_SIZE`, `ENTRANCE` | aspect | surfaces and light, the line, the entrance |
| `WIDTHS`, `SHORT`, `SPACING`, `TITLES`, `MENU_WIDTH`, `SPANS`, `MOST`, `CYCLE_CARD`, `LEAST_STEP` | layout | everything that follows the width |
| `ELEVATION`, `RADIUS`, `SPACE`, `TYPE` | look | height, corners, spaces inside a card, text |
| `DENSITY`, `TARGET` | look | comfortable (44) and compact (32) controls; never under 24 |
| `CONTROL`, `MENU`, `TINT`, `FEEDBACK`, `FOOTER` | look | buttons and fields, lists that open, where you are in a list, times of an answer, the foot |
| `MOTION`, `NO_MOTION` | look | durations and their still version |

A component uses tokens only. A new theme is a new entry with the same role names.

## Components

Steps, environments, platforms, rooms and menu items are lists of any length with any names. Texts may be
40% longer: only the footer has a fixed height, and it moves pieces into a menu instead of cutting them.

| Component | Purpose and properties | States | Keyboard | Never |
|---|---|---|---|---|
| Button | one action: `kind` (main, secondary, danger, link), `label`, `onPress`, `busy`, `unavailable` (the reason) | rest, hover, focus, pressed, busy, unavailable | Enter, Space | two main ones on a screen; "OK"; unavailable without a reason; a second run while busy |
| Choice | one of up to seven, all in sight: `label`, `help`, `options`, `value` | rest, hover, focus, chosen | Tab, Enter, Space | hiding three options in a list |
| Short list | one of a few known values: the system's own list, dressed with our values | closed, open, chosen, unavailable, wrong | the system's | redrawing it by hand |
| Field with suggestions | one of many, or of a list that comes from a server: `label`, `help`, `example`, `groups`, `none`, `load`, `value` | closed, open, where you are, chosen, nothing found, loading, not loaded, wrong | as in `design-controls` | deleting what was typed; opening because it took the focus |
| Menu of actions | the project menu: `label`, `items`, `onPick` | closed, open, where you are, current, unavailable with its reason | as in `design-controls` | holding values that belong in a list |
| Zoom | `value`, `values`, `onChange` | rest, at an end | each sign is a button | changing without saying the new value |
| Field | one answer: `label`, `help`, `error`, `optional`, `value` | rest, focus, wrong, read only | Tab | a placeholder as label; clearing text after an error |
| Environment form | an ordered list: `names`, `approver` | named, nameless, just removed (undo) | as Field and Button | removing the last one, the customers' |
| State tag | a state in a word: `tone`, `text` | seven tones | none | colour without word and sign |
| Environment tag | where: `place`, `count`, `name` | first, middle (outlined), last (solid ink) | none | a hue; the name without its bars |
| Cycle line | the steps of a release: `steps`, `onOpen` | done, running, waits for you, stopped, not measured, not started | each step is a button | a fixed number of steps |
| Four answers | `now`, `whose`, `nothing`, `back` | none | none | leaving one out |
| Evidence | what proves a step: `result`, `plain`, `technical` | passed, failed, not measured, not run | Enter opens the detail | technical words first |
| Message | something to know, in place: `tone`, `text`, `action` | seven tones | none | covering a decision |
| Notice | the result of an action, above the footer: `text`, `undo` | shown, closed | Undo, Close | vanishing by itself; carrying an error |
| Footer | `read` (what and when), `demo`, `running`, `version`, `help`, `author` | no project, read, reading, partly read, not read; with an activity; with a new version | Tab; "More" opens the rest | a decision; an invented percentage; text that looks like a button and does nothing |
| Panel, dialog, search | one layer at a time: `title`, `content` | open, closed | Escape closes, focus returns to the opener | a layer on a layer |
| Room, desk | an agent and its place: `agent`, `size` | seven states | each desk is a button | "working" from a silent source |

The rules for lists, buttons, labels, errors and feedback are those of Emberdoor's own skill `design-controls`
(`references/rules.md`), with their sources. They are not repeated here. What this app adds:

- **An open list** starts at the control's edge, from `MENU.least` to `MENU.most` wide. It takes the free space
  below, or opens upward when there is more above, and stands above everything.
- **Where you are** is a light tint with a thin bar; **what is chosen** has the copper check, bold text and
  the selected surface. The bar is there because the tint alone does not reach 3:1. Measured on every row,
  tinted or chosen, in the four themes: text 9.66:1 or more, help 6.09:1 or more, the check 4.19:1 or more.
- **A busy button** keeps its words and its width: the turning sign fits in the margin (`CONTROL.busy`). What
  is going on, then the result, is written beside it.
- **Going back says what comes back**: "Put the draft back", not "Undo".
- **The foot.** On the left what was read and when, and "Example data" when it is so. In the middle one running
  activity with its true amounts, or nothing. On the right zoom, full screen, the version, help, and "Created
  by federicocalo.dev". Under `wide` the last three move into "More", and so does "Full screen" until it is on. The
  content always ends above it.

### One word for one thing

| Italian | English | Not |
|---|---|---|
| Progetto | Project | workspace, repo |
| Versione | Release | build |
| Passo | Step | stage, phase |
| Ambiente | Environment | instance |
| Approvare | Approve | confirm, validate |
| Agente | Agent | bot, worker |
| Controllo | Check | gate |
| Non misurato | Not measured | N/A, skipped |
| Fermare | Stop | cancel, kill |
| Collegamento | Connection | integration |

## After the preview: office, conversation, command line

**Office.** Rooms come from the cycle's steps. The person's desk is the centre and holds only what waits
for them. Rectangles and circles only, which React Native draws with `View`. Up to 8 agents: desk, name,
what it does, since when; up to 24: desk, name, state; above: one square each, with a count and a list for
every room. A list with the same content and actions is one switch away. A handover is one sheet moving
once, on request, and is always written below too.

**Conversation and command line.** One session seen in two ways, in the same state. Before the first
message the app says that Claude Code answers with the person's own account or key, that it may cost, on
which project it acts and what it may do. A permission request says what, where, and what happens if
refused. "Stop the session" is always in reach.

## Accessibility

The target is WCAG 2.2 AA; this is not a conformance claim. Checked by script in the prototype:

- **axe-core 4.14.1**, 351 pictures of the preview's screens: every page in dark, light and high contrast, full
  and solid look, 1280, 960 x 640 and 480 x 320, with menu, search, detail, question and suggestions open; and 54 more
  with only the project's files, and with the example open. No finding. Two things axe leaves to a person: contrast over
  gradients, which the token tests measure, and names that differ from the visible words, not gone through by hand.
- **Sizes**, 1,368 pictures: each zoom step from 80 to 200% in the smallest window, and widths up to 3440, in both
  densities, with only the files, long names, errors, nothing to show and seven environments. Nothing runs off sideways, nothing is cut, no
  step is squeezed. One thing is left: at 3440 New project takes a third of the width.
- **Every state of every page of the preview**, 617 pictures, texts 40% longer among them: nothing cut. The later screens
  were in the same run on an earlier build, 848 pictures.
- **Keyboard**: every page and menu; focus is always seen, never hidden, and goes back where it was.
- **Less motion, less transparency, more contrast**: nothing moves, no blur, nothing lost.

Contrast of the token pairs: `desktop/scripts/check-palette.mjs`. Not done: a screen reader, a person with a
colour vision deficiency, a person who uses the app every day.

## Stores

The app is called Emberdoor. Name, version, mark and addresses stand in one place each, so a
store build can replace them. The mark is "La soglia", an arch and a person on the threshold, from the brand kit. No logo of
another company is used: platforms are written as text.
