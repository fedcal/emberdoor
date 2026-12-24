# The desktop app: people, screens, components

Status: a proposal for the maintainer, with a clickable prototype. It does not say that a screen exists:
the screen map does. Colours are in [desktop-palette.md](desktop-palette.md), values in
`desktop/src/ui/palette.mjs`, `look.mjs` and `aspect.mjs` beside it. Nobody outside the project has tried it yet.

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
| Home | what needs you now, then what moves | yes | M169 |
| New project | five steps: idea, people, where the work is kept, environments, before starting | yes | folder today; M168, M159 |
| Cycle, with the detail of a step | every release from idea to customers, and what proves each step | yes | demo; M169 |
| Approvals | what changes, what can go wrong, what is not known, what was checked; then the platform's page | yes | demo; M169 |
| Connections | active, missing, cannot be checked | yes | M167 |
| About, Contributors | repository, federicocalo.dev, people, documentation, licence, privacy, report a problem | yes | in progress |
| Settings | look, language, updates | yes | partly |
| Checks | what is wrong, its effect, what to do | later | `foundry doctor` runs; M168 |
| Environments, inside Cycle | what runs where, who approves, how to go back | yes | addresses only; M168, M169 |
| Updates | what changes, restart now or at closing | later | M170 |
| Costs | what is known and from where; "not known" otherwise | later | no milestone: needs a decision |
| Office | who works on what, who waits for whom | later | M171, and the study on `work/desktop-agents` |
| Conversation, command line | talk to the session or to one agent | later | the study on `work/desktop-agents` |

The preview's navigation has six places: Home, Approvals, Cycle, Connections, Settings, About. Environments
is the second view of Cycle. A later screen is not shown empty: its place, its links, its counts, its search
results and the sentences that name it are all absent until it exists. Home then shows what runs where in
place of problems and spending.

A screen on demo data says so in the footer, always. Search (Ctrl/Cmd+K) reaches every page and release; nothing paid starts there.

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
- **Glass only on what floats**: top bar, side panel, search, dialogs. At most two blurred layers, never one
  on another. Text, tables, menus and decisions stand on solid surfaces.
- **The line of the cycle** is the signature: top bar, Home, Cycle.
- The app follows the system's light or dark.

| Surface | Without blur |
|---|---|
| Top bar, search | `GLASS[theme].solid`, same edge |
| Frame of panels and dialogs | the same solid; the sheet inside is already solid |
| Footer | already solid: nothing passes behind it, so a blur would cost and show nothing |

The solid version also serves less transparency, more contrast, and any platform where blur is missing or
slow. A native blur would need a dependency, to choose when a native target starts; the design does not.

### Calm or bold

The prototype has both, for the maintainer to choose. Only one goes in the app. Structure, words, order and
keyboard are the same; the values change.

| | Calm: `look.mjs` | Bold: `aspect.mjs` on top of it |
|---|---|---|
| Behind everything | one flat colour | `FIELD`: a blue light always, a copper light only while something waits for the person |
| Cards, navigation, footer | solid | `SHEET`: translucent, with a lit upper edge (`shine`) and a soft shadow |
| Top bar and menus | solid menu, glass bar | `BOLD_GLASS`: both glass, and the light passes behind them |
| Cycle line | thin, white | `PATH`: what is done is lit, the last stretch turns copper towards the person, what has not begun is an unlit track |
| Titles | 28, 600 | `BOLD_TYPE`: larger and lighter; the text people read keeps its size |
| Space | `SPACE` | the same by `AIR`; controls and rows are not changed |
| Motion | three pulses, then still | also `ENTRANCE`: sheets rise once, the light comes up, the path fills. Then nothing moves by itself |

- **A sheet is translucent but not blurred.** Only the field passes behind it, and the field is already soft.
  So the rule of two blurred layers holds with any number of cards.
- **Text on a sheet is measured where the light is strongest**, for each light alone and for both together.
  `text-muted`, `text-link` and the edges are stronger there: take them from `ON_FIELD`.
- On the thin glass of the bar only `text-default` may be written.
- Less transparency: `SOLID_SHEET`, no field, no blur. More contrast: the same, and no glow. Forced colours:
  the system's own edges. A mark made only of a fill and a glow vanishes there, so every step of the line has
  a border, also the one that waits for the person.
- The bold look costs more to draw: two or three large gradients, and up to two blurs. The cost has not been
  measured. A slow machine can use `SOLID_SHEET` and keep the rest.
- React Native: gradients need `experimental_backgroundImage` or a picture of the field; on the web, CSS. A
  picture is the choice that depends on nothing.

## Tokens

| Group | Holds |
|---|---|
| `PALETTE`, `CUES` | colour by role in four themes; the sign and shape of each state |
| `GLASS`, `ON_GLASS`, `LIGHT`, `MOST_BLURRED_LAYERS` | floating surfaces and what may stand on them |
| `FIELD`, `SHEET`, `SOLID_SHEET`, `ON_FIELD`, `BOLD_GLASS`, `PATH`, `BOLD_TYPE`, `AIR`, `ENTRANCE` | the bold look; not needed if the calm one is chosen |
| `ELEVATION`, `RADIUS`, `SPACE`, `TYPE` | height, corners, spaces, text |
| `DENSITY`, `TARGET` | comfortable (44) and compact (32) controls; never under 24 |
| `CONTROL`, `MENU`, `TINT`, `FEEDBACK` | buttons and fields, dropdown menus, where you are in a list, times of an answer |
| `FOOTER` | the line at the bottom of the window |
| `MOTION`, `NO_MOTION`, `BREAKPOINTS` | durations and their still version; widths where the layout changes |

A component uses tokens only. A new theme is a new entry with the same role names.

## Components

Steps, environments, platforms, rooms and menu items are lists of any length with any names. Texts may be
40% longer: only the footer has a fixed height, and it moves pieces into a menu instead of cutting them.

| Component | Purpose and properties | States | Keyboard | Never |
|---|---|---|---|---|
| Button | one action: `kind` (main, secondary, danger, link), `label`, `onPress`, `busy`, `unavailable` (the reason) | rest, hover, focus, pressed, busy, unavailable | Enter, Space | two main ones on a screen; "OK"; unavailable without a reason; a second run while busy |
| Dropdown menu | choose one of many: `label`, `help`, `groups`, `value`, `none`, `load`, `unavailable`, `onPick` | closed, open, where you are, chosen, unavailable, searching, no result, loading, error | arrows, Home, End, Page Up and Down, letters, Enter; Escape and Tab close and focus returns | a system select; an action, except one last entry that opens something new |
| Choice | two to four options side by side: `label`, `options`, `value` | rest, hover, focus, chosen | Tab, Enter, Space | more than four |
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

### The dropdown menu in detail

- The list starts at the button's edge and is as wide or wider, from `MENU.least` to `MENU.most`. It takes
  the free space below, or opens upward when there is more above, and stands above everything.
- **Where you are** is a light tint with a thin bar; **what is chosen** has the copper check, bold text and
  the selected surface. The bar is there because the tint alone does not reach 3:1.
- From `MENU.searchFrom` choices a search field appears with its icon, "Search..." and the number of
  results. It has the only focus ring. Group titles stay visible while the list moves.
- An unavailable choice keeps its full text colour, has a dash, and says why.
- It opens in `MENU.open`, at once with less motion.
- Measured on every row, tinted or chosen, in the four themes: text 9.66:1 or more, help 6.09:1 or more,
  the check mark 4.19:1 or more (3:1 is asked of a sign).

### The footer in detail

On the left what was read and when, and "Example data" when it is so. In the middle one running activity
with its true amounts, or nothing. On the right the new version or the current one, help, and "Created by
federicocalo.dev". In a window under `BREAKPOINTS.compact`, help and author move into "More". The content
always ends above it.

### Rules for controls

- **Actions.** A verb and its object: "Prepare the project without starting". What cannot be undone asks
  first, names the thing and repeats it on the red button. What can be undone happens at once, with Undo.
- **Labels.** Always visible. "Optional" is written. An error stands under its field and says how to fix it.
- **Feedback.** A press is answered within `FEEDBACK.answer`. A wait changes the button's words, keeps its
  width and blocks a second run; the result appears beside it and is announced. A notice stays until it is
  closed or the person does something else, so nobody reads against a clock.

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

The target is WCAG 2.2 AA; this is not a conformance claim. Checked by script in the prototype: names of
controls, visible focus, focus returning to the opener, sizes, nothing past the edge in windows 1440,
1024, 900 and 720 wide (720 is 1440 at 200% zoom), menus inside the window and on top, less motion, less
transparency, more contrast. Contrast of the token pairs: `desktop/scripts/check-palette.mjs`. Not done: a
screen reader, axe, a person with a colour vision deficiency.

## Stores

Name, version, mark and addresses stand in one object, so a store build can replace them. No logo of
another company is used: platforms are written as text.

## Build order for the preview

1. Swap the colours, add `look.mjs`, and give plain buttons a real edge: today a plain button paints its
   border like the surface, so in forced colours every menu item looks selected.
2. Button, Field, Dropdown menu, Choice, State tag, Message, Notice, with their states as tests.
3. Navigation, top bar, footer, panel, About, Contributors, Settings, Welcome.
4. Four answers, cycle line and evidence; then Home, Cycle and Approvals on demo data, marked as such.
5. New project with the environments form; Connections, as M167 and M168 arrive.

If time runs out, search and glass wait first: the solid version is complete without them.

Dependencies: none for these steps. On the web a menu can use the browser's top layer (`popover`); a native
target would use `Modal`. Icons stay an adapter that draws SVG on the web; `react-native-svg` would be
needed on native. The command line will need a terminal component and a pseudo terminal, for the study to
choose.
