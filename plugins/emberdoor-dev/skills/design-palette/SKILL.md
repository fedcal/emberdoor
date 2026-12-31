---
name: design-palette
description: Turns a brand colour into a measured light and dark palette, or checks one for contrast and colour blindness. Use when alert or status colours must be chosen. In code use design-tokens.
user-invocable: true
argument-hint: "[colour | logo.svg | brief.md | folder] [--check tokens.css]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "seed colour, logo, brief or existing code -> options -> chosen palette (CSS, JSON, manifest) + check report"
license: Apache-2.0
---

# A palette that was measured, and chosen by a person

One colour goes in. Two or three palettes come out, each with numbers and a trade-off. A person
picks one. Nothing is written before that, and nothing is written when the chosen palette fails its
own check (two states given the same colour, for example).

Two rules decide everything below:

1. **The brand colour is never changed in silence.** It stays in the output as `--brand-seed`. Where
   it cannot do a job, another token does it and the report says which, why, and how far it is.
2. **Colour never carries a meaning alone.** Every state has an icon, a shape and a word (WCAG 2.2
   SC 1.4.1). Distance between colours is a help for the eye, not a permission to drop the cue.

## What it covers and when to use it

Turn one brand or logo colour into a complete, measured palette — brand and neutral scales, surfaces, text, borders, control states and the five message states (success, warning, error, information, neutral) for light, dark and high-contrast themes — and check any existing palette for contrast, for state colours that merge under simulated colour-vision deficiency, and for states that only colour tells apart. Use when a product has a logo and no palette, when alert or status colours must be chosen, when dark mode needs its own colours, when someone asks whether red and green can be told apart, when a logo needs versions for dark or one-colour use, when a chart needs series colours, or when "paid" is green on one page and blue on another.

## When NOT to use this

- The palette exists and only its structure is wrong: use `design-tokens`.
- Only contrast of declared pairs is in question: `check-token-contrast.mjs` in `design-tokens` does it.
- The product uses a platform palette (a government design system, a vendor theme). Use theirs, and
  run only the check of Step 5 on it.
- A chart needs colours: not the message states, whose meaning would leak into the data. Use `chart-series.mjs`,
  in `references/starting-points.md`, and none of the steps below.

## Deliberately not covered

Drawing a logo, colours outside sRGB, print colours, and what a colour means in a given culture. Write
nothing about that last one without a source you opened, with its address and the day; `check-colour-claims.mjs`
finds the sentences that have none. Conformance of a whole page belongs to `audit-accessibility`.

## Step 1 — Get the seed, and say where it came from

| What there is | Start with |
|---|---|
| A colour | this page |
| A logo in SVG | the colour used for actions, below; `recolour-logo.mjs` writes its four versions |
| Only a description | `check-seeds.mjs`: two or three colours, each answering a sentence of the brief |
| A product already on sale | `extract-colours.mjs`: every colour in the code, with its places |

The last three are in `references/starting-points.md`. Read the part you need.

Ask for the colour, or read it. State the file and line you took it from.

```bash
grep -rnoE '(fill|stroke|stop-color)="#[0-9a-fA-F]{3,8}"' --include='*.svg' . | sort | uniq -c | sort -rn | head
grep -rnE -- '--[a-z-]*(brand|primary|accent)[a-z-]*\s*:' --include='*.css' --include='*.scss' . | head
```

Several colours in the logo: the seed is the one used for actions. Ask which, if it is not obvious.
A state colour that is already fixed, for example by law or by a parent brand, is passed as
`--state error=#b3261e`; the others are placed around it.

## Step 2 — Compare the options

```bash
node "${CLAUDE_SKILL_DIR}/scripts/generate-palette.mjs" --seed '#0b5fff' --preview palette-options.html
```

| Option | What it does | What it costs |
|---|---|---|
| `conventional` | The hues people expect | States are only as far apart as the limit asks |
| `harmonised` | States lean towards the brand hue | A little less typical; nothing to lean towards when the seed is grey |
| `separated` | States as far apart as their hues allow, under each simulated vision | Lightness differs more, the set looks less even |

`--preview` writes one HTML page with no script and no request, showing alerts, buttons and text in
light and dark, and as three simulated visions see them.

## Step 3 — Read three lines before you show anything

- **`ADAPTED`**: the brand colour cannot do this job in this theme. Say it in plain words, for
  example: "Your yellow reaches 1.18:1 on white and a button needs 3:1. Buttons use `#a09000`; your
  yellow stays for the logo and large areas." If they would rather keep the seed on the button, the
  honest ways are a dark border at 3:1 around it or a dark surface behind it, not a lower limit.
- **`NOTE … close to "error"`**: a red brand makes every main button look like a destructive one.
  No palette solves that. Destructive actions then need a different form: outlined, with an icon, and a
  verb that names the object.
- **`FINDING`**: the colours given leave no room. Drop a `--state` or a theme, or accept the finding
  in writing.

## Step 4 — Let the person choose

Show at most three options, each with its smallest distance, its tightest contrast and its one-line
trade-off. Recommend one and say why, from what they told you: `separated` for dashboards and alarm
lists read at a glance, `conventional` for most products, `harmonised` for a brand-led page with few
alerts. Then stop and wait. If nobody can answer, leave the preview and the numbers, and write nothing.

After the choice:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/generate-palette.mjs" --seed '#0b5fff' --strategy conventional --out src/styles
```

| File | For |
|---|---|
| `palette.css` | CSS custom properties: primitives, then roles for each theme, with `prefers-color-scheme`, `prefers-contrast` and a `data-theme` attribute |
| `palette.tokens.json` | The same values for iOS, Android, design tools or a build: Design Tokens Community Group format 2025.10, which is a Community Group report and not a W3C standard |
| `tokens.manifest.json` | What the two checkers read: pairs, states, cues, limits |

Role names are those of `design-tokens`, so components need no change. Keep the decision with
`write-adr`, or as a line in the project's own decision log: seed, option, reason, and each `ADAPTED` role.
On a new site the fonts and the text come next: `design-typography`.

## Step 5 — Check, now and in CI

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-palette.mjs" src/styles/palette.css --manifest src/styles/tokens.manifest.json
```

It works on any palette, not only on one made here: `references/checking.md` shows the manifest for
existing CSS and for a product with no CSS at all. Exit 0 clean, 1 findings, 2 could not measure.
Treat 2 as red.

| Line | Meaning | What to do |
|---|---|---|
| `FAIL` | a pair is under its contrast limit | change the role's step, never the limit |
| `TOO CLOSE` | two states merge for the vision named | move one in lightness first; hue helps least for red and green |
| `COLOUR ALONE` | a state has no cue, or two have the same | give each an icon and a word |
| `NOT MEASURED` | a colour, a theme or a cue could not be read | fix the input; this is not a pass |

## Step 6 — Wire the cue, not only the colour

For each state, in the component: the icon is in the markup, the word is text, and the message role
fits its urgency (`status` for success and information, `alert` for an error that needs action now).
The colour is the third signal; `design-controls` has such messages ready. Then take the colour away (greyscale, forced colours) and read the
screen again.

## Step 7 — Keep one meaning for each colour

When the product has states of its own ("draft", "paid", "shipped"), write the map and check it, with the code:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-state-map.mjs" states.json --source src
```

It lists a state that has two colours and a colour that has two states, with file and line. The form of
`states.json` is in `references/starting-points.md`.

## Exit criteria

1. The seed is in the output unchanged, and every `ADAPTED` line was shown to the person.
2. A person chose the option, or nothing was written.
3. `check-palette.mjs` exits 0 on the files in the project, and runs in CI.
4. Each state has an icon, a shape or a word in the component, seen with colours off.
5. The report repeats the limits: the simulation is a model and not a test with people,
   and the distance limit is Emberdoor's default and not a standard.

## Degradation

- No Node 22: give the option table as unmeasured and say so. Do not estimate ratios.
- The seed is a gradient or a photo: ask for the flat colour used on screens.
- The stylesheets use a syntax the checker cannot read: export the values into `"tokens"` in the manifest.

## References

- `references/method.md`: how a value is found, the colour science, the sources, the limits.
- `references/starting-points.md`: from a logo, a brief or existing code; chart series; the state map.
- `references/checking.md`: the manifest, existing palettes, products without CSS, CI.
- `scripts/`: no dependency, Node 22 or later.
