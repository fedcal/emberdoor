# Where a palette can start, and what else a colour must do

Every script exits 0 when it is done, 1 on findings and 2 when something was not read or not decided. 2 is not a pass.

## From a logo

```bash
node "${CLAUDE_SKILL_DIR}/scripts/recolour-logo.mjs" logo.svg --out brand/logo --tokens src/styles/palette.css
```

Four files are written beside each other, and the original is never touched: `-on-light`, `-on-dark`,
`-ink-dark` and `-ink-light`. A colour that reaches 3:1 on its surface stays as it is; another moves in
lightness and keeps its hue, and a `CHANGED` line says so. Show those lines to the owner of the logo.

- **`NOT DECIDED`**: with several colours, one ink can turn a badge into a blot. Ask which colours are holes
  (white letters on a blue badge) and run again with `--cutout '#ffffff'`, or `--cutout none`.
- **`NOT RECOLOURED`**: a gradient, a pattern, an embedded picture, a translucent colour. It stays as it was in all
  four files. Ask the designer for a flat version.
- **`WARNING`**: under 3:1. WCAG 2.2 SC 1.4.3 asks no contrast of a logotype, so this is advice.

Then open the four files on their surfaces. The script does not see the drawing.

## From a brief

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-seeds.mjs" brief.md
node "${CLAUDE_SKILL_DIR}/scripts/check-seeds.mjs" brief.md --seeds seeds.json
```

The first command lists the sentences that can be answered. When there is none it prints one question: ask it and
wait. Do not invent a brand. Otherwise propose two or three colours, each with the sentence it answers:

```json
{
  "seeds": [
    { "colour": "#0f6e84", "answers": "It must feel calm and awake.", "reason": "a deep teal is quiet and stays clear at night" },
    { "colour": "#6a3fa0", "answers": "We run a night pharmacy.", "reason": "a violet near the night sky" }
  ],
  "avoid": [{ "colour": "red", "answers": "No red: it looks like an emergency room." }]
}
```

The check finds an invented quotation, a colour the brief wants to avoid and two choices that are one. Whether
teal *is* calm stays a judgement: say so. Each seed then goes through the steps of the skill, unchanged.

## From a product that exists

```bash
node "${CLAUDE_SKILL_DIR}/scripts/extract-colours.mjs" . --json colours.json
```

It reads CSS, SCSS, Sass, Less, SVG, the styles, attributes and scripts of HTML, Vue, Svelte, Astro and server templates
(PHP, Twig, ERB and others), JavaScript and TypeScript themes (Tailwind and its `bg-[#0b5fff]` included), JSON, Android
resources, Apple colour sets and Flutter. For each colour: how often, where, and the roles its names and properties suggest. `SAME INTENT?` groups colours closer than 0.02: ask which one is meant.
`NOT READ` means that a gap is left, and the exit code is 2: a file of another kind with a colour noticed in it, a kind that
draws (Stylus, Pug, XAML), a repository inside this one, a link to a place that is not read, a colour computed by a function, a
word such as `red` where nothing says that it is a colour, a class of Tailwind's own palette. Every other file with no reader is
named under `No reader, and no colour noticed`, which is no proof and leaves the exit code alone. Leave out on purpose what
draws nothing: `--exclude '*.py' --exclude infra`. Documents, pictures and fonts are only counted, and so are environment and
key files, which are never opened.

## Series of a chart

```bash
node "${CLAUDE_SKILL_DIR}/scripts/chart-series.mjs" --seed '#0b5fff' --count 5
node "${CLAUDE_SKILL_DIR}/scripts/chart-series.mjs" --type diverging --seed '#0b5fff' --other '#b3261e' --count 7
node "${CLAUDE_SKILL_DIR}/scripts/chart-series.mjs" --check '#0b5fff,#e97125,#80325e'
```

| Type | For | What is measured |
|---|---|---|
| `categorical` | names with no order | 3:1 on the plot surface (SC 1.4.11), and 0.08 between every two, in four visions |
| `sequential` | from little to much | lightness goes one way, in four visions |
| `diverging` | both sides of a middle | the same in each arm, and two ends that differ |

A chart on a dark page needs its own run with `--surface`. Asked for more series than it can tell apart, the script
gives no colours: it says the number it reached and names three other ways, which are direct labels, patterns and small
multiples. The number is what this search found, not a proof that no better set exists.

## States of the product

```json
{
  "states": {
    "draft": { "message": "neutral", "icon": "pencil", "label": "Draft" },
    "paid": { "message": "success", "icon": "check", "label": "Paid" },
    "shipped": { "own": "the parcel team sorts by it all day", "token": "--color-state-shipped", "icon": "truck", "label": "Shipped" }
  }
}
```

Prefer a message state (`success`, `warning`, `error`, `information`, `neutral`). A colour of its own needs a reason,
because every further colour makes the others harder to learn. Two states may share a colour when their icon and
label differ.

| Line | Meaning |
|---|---|
| `TWO TOKENS` | one state, two colours: people learn neither |
| `TWO STATES` | one colour, two states that the map does not join |
| `NOT THE MAP` | the code uses another colour than the map |
| `COLOUR ALONE` | a mark with no text and no picture (SC 1.4.1) |
| `CANNOT TELL` | a rule changes only a colour and its markup was not found: look at the page |

The scan reads names in one rule, one object entry or one condition. A colour chosen in another file is not seen.
