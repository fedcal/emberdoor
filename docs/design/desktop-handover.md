# The desktop app: from the design to the code

What of the design is built, what is not, and what nobody knows yet. The first version of this page, of 2026-12-24, was the list of work for
building the design. Most of that work is in `main`, so the instructions went and this is what is left of them, on 2026-12-25.

Read elsewhere: what each thing is for in [desktop-app.md](desktop-app.md), colours in [desktop-palette.md](desktop-palette.md), how a part is
made in `desktop/docs/add-a-part.md`.

The rule that holds all of it: **a screen names components, and never a size, a colour or an address.**

## The eight steps

| # | Step | State | Where |
|---|---|---|---|
| 1 | Colours and values | done | `palette.mjs`, `look.mjs`, `layout.mjs`, `aspect.mjs` in `desktop/src/ui`. The product's own colours come from `brand/source/palette.mjs` |
| 2 | Styles that follow the width | done | `theme.mjs` and `theme-styles.mjs`, for each theme, density, width and solid look |
| 3 | Frame: navigation at the side, foot of one line | done | `frame.jsx`, `navigation.jsx` |
| 4 | Controls | in part | `controls.jsx`, `kit.jsx`, `path.jsx`. A field with suggestions is not there |
| 5 | Light, sheets, glass, and the solid look | done | `surfaces.jsx`, and the adapter in `src/web` |
| 6 | Screens that existed | done | About, Contributors, Connections, Settings, Approvals |
| 7 | Cycle and Home | done for what the first preview can say | the parts `cycle`, `project`, `delivery` and `remote`. The output of the delivery cycle waits for M169 |
| 8 | New project, from an idea to its environments | **not started** | M168 and M159. The requirement is `REQ-DESK-044` |

## Which part draws which screen

| Screen | Part | Place | What it still waits for |
|---|---|---|---|
| Home and Welcome | `project` | `main` | M169, for what moves in the cycle |
| Cycle and Environments | `cycle` | `main` | M169, for checks and decisions of the cycle |
| Approvals | `approvals` | `main` | M169; the yes given in the app is M190 (D163) |
| Connections | `connect` | `main` | M167 |
| Configuration | `config` | `main` | M168 |
| Plugins | `plugins` | `main` | M193. It came after the first version of this page |
| Settings | `settings`, with `display` | `more` | nothing |
| Contributors, About | `contributors`, `about` | `more` | nothing |
| Updates | `updates` | a piece of About | M170 |

`delivery` draws a piece of the foot, `remote` reads from GitHub when a person asks, and `app` holds the state that all share. **Until a screen exists its place is
absent:** no empty page, no "coming soon".

## Rules to keep when a screen is added

- **What is not known is said.** Under a real project a page shows its own facts and what was read, with the time. "I do not know whether a decision waits for you"
  is right; an empty list is wrong, because it says that nothing waits when nobody has looked.
- **The example takes every page.** It opens only when a person asks, says at the top of each page that its data is invented, and is closed from there.
- **The copper light and the number in the navigation** come from the same count, and only for what waits for *this* person.
- **One word for one thing:** the table in [desktop-app.md](desktop-app.md#one-word-for-one-thing).
- **Names stand in one place:** `desktop/src/core/identity.mjs`. The texts use `{app}` and `{product}`.
- **The width has one source:** `widthClassOf` in `layout.mjs`.
- **Lists, buttons, labels, errors and feedback** follow the skill `design-controls` when it is in `main` (M180); it is on `work/interface-details`.

## Checks to keep

| Check | What it holds |
|---|---|
| the tests `aspect`, `layout`, `look`, `palette`, `light-picture` | the values, and text over the strongest light |
| `node desktop/scripts/check-palette.mjs` | contrast, and distance between states |
| `test/e2e/window.test.mjs`, on every page | no sideways scroll, nothing cut, the main action reached with the keyboard |
| axe-core, in the tests of each page | names, regions, roles, in both languages and both themes |

Asked for by the design and not found among the tests by their names on 2026-12-25: the length of a line at 1920 and 3440, and `check-controls.mjs` of
`design-controls` on the drawn pages.

## Not decided, and not known

- Nobody who is not a developer is recorded as having used it. The design asked for five people, before more screens are built.
- A screen reader has not been used, neither on the design nor on the app (`REQ-DESK-012`).
- A form at 3440 takes a third of the width, and nothing better was found.
- Whether Costs has a place: no milestone holds its data.
- The cost of drawing was measured on one fast computer, not on a slow one, nor on Linux: see [desktop-app.md](desktop-app.md#how-the-light-is-drawn).

**Replaced.** The office, the conversation and the command line were to wait for `work/desktop-agents`. The office and the conversation are now planned
in M177 and M192, and drawn again with human figures (D164). For the command line the link that opens the person's own terminal is what exists (Q202).
