# Recipe: layered elevation

Surfaces at a few fixed heights: the page, a card on it, a dialog over both. Height says what is in front and what
belongs together. It is the plain version of most products, made consistent.

## When to use it

- A screen where something really lies over something else: a menu, a dialog, a bar that stays while the page scrolls.
- Cards that hold separate things a person can open, move or compare.

## When not to use it

- To make a flat list look rich. A line between the rows says the same and is read faster.
- More than three heights. People do not count shadows, so the fourth says nothing.
- Height as the only sign that something can be pressed: a card that opens has a link or a button in it.

## Beside the plain version

| Option | Legibility | Speed | Upkeep |
|---|---|---|---|
| Plain: one surface, lines between the parts | one pair of colours to check | nothing to draw | none |
| Layered elevation | one pair for each height, in each theme | not measured here | the heights are tokens, and a check runs in CI |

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

## Cost

Not measured here. Move `transform` and leave `box-shadow` alone: a shadow that changes is painted again at every frame.

## Check

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-layers.mjs" src/styles/theme.css src/styles/layers.css
```

It measures the text on each height in every theme and reports a dark height that is not lighter than the one below, a
shadow that is not a token or has no border, a time or a curve written in place, and movement that does not stop.
Name your own tokens with `--levels` and `--text`. It does not see which surface lies on which: that is on the page.

Sources read on 2026-12-31: [CSS Color Adjustment 1, forced colours](https://www.w3.org/TR/css-color-adjust-1/#forced-colors-properties)
for `box-shadow`; WCAG 2.2 [SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum). The limit of three heights, and
lighter surfaces in the dark theme, are Emberdoor's rules and no standard's.
