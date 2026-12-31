# Styles that are not recipes, and why

A style becomes a recipe when somebody names a product that uses it and a check can fail on it. Layered elevation and dark first were named by the maintainer
of Emberdoor on 2026-12-31 and are recipes. The styles below were considered on the same day and nobody named a use for them. "Refused" means not offered as measured work. A person can still choose one:
then apply the rules of Step 3 by hand and report the result as unmeasured.

| Style | Why it was refused | What to use |
|---|---|---|
| Neumorphic, soft shadow | The edge of a control is a soft shadow of nearly the same colour, so it does not reach the 3:1 of WCAG 2.2 SC 1.4.11, and forced colours removes shadows. With a real 3:1 border on every control it passes, and no longer looks like the style. | Layered elevation, with a border on each control. |
| Flat minimal | It is the plain version, which every comparison offers already. | The plain row of any comparison. |
| Brutalist, high contrast | Nobody named a use. Its strong contrast is good and needs no recipe; what is left is type and layout, which are the direction of a site. | `design-direction`, then `design-palette`. |
| Gradient surface | Text on a gradient has another contrast at each point, and no check here measures it. | A flat surface under the text, with the gradient where there is no text. |
| Tile grid, bento | It is a layout. The question is which content comes first on a phone, and a surface style does not answer it. | The order of content, before any column. |
