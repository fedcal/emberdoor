---
name: design-mobile-first
description: Plans a page for a small screen first, and measures touch targets and sideways scrolling. Use for a responsive layout. For a finished page use check-rendered-page, for a mobile app check-mobile.
user-invocable: true
argument-hint: "[source folder] [--page <url | built.html>]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "page and its visitors -> order of content with reasons + findings in the source + target size and reflow measured"
license: Apache-2.0
---

# The small screen first

On a phone there is one column, so there is one order. Deciding it is deciding what matters, and the
wide layout becomes easy afterwards. Starting from the wide one leaves the phone with what is left over.

## What it covers and when to use it

Plan and check a page for a small screen before the large one — the content written in order with a reason for each item before any column is drawn, then measurements of what works against a phone, such as base styles undone by later queries, full-height screens, fixed bars under a notch, form fields with the wrong keyboard, small touch targets and sideways scrolling at 320 px. Use when someone asks for a mobile-first or responsive layout, asks what comes first on a phone, or wants touch targets and reflow measured. Any stack; installs nothing.

## When NOT to use this

- Nobody knows yet what the page is for: `design-direction`. An order needs a purpose.
- The page is built and looks broken on a phone: `check-rendered-page` finds what is hidden, covered or cut.
- A full accessibility audit: `audit-accessibility`. Two of its criteria are measured here, not the rest.
- The size of text and the length of lines: `design-typography`. Menus, buttons and labels: `design-controls`.

## Deliberately not covered

Native apps, tablets as a design of their own, and gestures. Content written for each device: this skill
orders one content for all of them.

## Step 1 — Write the order, before any column

Ask who opens the page on a phone, where they are, and what they came for. Then write
`docs/content-order.md`, one table for each page:

```markdown
## Home

| # | Content | Why here | On a phone |
|---|---|---|---|
| 1 | What is baked today | people open the page to see if there is bread left | shown |
| 2 | Opening hours and address | the next question, asked while walking | shown |
| 3 | How the oven works | for people who have decided already | hidden: the link "Our oven" under the hours |
```

- **Content** says what the thing is. "Left column" is a place, and places come later.
- **Why here** is a need of the visitor at that point. "It is important" is no reason.
- **On a phone** is `shown`, or `hidden:` and how a phone user reaches it. When there is no way to reach it,
  ask whether anybody needs it on any screen.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-content-order.mjs" docs/content-order.md
```

Show the table to the person and wait for a yes. No layout before that.

## Step 2 — Build from the small side

- The rule with no query is the small screen. A `min-width` query adds what a wide one can carry.
- A query for a **page** asks the window. A component that lives in more than one column width asks its
  **container**, or uses a layout that needs neither. Read `references/containers.md` and write the reason.
- The order in the source is the order of Step 1. Do not reorder it with `order` or a reversed row: the
  keyboard and a screen reader follow the source.
- A bar at the edge gets `padding-bottom: calc(8px + env(safe-area-inset-bottom))`. The insets are zero on a
  rectangular screen, so the rule costs nothing there, and zero everywhere without `viewport-fit=cover` in the viewport tag.
- A full-height screen is `min-height: 100vh; min-height: 100dvh;`, the second line for browsers that know it.

## Step 3 — Check

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-mobile.mjs" src
node "${CLAUDE_SKILL_DIR}/scripts/check-mobile.mjs" src --page dist/index.html --root dist
```

The source is read every time. The page is measured when you give one and a browser is on the machine;
nothing is installed. **Exit 0** clean, **1** findings, **2** a part was not measured, which is not a pass.

| Line | Meaning |
|---|---|
| `base-undone` | a rule for every width that a later `max-width` query takes back |
| `full-height` | `100vh`, or the class for it in Tailwind CSS: taller than the visible part while the bars of the browser show |
| `safe-area` | a bar fixed to the bottom edge that does not use the safe-area inset; at the top edge only when a page asks for the whole screen with `viewport-fit=cover` |
| `keyboard` | a field for an email, a telephone, a number or a code that brings up the letters |
| `autofill` | a field for personal data or a code with no `autocomplete` (SC 1.3.5, level AA, for data about the person) |
| `target-size` | smaller than 24 by 24 CSS pixels, and no exception of SC 2.5.8 (AA) covers it |
| `sideways-scroll` | at 320 CSS pixels the page scrolls sideways (SC 1.4.10, AA), with the element that causes it |
| `CANNOT TELL` | a field whose attributes are computed, or that a component draws (`<TextField name="email">`): look at it on the page |

- Small targets with an exception are listed as `excused`, with which one: inline, spacing, equivalent, user agent.
  A pin on a map, or a table that needs both directions, is claimed by a person: `--allow '.map=essential: the pins
  lie where the places are'`.
- 44 by 44 is SC 2.5.5, level AAA, and is printed as advice.
- A project that has decided to start from the large screen says so with `--large-first 'reason'`. Undone base
  rules then become advice. Do not write that reason yourself.

## Exit criteria

1. The order exists, its check exits 0, and a person agreed to it before the layout.
2. The check of Step 3 exits 0 with a page, or each finding has a decision, or the report says what was not measured.
3. Each shared component names what it answers to: its container, or a layout that needs no query.

## Limits

- What a field is for is read from its name, its label and its binding. A component such as `<TextField>` is not
  opened. Attributes set by a script are seen only on the page.
- In the source, only a rule with the same selector is compared. A class that undoes another class is not seen,
  and neither are Tailwind variants such as `max-md:`.
- Sass in indented syntax and Stylus are named as not read.
- A width in a browser is not a phone: the keyboard, the bars and a finger are not there. Try one real phone.

## References

- `references/containers.md`: window, container or no query at all, with an example of each.
- `scripts/`: no dependency, Node 22 or later. The page is opened by `check-rendered-page`.

Sources read on 2026-12-31: WCAG 2.2 [SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html),
[SC 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html);
[CSS Values 4, viewport units](https://www.w3.org/TR/css-values-4/#viewport-relative-lengths);
[CSS Environment Variables 1](https://www.w3.org/TR/css-env-1/); [Tailwind CSS, height](https://tailwindcss.com/docs/height).
