# Contrast validation: manifest, thresholds, maths and CI wiring

The validator is `${CLAUDE_SKILL_DIR}/scripts/check-token-contrast.mjs` — Node ≥ 22,
standard library only, no install, no network.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-token-contrast.mjs" \
  src/styles/tokens.css --manifest src/styles/tokens.manifest.json --json .emberdoor/scratch/contrast.json
```

| Exit code | Meaning |
|---|---|
| `0` | every declared pair was measured and passes on every theme |
| `1` | at least one pair is below its threshold, or `--complete` found a theme that lacks a theme token |
| `2` | nothing failed, but something could not be measured: no pairs in the manifest, an unknown `--theme`, a missing file, an undefined token, a colour the script cannot read or one outside sRGB, a minimum lowered with no `loweredBy`, or `--complete` with no token matching `themeTokens` |

A run that both fails and has parts it could not measure exits `1` and prints both. Treat `2` as a
red build: it is the code that tells "clean" from "nothing was looked at".

**What is read as a theme.** `:root`, `html` and a Tailwind `@theme` block are the default theme.
`[data-theme="dark"]` and similar attributes, `.dark`, `.theme-dark` and each `@media` condition are
themes of their own, so a dark block inside `@media (prefers-color-scheme: dark)` never replaces the
light values. Any other scope that sets a colour is printed as "not read as a theme"; when it sets a
token that a pair uses (`.card { --fg: #fff }`), it is also measured as `scope .card`, on top of the
default theme, so that a component cannot put white text on white unseen.

**What is measured.** A colour is measured as the 8-bit value a screen paints: `hsl()`, `oklch()` and
percentages are rounded to whole channels first, so a grey that reaches 4.5:1 only as a fraction fails.

## Manifest format

Place `tokens.manifest.json` next to the tokens file; the validator finds it automatically.

```json
{
  "thresholds": {
    "text": 4.5,
    "large-text": 3,
    "non-text": 3,
    "enhanced": 7
  },
  "themeThresholds": {
    "hc": { "text": 7, "large-text": 4.5, "non-text": 4.5 }
  },
  "pairs": [
    { "foreground": "--color-text-default",  "background": "--color-surface-default", "kind": "text" },
    { "foreground": "--color-text-muted",    "background": "--color-surface-default", "kind": "text" },
    { "foreground": "--color-text-default",  "background": "--color-surface-raised",  "kind": "text" },
    { "foreground": "--color-text-default",  "background": "--color-surface-sunken",  "kind": "text" },
    { "foreground": "--color-text-on-accent","background": "--color-surface-accent",  "kind": "text" },
    { "foreground": "--color-text-link",     "background": "--color-surface-default", "kind": "text" },
    { "foreground": "--color-text-danger",   "background": "--color-surface-default", "kind": "text" },
    { "foreground": "--color-text-default",  "background": "--color-surface-danger-subtle", "kind": "text" },

    { "foreground": "--color-border-default","background": "--color-surface-default", "kind": "non-text" },
    { "foreground": "--color-focus-ring",    "background": "--color-surface-default", "kind": "non-text" },
    { "foreground": "--color-focus-ring",    "background": "--color-surface-accent",  "kind": "non-text" },
    { "foreground": "--color-action-primary","background": "--color-surface-default", "kind": "non-text" },

    { "foreground": "--color-text-default",  "background": "--color-surface-default", "kind": "enhanced", "min": 7 }
  ]
}
```

`over` names the opaque token under a translucent background. `themeTokens` (a list at the top level,
`*` allowed at the end of a name, default `["--color-*"]`) names the tokens every theme must set when
`--complete` runs; when no token matches, the run exits 2 instead of passing. `themeIndependent`, in the
same form, holds the tokens `--complete` must not ask each theme for.
`kind` selects the threshold; an explicit `min` on a pair overrides it.
`themeThresholds` raises the bar for a specific theme (typically `hc`).

**A limit can be raised by anyone and lowered only by a person.** A `min`, `thresholds` or
`themeThresholds` value below the WCAG one for its `kind` (4.5, 3, 3 or 7) is not used unless the pair,
or the manifest at the top level, carries the decision:
`"loweredBy": { "person": "A. Designer", "date": "2026-12-17", "reason": "..." }`: a name, a real date that is
not in the future, and a reason of at least three words. Without a valid record the pair is
not measured and the run exits 2. With it, every run prints a `LOWERED` line naming the person, so that
a copied manifest cannot turn the gate off without anyone deciding it.

### Pairs people forget, and that fail most often

- Text on **every** surface, not just the default one: raised, sunken, accent, and every
  `*-subtle` tinted background.
- The focus ring against **each** surface it can appear on, including accent-filled buttons.
  A focus ring that cannot be seen on the primary button fails SC 2.4.7 (Focus Visible) and SC
  1.4.11 (Non-text Contrast). SC 2.4.11 is another matter: it is about a focused element hidden
  behind other content.
- Placeholder text. It is text and it must reach 4.5:1, which most default greys do not.
- `--color-text-on-accent` against every accent surface (`primary`, `danger`, `success`,
  `warning`). Warning surfaces are usually amber and white text on amber almost never passes.
- Input borders against the form background (SC 1.4.11).
- Link text against body text — not a WCAG threshold, but if links are distinguished from
  surrounding text by colour alone, SC 1.4.1 requires a second cue (underline).
- Chart series colours against the plot background, and against each other.

## Thresholds and the criteria behind them

| Kind | Ratio | Applies to | Criterion |
|---|---|---|---|
| `text` | 4.5:1 | Body text, labels, placeholders, error text | WCAG 2.2 SC 1.4.3 (AA) |
| `large-text` | 3:1 | ≥ 24 px, or ≥ 18.66 px bold | WCAG 2.2 SC 1.4.3 (AA) |
| `non-text` | 3:1 | Control boundaries, focus indicators, meaningful icons and graphics | WCAG 2.2 SC 1.4.11 (AA) |
| `enhanced` | 7:1 | Optional target; required for a high-contrast theme | WCAG 2.2 SC 1.4.6 (AAA) |

Exempt from 1.4.3: disabled controls, purely decorative text, logotypes, and text that is
part of a picture conveying nothing. Do not exempt something merely because it is small or
secondary — "muted" text is still text.

## The maths

WCAG contrast uses relative luminance, not perceived lightness:

```
L = 0.2126·R + 0.7152·G + 0.0722·B      (each channel linearised)
linearise(c) = c/12.92                  if c <= 0.04045
             = ((c + 0.055)/1.055)^2.4  otherwise
ratio = (max(L1, L2) + 0.05) / (min(L1, L2) + 0.05)
```

Ratios range from 1:1 (identical) to 21:1 (black on white).

Two consequences worth knowing:

- The formula is **not** perceptually uniform. Some pairs that clear 4.5:1 still read poorly
  (notably saturated blues on black), and some that fail are legible. The threshold is the
  legal and testable line; passing it is necessary, not sufficient. Judge readability too.
- **The comparison is never rounded.** "The computed values should not be rounded (e.g., 4.499:1
  would not meet the 4.5:1 threshold)", says Understanding SC 1.4.3 (read 2026-12-17). The script
  compares the exact ratio and prints it cut to two decimals, so a failure never reads as 4.50.
- **Alpha is composited.** A translucent foreground is laid over its background before measuring.
  A translucent background has no contrast of its own: name what is under it as `over`, once for the
  darkest and once for the lightest thing it can meet, or the pair is "not measured".

## Non-solid backgrounds

Gradients, images and video behind text cannot be validated from tokens. Measure the
**worst-case** pixel under the text and either (a) declare a token for that worst case and
validate against it, or (b) add a scrim token
(`--color-surface-overlay: rgb(0 0 0 / .6)`) and validate against the composited result.
Record the method used in the manifest as a comment field; automated tools report
`incomplete` here and a human must decide.

## CI wiring

The plugin is not installed on a CI runner. Copy the script into the project first, as `tools/check-token-contrast.mjs`:
it is one file with no import outside Node.

```yaml
- name: Design token contrast
  run: |
    node ./tools/check-token-contrast.mjs \
      src/styles/tokens.css --json contrast-report.json
```

Or as an npm script the whole team can run locally:

```json
{ "scripts": { "tokens:contrast": "node ./tools/check-token-contrast.mjs src/styles/tokens.css" } }
```

Make it a **required** check. A contrast gate that can be merged past is a contrast gate that
will be merged past, and the failures it catches are exactly the ones that are cheap now and
expensive after an accessibility audit.

## What this gate does not prove

It validates declared pairs of solid token colours. It says nothing about:

- text rendered over images, gradients or video (see above);
- colour used as the only carrier of meaning (SC 1.4.1), and whether two state colours can be told
  apart: `design-palette` ships `check-palette.mjs` for both;
- whether the pair is actually used together in the product — a pair that passes on paper and
  is never used adds no value, and a pair used in the product but absent from the manifest is
  invisible to the gate;
- anything outside colour: focus visibility (SC 2.4.7), target size (SC 2.5.8), reflow.

Keeping the manifest honest is the ongoing cost. Whenever a component introduces a new
foreground/background combination, the manifest gains a pair. Reviewers should check for that
the way they check for a missing test. `audit-accessibility` covers everything this gate
structurally cannot.
