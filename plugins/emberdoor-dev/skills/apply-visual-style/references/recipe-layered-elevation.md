# Recipe: layered elevation

Surfaces at a few fixed heights: the page, a card on it, a dialog over both. Height says what is in front and what
belongs together. It is the plain version of most products, made consistent.

## When to use it

- A screen where something really lies over something else: a menu, a dialog, a bar that stays while the page scrolls.
- Cards that hold separate things a person can open, move or compare.

## When not to use it

- To make a flat list look rich. A line between the rows says the same and is read faster.
- More than three heights over the page. People do not count shadows, so the fourth says nothing.
- Height as the only sign that something can be pressed: a card that opens has a link or a button in it.

## Beside the plain version

| Option | Legibility | Speed | Upkeep |
|---|---|---|---|
| Plain: one surface, lines between the parts | one pair of colours to check | nothing to draw | none |
| Layered elevation | one pair for each height, in each theme, and the edge of the controls | no difference seen in one trial on a fast computer | the heights are tokens, and a check runs in CI |

## Tokens

In a light theme the shadow carries the height. In a dark one it hardly shows, so each surface is lighter than the
one below it.

```css
:root {
  --color-surface-default: #f4f5f7;
  --color-surface-raised: #ffffff;
  --color-surface-overlay: #ffffff;
  --color-text-default: #18191b;
  --color-border-subtle: #d5d8dd;
  --color-border-control: #747981;
  --elevation-raised: 0 1px 2px rgb(0 0 0 / 0.1), 0 2px 6px rgb(0 0 0 / 0.08);
  --elevation-overlay: 0 4px 10px rgb(0 0 0 / 0.14), 0 12px 32px rgb(0 0 0 / 0.16);
  --duration-fast: 120ms;
  --easing-standard: cubic-bezier(0.2, 0, 0, 1);
}
[data-theme='dark'] {
  --color-surface-default: #141518;
  --color-surface-raised: #1e2024;
  --color-surface-overlay: #282b30;
  --color-text-default: #eceef1;
  --color-border-subtle: #3a3d44;
  --color-border-control: #868b94;
}
```

## Code

```css
.card {
  background-color: var(--color-surface-raised);
  color: var(--color-text-default);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--elevation-raised);
  transition: transform var(--duration-fast) var(--easing-standard);
}
.card:has(a:hover) {
  transform: translateY(-2px);
}
.dialog {
  background-color: var(--color-surface-overlay);
  color: var(--color-text-default);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--elevation-overlay);
}
.control {
  background-color: transparent;
  color: var(--color-text-default);
  border: 1px solid var(--color-border-control);
}
@media (prefers-reduced-motion: reduce) {
  .card {
    transition: none;
  }
  .card:has(a:hover) {
    transform: none;
  }
}
```

## Fallbacks

| Situation | What happens | Why it is written that way |
|---|---|---|
| Forced colours | the border stays and takes a system colour | `box-shadow` is forced to `none` in this mode |
| Reduced motion | the card does not move | the two rules at the end; without the second it would jump |
| No `:has()` | the card does not move | nothing is lost: the link in it still shows its own state |
| Print | the border stays | a shadow prints as grey |

## Contrast, measured

With the colours of this recipe, by the script of "Check" on 2026-12-31. A test compares this table with what the script prints.

| Surface | Light text | Light control edge | Dark text | Dark control edge |
|---|---|---|---|---|
| page | 16.12:1 | 4.01:1 | 15.70:1 | 5.33:1 |
| raised | 17.59:1 | 4.37:1 | 14.03:1 | 4.76:1 |
| overlay | 17.59:1 | 4.37:1 | 12.21:1 | 4.14:1 |
| needed | 4.5:1 | 3:1 | 4.5:1 | 3:1 |

## Limits

- **Text: 4.5:1 on every height in every theme.** The highest dark surface is the lightest one, so it decides.
- **A control: 3:1 for its edge or its fill, on every height.** `--color-border-subtle` is for cards and lines, where the
  edge only decorates. It does not reach 3:1, so a field or a button never takes it.
- **A dark height is lighter than the one below.** The shadow does not show there.
- **At most three heights over the page.** The check counts the shadows.

## Cost

Tried once by hand on 2026-12-31, with the code of this recipe: 60 cards, scrolling for 120 frames, 390 pixels wide, on an
Apple M6 with Google Chrome and the page's processor time slowed 4 times. Total time in the browser, two runs each:

| Work | With the shadow | Without |
|---|---|---|
| putting the frames together | 9.0 ms, 9.3 ms | 9.1 ms, 8.9 ms |
| painting the parts that come into view | 5.5 ms, 4.1 ms | 4.6 ms, 3.3 ms |

The runs differ from each other as much as the two columns do, so no cost was seen. It says nothing about a phone, and the
work of the graphics chip is not in it. No script here repeats it. Move `transform` and leave `box-shadow` alone: a shadow
that changes is painted again at every frame.

## Check

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-layers.mjs" src/styles/theme.css src/styles/layers.css
```

It measures the text on each height in every theme, the text of each rule on its own surface, and the edge of each control
(`button`, `input`, `.control` and similar names). It reports a dark height that is not lighter than the one below, a
shadow that is not a token or has no border, a time or a curve written in place, and movement that does not stop.
Name your own tokens with `--levels` and `--text`, more than one with commas. Rules under `@media`
are measured in that condition. Text with no surface of its own, a surface that is a picture or a gradient, and `opacity` read NOT MEASURED and the exit code is 2. It does not see which surface lies on which: that is on the page.

Sources read on 2026-12-31: [CSS Color Adjustment 1, forced colours](https://www.w3.org/TR/css-color-adjust-1/#forced-colors-properties)
for `box-shadow`; WCAG 2.2 [SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) and
[SC 1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast). The limit of three heights, and
lighter surfaces in the dark theme, are Emberdoor's rules and no standard's.
