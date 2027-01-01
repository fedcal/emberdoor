# Recipe: glassmorphism

A translucent layer that blurs what is behind it. The blur tells people "this floats above the page,
and the page is still there". That message is the only reason to pay for it.

## When to use it

- A small layer over content that varies and that people want to keep sensing: a toolbar over a map or a
  photo, media controls over a video, a sheet that covers part of a screen for a moment.
- One layer at a time, with little text: a title, a few buttons, one line.

## When not to use it

- Body text, forms, data tables, error messages, anything read for more than a few seconds.
- Whole pages and large panels: the cost grows with the area.
- A plain background. With nothing behind it, glass is a grey box that costs more.
- Glass on glass. What an inner layer sees behind the outer one is defined by a draft that says it has
  no Working Group consensus yet, so it can differ between browsers.
- A list item that repeats. Give the list one surface.

## Beside the plain version

| Option | Legibility | Speed | Upkeep |
|---|---|---|---|
| Plain: opaque surface, border, one elevation | a contrast that is known | no blur to draw | none |
| Glassmorphism | the worst contrast over any background, 4.5:1 with the tint below | more drawing in every frame that scrolls: see Cost | the rules that remove it, and two checks in CI |

## Tokens

The opaque colour comes first; the tint is the same colour with an opacity that passes over black and
over white. With the text colours below, the smallest opacity that passes 4.5:1 is 0.51 for the light
tint and 0.62 for the dark one. The recipe uses more, so that a slightly different text still passes.

```css
:root {
  --color-surface-overlay: #ffffff;
  --color-surface-glass: rgb(255 255 255 / 0.72);
  --color-text-default: #18191b;
  --color-border-strong: #85888f;
}
[data-theme='dark'] {
  --color-surface-overlay: #202225;
  --color-surface-glass: rgb(16 17 20 / 0.78);
  --color-text-default: #eceef1;
  --color-border-strong: #7c7f86;
}
```

Only the default text colour goes on glass. Muted text passes on a known surface, and here the surface
is not known.

## Code

```css
.glass {
  background-color: var(--color-surface-overlay);
  color: var(--color-text-default);
  border: 1px solid var(--color-border-strong);
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .glass {
    background-color: var(--color-surface-glass);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .glass {
    background-color: var(--color-surface-overlay);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
[data-transparency='reduced'] .glass {
  background-color: var(--color-surface-overlay);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
```

The class is plain CSS. In a component framework it goes in the component's own stylesheet, or becomes a
utility; nothing in it needs a framework.

## Fallbacks

| Situation | What happens | Why it is written that way |
|---|---|---|
| No `backdrop-filter` | the opaque surface | the glass is added inside `@supports`, never removed outside it |
| Safari before 18 | works with the `-webkit-` prefix | both lines are needed |
| Reduced transparency asked | the opaque surface | According to MDN browser-compat-data (read 2026-12-17), Chrome supports it from 118, Safari does not implement `prefers-reduced-transparency` and Firefox keeps it behind a flag, so those users are not heard: offer a setting in the product, here `data-transparency="reduced"` on the root |
| More contrast asked | the opaque surface | `prefers-contrast: more` |
| Forced colours | system colours, and the border stays | shadows and background images are removed in this mode, so a glow or a highlight cannot be the edge |
| The layer moves in | no movement under `prefers-reduced-motion: reduce` | add that rule with the transition |

Support data: MDN browser-compat-data, read 2026-12-17. Check it again for your audience.

## Cost

The browser redraws the blurred area whenever something behind it changes, which on a scrolling page is
every frame. Keep one layer, keep it small, and do not animate the radius.

Recorded on 2026-12-31 with the code of this recipe, scrolling, 390 pixels wide, on an Apple M6 with
Google Chrome 159 and the page's processor time slowed 4 times. Time the browser spent drawing one frame, median and
95th percentile:

| Page | Without the blur | With the blur |
|---|---|---|
| one bar, 8% of the window | 0.17 ms, 0.23 ms | 0.63 ms, 0.70 ms |
| one sheet over the whole window | 0.17 ms, 0.23 ms | 0.63 ms, 0.70 ms |
| four bars inside each other | 0.17 ms, 0.23 ms | 0.94 ms, 1.06 ms |

In every run, with the blur and without it, a frame came every 16.7 ms and none was late, which says that this computer is fast and nothing about a phone. The figures are
processor time in the browser. **The work of the graphics chip is not in them**, so a blur over the whole window looks as
cheap as a bar, and it is not known here whether it is. Layers inside each other do show. Measure your own page, and
on the weakest device you support:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure-blur.mjs" dist/index.html --budget blur-budget.json --css src/styles/glass.css
```

`blur-budget.json` holds your limits, for example `{ "addedP95Ms": 2, "blurredShare": 0.25, "nested": 1 }`. There is no
default, because a limit depends on the device. With no browser the script counts the blurred surfaces in the CSS,
says that the cost was not measured and exits 2.

The same file can also limit animation, for example `{ "layoutOrPaint": 0, "endless": 0, "notStoppedByReducedMotion": 0 }`.
Only transform and opacity are cheap to animate ([web.dev](https://web.dev/articles/animations-guide)); the other
limits are yours.

## Check

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-glass.mjs" src/styles/theme.css src/styles/glass.css
```

It finds each rule with `backdrop-filter`, composites the tint over black and over white in every theme,
and reports the lowest contrast the text can have. When some background in between could give the text
its own colour, the lowest is 1:1. It also reports a missing `@supports`, a missing reduced-transparency
or reduced-motion rule, and a missing border. A surface that only ever lies over known colours can say
so with `--over '#dddddd,#ffffff'`. Exit 2 means it could not read a colour, and is not a pass.

The blur radius is not in the sum. Blur evens out what is behind the surface; it does not stop the
whole background from being dark.

Sources read on 2026-12-17: [Filter Effects 2](https://drafts.csswg.org/filter-effects-2/) (Working
Draft), [Media Queries 5](https://www.w3.org/TR/mediaqueries-5/) (Working Draft),
[CSS Color Adjustment 1](https://www.w3.org/TR/css-color-adjust-1/), WCAG 2.2
[SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) and
[SC 1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast).
