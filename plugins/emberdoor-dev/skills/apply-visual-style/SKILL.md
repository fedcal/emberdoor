---
name: apply-visual-style
description: Choose and apply a visual style as a recipe with limits — when it fits, when it does not, tokens, plain CSS, fallbacks, cost and a check that proves the text stays readable. Holds the glassmorphism recipe, with contrast measured over the worst possible background, an opaque fallback, and reduced-transparency, reduced-motion and forced-colours rules. Use when someone asks for frosted glass, blur or translucent panels by name, or when text on a translucent surface is hard to read.
user-invocable: true
argument-hint: "[style | --check styles.css]"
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

Recipes today: **glassmorphism**. For any other style, say that no measured recipe exists, then apply the
five questions of Step 1 and the rules of Step 3 by hand, and report the result as unmeasured.

## Step 1 — Ask what the style is for

1. What does the person have to understand from this surface? (It floats; it is pressed; it is apart.)
2. What will be behind it or beside it, at its worst?
3. Who reads it, for how long, on what device?
4. What does the plain version look like? Always offer it as one of the two options.
5. What breaks if the style is taken away? If the answer is "nothing", recommend the plain one.

## Step 2 — Offer two options and let the person choose

| Option | Legibility | Speed | Upkeep |
|---|---|---|---|
| Plain: opaque surface, border, one elevation | known contrast | no cost | none |
| The style asked for | the measured worst case | what the recipe says | its fallback rules and its check in CI |

Recommend one with a reason from Step 1. Wait for the answer.

## Step 3 — Apply it

Read `references/recipe-<style>.md` and keep this order, whatever the style:

1. The opaque, bordered, readable version first. It is the product; the rest is added to it.
2. The effect inside a feature query, with role tokens, never with literal colours in a component.
3. The rules that remove it: reduced transparency, more contrast, forced colours, reduced motion.
4. Only the surfaces named in Step 1.

## Step 4 — Check, and look

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-glass.mjs" src/styles/theme.css src/styles/glass.css
node "${CLAUDE_SKILL_DIR}/scripts/check-glass.mjs" --tint 'rgb(255 255 255 / .6)' --text '#18191b'
```

Exit 0 clean, 1 findings, 2 could not measure. Text coloured by a rule inside the surface
(`.glass p { color: ... }`) is measured too. `--min` can be raised; below 4.5 it needs
`--lowered-by 'person, YYYY-MM-DD, reason'`, and the run prints that decision. Then open the page with the darkest and with the
lightest content behind the surface, at 200% zoom, with the effect switched off, and in forced colours.

## Exit criteria

1. The plain option was offered, and a person chose.
2. The check exits 0 in every theme and runs in CI.
3. With `backdrop-filter` unsupported, or transparency reduced, the surface is opaque and complete.
4. Every control on the surface keeps a 3:1 edge (SC 1.4.11) and a visible focus ring (SC 2.4.7).
5. The cost on the weakest supported device was recorded, or the report says it was not.

## References

- `references/recipe-glassmorphism.md`: the recipe, its numbers and its sources.
- `scripts/check-glass.mjs`: no dependency, Node 22 or later.
