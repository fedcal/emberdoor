---
name: apply-visual-style
description: Choose and apply a visual style as a recipe with limits — when it fits, when it does not, tokens, plain CSS, fallbacks, cost and a check that proves the text stays readable. Holds recipes for glassmorphism, layered elevation and dark first, a paint budget for blur and animation, and the styles refused with their reason. Use when someone asks for frosted glass, blur, card shadows or a dark-first look by name, or when text on a translucent surface is hard to read.
user-invocable: true
argument-hint: "[style | styles.css]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "product, audience and devices -> chosen style -> tokens + CSS + check result"
license: Apache-2.0
---

# A visual style, with its limits

A style is worth having when it helps people understand the screen: what floats, what can be pressed,
what belongs together. It is a cost everywhere else. This skill applies a style only where it earns its
place, and leaves behind a check that fails when the style stops being readable.

## When NOT to use this

- Nobody named an effect: "make it modern" or "it looks generic" starts with `design-direction`.
- The colours are not settled: run `design-palette` first. A tint needs a surface colour to come from.
- The flow is the problem: `ux-review`. No surface treatment fixes a step that should not exist.
- The request is for a logo, an illustration or a marketing concept.

## Deliberately not covered

Type choice (`design-typography`), icon drawing, illustration, animation design beyond switching it off, and native platform
materials: on iOS, Android and Windows use the system's own, which already follow the person's settings.

Recipes today: **glassmorphism**, **layered elevation**, **dark first**. `references/refused-styles.md` lists the styles that
were considered and refused, with the reason and what to use. For any other, say that no measured recipe exists, apply
the questions of Step 1 and the rules of Step 3 by hand, and report the result as unmeasured.

## Step 1 — Ask what the style is for

1. What does the person have to understand from this surface? (It floats; it is pressed; it is apart.)
2. What will be behind it or beside it, at its worst?
3. Who reads it, for how long, on what device?
4. What does the plain version look like? Always offer it as one of the two options.
5. What breaks if the style is taken away? If the answer is "nothing", recommend the plain one.

## Step 2 — Offer two options and let the person choose

```bash
node "${CLAUDE_SKILL_DIR}/scripts/compare-styles.mjs" glassmorphism
```

It prints the plain version and the style asked for, with what each costs in legibility, speed and upkeep, from the
recipes. Exit 1 is a refused style with its reason, exit 2 a style nobody measured. Show both options every time, even
when the person named only one.

Recommend one with a reason from Step 1. Wait for the answer.

## Step 3 — Apply it

Read `references/recipe-<style>.md` and keep this order, whatever the style:

1. The opaque, bordered, readable version first. It is the product; the rest is added to it.
2. The effect inside a feature query, with role tokens, never with literal colours in a component.
3. The rules that remove it: reduced transparency, more contrast, forced colours, reduced motion. Durations and
   easings are tokens, so that one rule stops them all.
4. Only the surfaces named in Step 1.

## Step 4 — Check, and look

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-glass.mjs" src/styles/theme.css src/styles/glass.css
node "${CLAUDE_SKILL_DIR}/scripts/check-glass.mjs" --tint 'rgb(255 255 255 / .6)' --text '#18191b'
node "${CLAUDE_SKILL_DIR}/scripts/check-layers.mjs" src/styles/theme.css src/styles/layers.css
node "${CLAUDE_SKILL_DIR}/scripts/measure-blur.mjs" dist/index.html --css src/styles/glass.css
```

The first two are for glass, the third for elevation and, with `--dark-first`, for a dark base; the last measures the
cost of the blur in a hidden browser. Exit 0 clean, 1 findings, 2 could not measure.
With `--budget budget.json` the last command also judges animation: `layoutOrPaint`, `running`, `animatedShare`,
`endless` and `notStoppedByReducedMotion`, each a limit of the project. A canvas, a frame of another site and movement that a script keeps making in the first screen are named as not read, and give 2. Slow movement by a script, or movement that ends as soon as the page has opened, or that starts later or after a click, may be missed. Below the first screen, only animations, frames, canvases and quick changes of an element's own style are noticed:
an animated image, or anything else that a script moves there, may be missed. Text coloured by a rule inside the surface
(`.glass p { color: ... }`) is measured too, and `check-layers.mjs` measures the edge of controls on every height. `--min` can be raised; below 4.5 it needs
`--lowered-by 'person, YYYY-MM-DD, reason'`, and the run prints that decision. Then open the page with the darkest and with the
lightest content behind the surface, at 200% zoom, with the effect switched off, and in forced colours.

## Exit criteria

1. The plain option was offered with the three costs of each, and a person chose.
2. The check of the recipe exits 0 in every theme and runs in CI.
3. With `backdrop-filter` unsupported, or transparency reduced, the surface is opaque and complete.
4. Every control on the surface keeps a 3:1 edge (SC 1.4.11) and a visible focus ring (SC 2.4.7).
5. The cost on the weakest supported device was recorded, or the report says it was not.

## References

- `references/recipe-glassmorphism.md`, `recipe-layered-elevation.md`, `recipe-dark-first.md`: read only the one chosen.
- `references/refused-styles.md`: what is not offered, and why.
- `scripts/`: no dependency, Node 22 or later. `data/blur-cost.json`: the runs behind the figures of the glass recipe.
