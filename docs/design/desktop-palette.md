# The colours of the desktop app

The values are the product's own, in [`brand/source/palette.mjs`](../../brand/source/palette.mjs). Those of the environments are in
[`desktop/src/ui/palette.mjs`](../../desktop/src/ui/palette.mjs), through which the app reads all of them, a plain module with
no dependency. This page says why they are what they are and how to use them. They are measured by
`node desktop/scripts/check-palette.mjs`, which uses Emberdoor's own `design-palette` checker, and by
`desktop/test/unit/palette.test.mjs`.

## The choices

| Choice | Reason |
|---|---|
| The copper is the site's: `#c2622f`, `#a8481c`, `#f0b48a` | The app and the site are one family. All three are used unchanged |
| The greys are the cool ones the site shows, not a grey made from the copper | On a warm grey the copper, the warning and the error all look warm. On slate the copper is the only warm thing that is not a state |
| Copper marks only what can be acted on or is selected | The eye finds the next action. A decoration in copper takes that away |
| In dark, a main button is `#f0b48a` with dark text | It is what the site does. `#c2622f` reaches 4.13:1 with white, which is below AA |
| `#c2622f` marks the selected item in light and in dark | It reaches 3:1 on every surface in both, so the sign of "you are here" does not change with the theme |
| "Could not be measured" is ink (almost white in dark) with a question mark | It must not look like a pass, nor like a warning. No hue: there is no verdict |
| An environment has no hue: outlined, outlined on a deeper grey, then solid ink for the one the customers use | It is a place, not a verdict. Every hue already means a state or an action. The bars and the name say which one it is; the weight says how close it is to the customers |
| The fill of a state is also its border | The checker measures the fill. The kit paints the border, so what is measured is what is seen |

## Roles

`PALETTE[theme][role]`, where the theme is `light`, `dark`, `hc` or `hc-dark`. `hc` is for a person who
asked the system for more contrast.

| Role | For |
|---|---|
| `surface-default`, `-sunken`, `-raised`, `-overlay` | the page, what lies lower (bars, code), cards, what stands above everything |
| `text-default`, `-muted`, `-subtle` | the text, help, details. `text-subtle` only for short text |
| `border-strong` | the edge of a control. `border-default` and `border-subtle` are only decoration |
| `action-primary` with `text-on-accent`, `text-link`, `focus-ring` | what can be acted on |
| `surface-selected` with `border-selected` | what is selected. The border has to be there: the fill alone is too faint |
| `surface-text-selection` with `text-on-text-selection` | text selected with the pointer |
| `surface-<tone>`, `text-on-<tone>`, `border-<tone>` | the mark of a state |
| `surface-<place>`, `text-on-<place>`, `border-<place>` | the tag of an environment. The border has to be there: the fill alone is too faint |
| `surface-<tone>-subtle`, `text-<tone>` | a message or a badge |

The tones are `success`, `danger`, `warning`, `info`, `neutral`, `unmeasured` and `demo`. The places are
`env-development`, `env-acceptance` and `env-production`. `CUES` gives each one its mark: a sign for a
state, and one, two or three filled bars for an environment. The word is always there too.

The roles of `src/ui/colours.mjs` are all here with the same names, so `PALETTE` can take its place in one
line. `scripts/colours.mjs` and the two files in `desktop/design/` then have no use.

## What was measured

185 pairs and 28 couples of tones in each theme; each couple is measured four times, for typical vision
and for simulated protan, deutan and tritan vision. The copper of the actions is measured with the tones.
Environments are not in the couples: their greys are close to the grey states on purpose, and a tag with bars
and a name is not read by its colour.

| Theme | Pairs that pass | Text pairs at 7:1 or more (AAA) | Closest two tones (the limit is 0.080) |
|---|---|---|---|
| light | 185 of 185 | 61 of 77 | 0.083 |
| dark | 185 of 185 | 70 of 77 | 0.084 |
| hc | 185 of 185 | 74 of 77 | 0.080 |
| hc-dark | 185 of 185 | 72 of 77 | 0.083 |

The words of a state reach 7:1 on their own tint and on every surface, in every theme. What stays between
4.5:1 and 7:1: the sign on some fills, `text-subtle`
and links in light.
The limits are WCAG 2.2 SC 1.4.3 and 1.4.11; in the two high contrast themes text needs 7:1 and edges
4.5:1, and the sign on a fill 4.5:1. The distance limit is Emberdoor's and not a standard, the simulation is
a model, and no person with a colour vision deficiency has tried the app.

## Forced colours

When the system imposes its own colours (Windows contrast themes), it replaces fills and borders. What is
left is the border, the sign and the word. So:

- Give every surface, badge and button a border, even where a fill is enough to the eye.
- **Do not hide a border by painting it like the surface.** The system paints it, and every item of a menu
  then looks selected. An item that is not selected has no border at all. Today's `Button` with `plain`
  hides its border this way and has to change.
- Do not turn the system's colours off for a component.

## What not to do

- Do not use a scale (`BRAND`, `NEUTRAL`) or a literal colour in a screen.
- Do not use copper for a title, an icon that does nothing, or a chart.
- Do not use a state's colour for anything else, and do not use `danger` because production is dangerous.
- Do not show a state with its colour alone.
- Do not use `neutral` for a check that could not measure: that is `unmeasured`.
- Do not lower a limit to keep a colour. Change the colour.
