# Recipe: dark first

The dark theme is the one people meet, and the light one is complete beside it. This is a choice about where a product
is used, not about how serious it looks.

## When to use it

- Work in a dark room, or beside pictures and video that must stay the brightest thing: editing, monitoring, a cinema.
- A tool that its users already keep dark all day, by their own account.

## When not to use it

- Long reading, forms and documents used in daylight. Start light and offer dark.
- "It looks modern". That is `design-direction`, and dark answers none of its questions.
- When nobody will keep two themes: one theme done well is better than one and a half.

## Beside the plain version

| Option | Legibility | Speed | Upkeep |
|---|---|---|---|
| Plain: the theme the system asks for, light when it asks for nothing | two themes to check | no cost | two sets of tokens |
| Dark first | the same two themes; pictures and logos made for white need a version for dark | no cost to draw; no saving of battery was measured here | the same two sets, and every picture seen on dark |

## Tokens

The colours with no condition are the dark ones. The light theme sets every one of them again: a token that is
forgotten keeps its dark value, and is found only by the person who uses the light theme.

```css
:root {
  color-scheme: dark;
  --color-surface-default: #141518;
  --color-surface-raised: #1e2024;
  --color-surface-overlay: #282b30;
  --color-text-default: #e3e5e9;
  --color-border-subtle: #3a3d44;
}
[data-theme='light'] {
  color-scheme: light;
  --color-surface-default: #ffffff;
  --color-surface-raised: #ffffff;
  --color-surface-overlay: #ffffff;
  --color-text-default: #18191b;
  --color-border-subtle: #d5d8dd;
}
```

## Code

```css
body {
  background-color: var(--color-surface-default);
  color: var(--color-text-default);
}
.panel {
  background-color: var(--color-surface-raised);
  border: 1px solid var(--color-border-subtle);
}
```

Set `data-theme` on the server or in the head of the page, before the first paint. A theme that is set later shows a
flash of the other one.

## Fallbacks

| Situation | What happens | Why it is written that way |
|---|---|---|
| The system asks for light | your choice, and it must be stated: follow it, or stay dark and show the setting | a person who asked for light in the system expects it here |
| No script | the dark theme | it is the base |
| Forced colours | system colours | nothing in the recipe overrides them |
| Print | not handled here: repeat the light values for `:root` in `@media print` | dark paper wastes ink and is hard to read |

## Cost

To draw: none that this recipe adds. To keep: every screen is looked at twice, and every picture with a white edge
needs a second version (`recolour-logo.mjs` of `design-palette` writes those of a logo).

## Check

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-layers.mjs" src/styles/theme.css --dark-first
```

Beside what it does for layers, it reports a base that is not dark, a missing light theme, a token that the light theme
does not set and a missing `color-scheme`. It does not see pictures.

Source read on 2026-12-31: [CSS Color Adjustment 1, `color-scheme`](https://www.w3.org/TR/css-color-adjust-1/#color-scheme-prop).
Where dark pages are read better is a claim this recipe does not make: no study was read for it.
