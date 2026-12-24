# The desktop app: from the design to the code

For who builds the app. Read `desktop/docs/add-a-part.md` first: this page is written against it, as it is on
`work/desktop-base` at `07bd8c93`, and against `work/desktop-window` at `89cc9a17`. What each thing is for is in
[desktop-app.md](desktop-app.md), colours in [desktop-palette.md](desktop-palette.md). The app is **Emberdoor**,
"the app of Foundry"; in Italian "l'app di Foundry".

The rule of the base holds: **a screen names components, and never a size, a colour or an address.** So most of
this work is in `src/ui`, and the parts change little.

## 1. Order of work

Each step leaves an app that works and can be released. The first four change no screen file.

| # | Step | Files | Done when |
|---|---|---|---|
| 1 | Colours and values | bring `palette.mjs`, `look.mjs`, `layout.mjs`, `aspect.mjs` with their tests; `colours.mjs`, `scripts/colours.mjs` and `design/*` go | the old look with the new colours; `check-palette.mjs --all` passes |
| 2 | Styles that follow the width | `theme.mjs`: section 2 | no number is left in `theme.mjs`; 960 x 640 and 480 x 320 have no sideways scroll |
| 3 | Frame | `frame.jsx`: section 3 | navigation at the side, top bar, foot of one line |
| 4 | Controls | `kit.jsx`: section 4 | every state of each control is in `test/unit/native.test.mjs` |
| 5 | Light, sheets, glass | adapter: section 5 | the field fills the window at 960 and at 2560; the solid version has the same places |
| 6 | Screens that exist | About, Contributors, Connections, Settings, Approvals: section 6 | words from the prototype, in both languages |
| 7 | Cycle and Home | new parts. Under a project only its own facts; invented data only on request, as in `approvals` now | the four answers for every release of the example; "Non misurato" for what nobody has asked |
| 8 | New project | in `project`, as M168 and M159 arrive | nothing starts and nothing is paid without a yes |

If time runs out, stop after 6. If the light is late, leave step 5 out: with `SOLID` everything is complete.

## 2. `theme.mjs`

Today `styles` is one object with its numbers inside. Make it `stylesFor({ theme, density, widthClass, solid })`,
kept for each combination, and let `useInterface()` give the result, so a component still writes `styles.card`.

| Today | Take it from |
|---|---|
| `heading(28)`, `20`, `16` | `TITLES[widthClass].title`, `TYPE.heading`, `TYPE.label` |
| 16/24, 15/22, 14/20 | `TYPE.body`, `TYPE.label`, `TYPE.detail` |
| the margins of `main`, `header`, `footer` | `spacing(widthClass, density).page` and `.section` |
| `gap` 24 and 16 between panels, `box.padding` | `.gap` and `.card` |
| `gap` 4, 8, 12 inside a component | `SPACE.hair`, `.tight`, `.close` |
| `TOUCH_TARGET`, heights of button and field | `DENSITY[density].control` |
| radius 4, 6, 8 | `RADIUS.tag`, `.control`, `.card` |
| `main: { maxWidth: 960, alignSelf: 'center' }` | remove both: text stops at `MOST.text`, help at `MOST.detail`, and panels use the rest |
| `cards` with `flexBasis: 256` | `Panels` and `Panel`, section 4 |
| `coloursFor` | the same call on `PALETTE`; over the field the five roles of `ON_FIELD[theme]` win |

**One source for the width.** `window-rules.mjs` has its own limits, 640 and 1024. Import `widthClassOf` from
`src/ui/layout.mjs` in `window-state.mjs` and remove `CLASSES`. The names are `narrow`, `medium`, `wide`, `widest`;
`wide` begins at 1200 because the cycle line has no room before. `useWindow()` already counts the zoom.

## 3. `frame.jsx`

| Piece | What it does |
|---|---|
| Navigation | `main` is the group "Il progetto", `more` the group "L'app": both at the side, not at the foot. `MENU_WIDTH[widthClass]`; at `medium` the word is under the icon; at `narrow` a button "Menu" opens them in a dialog. Name, mark and "l'app di Foundry" above |
| Project | under the name: a menu of actions with the projects opened before and "Apri un altro progetto…" |
| Top bar | the path of the release that waits, one sentence, and the search. Floats on `GLASS`; under `SHORT` it scrolls with the page |
| Preferences | language and theme leave the header and go to the Settings part |
| Foot | one line of `FOOTER.height`: what was read and when, "Dati di esempio"; then `Pieces place="foot"`; then zoom, full screen, version, help, "Creata da federicocalo.dev". Under `wide` the last ones move into "Altro" |
| `WindowControls`, `FullScreenBar` | become the zoom and full screen of the foot. The way out of full screen is that same button, with an edge and always in sight. The keys stay as they are |
| `StatusLine` | becomes the notice above the foot: it stays until it is closed, and carries the way back when there is one. A new zoom value is said in the middle and goes away, because the foot keeps it |

## 4. `kit.jsx`

The rules for lists, buttons, labels, errors and feedback are in Foundry's skill `design-controls`
(`plugins/foundry-dev/skills/design-controls/references/rules.md`, on `work/interface-details`). Follow it, and take
`menuKey`, `comboboxKey` and `sideFor` from its `templates/controls.js`: they decide what a key does and touch no
page, so they work in React Native as they are. Only the differences are written here.

| Component | Today | Change |
|---|---|---|
| `Button` | `tab` paints its border like the surface; disabled while working | a tab that is not chosen has **no** border: forced colours paint a hidden one. While working it keeps words and width, with the sign in the margin (`CONTROL.busy`). `danger`, only for the last question. `unavailable="why"` in place of a plain `disabled` |
| `Choice` | always `platform.Select` | up to `MENU.inSight` (7) short options side by side or as radio buttons; `platform.Select` above that. No screen changes |
| `platform.Select` | the browser's, plain | the same native list, dressed: `appearance: base-select` with `::picker(select)`. Electron 45.8.2 has it (measured with `CSS.supports`). Where it is missing, the plain one is complete |
| `Suggest` (new) | | a field with suggestions, from `MENU.searchFrom` (15) choices or a list from a server. What was typed stays |
| `Menu` (new) | | a button that opens actions |
| `Frame` | one frame | `raised` becomes a sheet: `SHEET[theme].sheet`, upper edge `shine`, `RADIUS.card`, `ELEVATION.raised`. `calls` adds the copper edge, for the one card that waits for the person |
| `Panels`, `Panel` (new) | | the twelve columns. `<Panel as="main">`, `side`, `third`, `half`: the name is looked up in `SPANS[widthClass]`, so a screen never says a number |
| `Field` | error above the field | error under it, tied to it as now; `optional` writes "(facoltativo)"; the error goes away as soon as it is put right |
| `Table` | | under `medium` each row becomes a small card with its column names |
| `CycleLine` (new) | | `steps`, `onOpen`. Measure with `onLayout`, then `standsUpright(width, steps.length)`. Each step is a button with a border, the waiting one too |
| `FourAnswers`, `Evidence`, `Environment`, `Notice` (new) | | as in the table of [desktop-app.md](desktop-app.md#components) |

Panel, dialog and search can all be React Native's own `Modal`: react-native-web draws it above everything and keeps
the keyboard in it. In a question the focus starts on the safe answer.

## 5. The adapter (`platform.mjs`)

Four additions to `PLATFORM_PARTS`. Each has an answer for a platform that cannot do it.

| Part | In the desktop window | On a native target |
|---|---|---|
| `Light({ light, colour, size })` | an element at `placeLight(light, size)` with `radial-gradient(closest-side, colour, transparent)` | `Image`, stretched, from `scripts/light-picture.mjs` |
| `glass(blur)` | the style `backdropFilter` | `null`, and the kit uses `SOLID` |
| `Overlay({ anchor, onClose })` | an element in the browser's top layer (`popover`), for lists | `Modal`, transparent |
| `useLess()` | `{ transparency, motion }` from the system | `AccessibilityInfo` |

- The field stands behind the frame: `FIELD[theme].base`, then the lights of `LIGHTS`. `calling` is drawn only when
  something waits for the person, from the same number that the navigation shows.
- **When to be solid:** the person asked for it in Settings, the system asks for less transparency or more contrast, or
  Electron says that it draws without the graphics card (`app.getGPUFeatureStatus().gpu_compositing` is not
  `enabled`). Never guess from the speed. That last reading is **to be verified first**: in the hidden test engine it was
  `disabled_software` at one start and `enabled` at the next, for a reason not known. Until it is steady, use the
  other two only, and let the tests set the look themselves, or they may only ever see the solid one.
- `backdropFilter` on at most `MOST_BLURRED_LAYERS`: the bar and one more.
- The content policy does not change: `img-src 'self'` stays. A picture written inside the style is refused by
  it, which is right.

- **The cost of drawing was measured** on a fast Mac, hidden: the full look and the solid one cannot be told apart, and
  gradient and picture cost the same. A slow computer and Linux were not measured: the figures and the limits are in
  [desktop-app.md](desktop-app.md#how-the-light-is-drawn).

## 6. Which part draws which screen

| Screen | Part | Place | From today | Data it waits for |
|---|---|---|---|---|
| Home, "Inizio" | `project` | `main`, first | choose a folder, programs, doctor. Its page becomes Home; programs and doctor go to a card "Questo computer" | M169 for what waits and what moves |
| Welcome | `project`, with no project open | | the button that chooses a folder | none |
| New project | `project`, a state and not a page | | | M168, M159 |
| Approvals | `approvals` | `main` | the project's facts and the example on request, as they are. The page of the platform is opened from here; when M169 comes the answer is read back. Order of a release: what changes, what was checked, what is not known, the four answers, then the one main button | M169 |
| Cycle, Environments | `cycle`, new. Two views in one part | `main` | `Environments` and `Missing` of `project-facts.jsx` move here from `approvals`, which keeps a link; they read the state of `delivery` as now. `cycle.read` moves here with its example | M169 for versions, checks and decisions; M168 |
| Connections | `connect` | `main` | guides, as they are | M167 for the state of each |
| Settings | `settings`, new | `more` | the two choices of the header; adds zoom, density, transparency, motion, contrast. The new ones go in `core/preferences.mjs`, cleaned as the first two | none |
| Project settings | `config` | `main` until Home has a link to it, then `more` | as it is, with the new controls | none |
| Contributors | `contributors` | `more` | as it is | none |
| About | `about` | `more` | as it is, larger mark; pieces with `place: 'about'` follow | none |
| Updates | `updates`, from M170 | `about`, with a piece at the `foot` | | M170 |

`delivery` draws nothing and stays as it is.

Order in `PARTS`: `app, delivery, project, approvals, cycle, connect, config, settings, contributors, about`.

**Two small additions to `definePart`**, both optional, so that a part stays one folder and one line:

- `icon`: the path of a line drawing on a grid of 24, for the navigation.
- `count: (state) => number`: how many things wait for the person. The navigation shows it, and their sum lights the
  copper light. It counts only what waits for *this* person.

Until a screen exists its place is absent: no empty page, no "coming soon".

### What the first preview may say of a real project

It knows only `.foundry/delivery.json`: environments, their use, who approves, addresses. No version, no test, no
decision. The prototype draws exactly this: "Stato della schermata" → "Solo i file del progetto". Build that one first,
because it is what a person sees on the first day.

| Page | Under a real project | Not there |
|---|---|---|
| Home | the project's name; one line with an environment for each step, all "?" and "Versione non letta"; the pages of the platform as the main button; the environments; the offer of the example | copper light, number in the navigation, "Aspetta te", "Dati di esempio" |
| Cycle, Versions | the same line and the same buttons | releases |
| Cycle, Environments | one card for each, with who approves and the address. "Serve per" only when the name does not already say it. Under the title: "L'app non li ha verificati" | version, "Risponde" |
| Approvals | "Non so se una decisione ti aspetta", and the page where one can see | an empty list: it would say that nothing waits, and nobody has looked |
| Foot | "File del progetto letti", with the time | |

The other pictures of the prototype are **the example**. It opens only from "Apri l'esempio", takes every page, says
"Esempio, con dati inventati. Non è il tuo progetto." at the top of each one with "Chiudi l'esempio", and
marks the foot. There the copper light may be lit. So `example` has to be a state of `cycle` that Home and Approvals
read, and no longer one of `approvals` alone.

### Words

The Italian texts are in the prototype (one HTML file, not in the repository: ask for it), screen by screen, with the empty, loading and failed states. Copy them into
`words.mjs` and write the English beside them, with one word for one thing (the table in
[desktop-app.md](desktop-app.md#one-word-for-one-thing)). Three that change today's texts: "Passo", not "Fase";
"Non misurato" for `cnm`, with the tone `unmeasured` and not `warning`; "Fermo" for what a check has stopped.

## 7. The name and the mark

`src/core/identity.mjs` holds every name of the app (the brand kit has its own, `brand/source/brand.mjs`), and the texts use `{app}` and `{product}`: nothing to add there. Three
places still say the old name: `productName` in `desktop/package.json`, which cannot import, so let
`identity.test.mjs` compare it with `APP.file`; the titles of `desktop/README.md` and `desktop/docs/threat-model.md`. The Italian and
English texts of the prototype write the names out: put `{app}` and `{product}` when you copy them.

If the framework changes its name too, the line under the name (`app.line`) has to change: it cannot say "the app of"
itself. That sentence is the maintainer's to choose.

The mark comes from `brand/source/marks.mjs`: `smallInk` and `smallNode` up to 32, `ink` and `node` above. The arch is
`text-default`, the ball `BRAND[400]` in dark and `BRAND[500]` in light; in high contrast `action-primary`.

## 8. Checks to keep

| Check | What it holds |
|---|---|
| `aspect`, `layout`, `look`, `palette`, `light-picture` tests | the values, and text over the strongest light |
| `node desktop/scripts/check-palette.mjs --all` | contrast and distance between states |
| in `test/e2e`, on every page of `PARTS`: 960 x 640 at 100%, and 480 x 320, which is the same window at 200% | no sideways scroll, nothing cut, the content ends above the foot, the main button in sight at 960 x 640 |
| the same at 1920 and 3440 | no line over 95 characters, no button much wider than its words |
| axe, in both themes, with a list, a panel and a question open | names, regions, roles |
| `design-controls`, `check-controls.mjs` on the drawn pages | labels, vague buttons, sizes |
| `emulateMedia` with less motion, more contrast, forced colours | nothing lost, nothing moves |

`test:e2e` looks at 320 pixels already: keep it.

## 9. Not decided, and not known

- Nobody who is not a developer has used it. Five people, tasks 2, 4 and 7, before more screens are built.
- A screen reader has not been used on the design.
- New project at 3440 takes a third of the width: a form does not fill such a window, and nothing better was found.
- Whether Costs has a place: no milestone holds its data.
- The office, the conversation and the command line are drawn in the prototype, and wait for `work/desktop-agents`.
