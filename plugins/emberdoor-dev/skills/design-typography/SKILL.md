---
name: design-typography
description: Chooses and pairs fonts, sizes and line length, and checks font licences. Use when fonts must be chosen, text is tiring to read or headings do not stand out.
user-invocable: true
argument-hint: "[--check styles.css] [--manifest type.manifest.json]"
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "direction, content and stylesheets -> type choice + CSS + licence rows + check report"
license: Apache-2.0
---

# Text that is easy to read, and fonts you may use

Most of a business site is text. A few measurable things decide whether it is comfortable: how long a
line is, whether a heading stands out, whether it sits with the text it belongs to. This skill sets those by
rule and checks them. Whether a typeface suits the business is a judgement, and a person makes it.

**In the making of a site.** Before this: `design-direction`. Next: build the page, then
`check-rendered-page`, which opens it in a browser. This skill reads the stylesheet and sees no page.

## What it covers and when to use it

Choose the fonts and set the text of a site or app by rule — at most two families, sizes with visible steps, a readable line length, headings set close to their own text, a licence row for each font, and system fonts as a sound first choice — then measure the stylesheet, on any stack, and say plainly what stays a matter of taste. Use when fonts must be chosen or paired, when text is tiring to read or its lines are too long, when headings do not stand out, or when nobody knows whether a font may be used.

## When NOT to use this

- Nobody has said yet who the site is for or what should be remembered: `design-direction` first.
- The sizes exist and only need names and layers: `design-tokens`.
- The question is contrast: `design-palette` or `check-token-contrast.mjs`.
- The project follows a design system. Use its type, and run only the check of Step 5.

## Deliberately not covered

Drawing or changing fonts, print, icon sets, and scripts other than those with separate letters: the line
length here is not right for Chinese, Japanese or Korean. How the page reacts when a visitor widens the
spacing of the text (WCAG 2.2 SC 1.4.12) is tested on the open page by `audit-accessibility`.

## Step 1 — Start from system fonts

Offer this as a real option, not as a fallback: the fonts already on the visitor's device. They arrive at
once, send no request to another company, and need no licence row.

A font of your own must earn its place: it carries the character the direction asks for, or the brand
already uses it. Then:

- **One family is enough for many sites.** Two at most: one with character for headings, one for reading.
  A monospaced font for code and an icon font are counted apart.
- Take only the weights in use, usually two. Each file is a download before the text looks right.
- Serve the files from your own site. A font service receives a request from every visitor.

If the person has no opinion, do not show them a list of names. Set their own headline in two choices, one
of them the system fonts, and ask which one sounds like them.

## Step 2 — Write the licence row before the font

A font is software with a licence. "Free to download" is not "free to use on a business site".

Open the licence that comes with the font, or the page of its maker, and write what it says. Never write a
licence from memory, and never guess it from the name. One row for each font you send to visitors:

```json
{
  "fonts": [
    { "family": "Example Serif", "licence": "OFL-1.1", "source": "fonts/example-serif/OFL.txt", "read": "2026-12-24" }
  ]
}
```

Save it as `type.manifest.json` beside the stylesheets. The [SIL Open Font License](https://openfontlicense.org/open-font-license-official-text/)
(read 2026-12-24) allows a font to be bundled and sold with software when each copy holds the copyright notice
and the licence, so keep that file with the font. For a commercial font, the source is the invoice or the
contract, and you check that it covers websites and the number of visitors. If you cannot find the
licence, do not ship the font.

## Step 3 — Set the text

This sheet uses system fonts and passes the check. Change the values, keep the relations:

```css
:root {
  --font-text: system-ui, -apple-system, "Segoe UI", sans-serif;
  --text-small: 0.875rem;
  --text-body: 1.0625rem;
  --text-heading-3: 1.3125rem;
  --text-heading-2: 1.625rem;
  --text-title: clamp(2rem, 1.5rem + 2.5vw, 3rem);
}
body { font-family: var(--font-text); font-size: var(--text-body); line-height: 1.55; }
small { font-size: var(--text-small); }
p { margin: 0 0 1em; max-width: 62ch; }
h1 { font-size: var(--text-title); line-height: 1.1; margin: 0 0 1rem; }
h2 { font-size: var(--text-heading-2); line-height: 1.2; margin: 2.5rem 0 0.75rem; }
h3 { font-size: var(--text-heading-3); line-height: 1.3; margin: 2rem 0 0.5rem; }
```

| Rule | House limit | Why |
|---|---|---|
| Text families | 2 | a third says nothing new and costs a download |
| Step between two sizes | 1.1 times | closer sizes look like a mistake |
| Largest size against the body text | 1.5 times | otherwise the page has no entry point |
| Line of reading text | 80 characters | the eye loses the next line |
| Line height of reading text | 1.4 | lines run together |
| Space around a heading | more above than below | it belongs to the text under it |

These limits are Emberdoor's own. No standard requires them, and a project changes one under `"limits"` in the
manifest, which each run then prints. `references/measures.md` says where each comes from.

## Step 4 — Keep a relative part in every size

A size written only as `6vw` follows the window, so a visitor who zooms may not get larger text. That is a
documented way to fail WCAG 2.2 SC 1.4.4 Resize Text (AA), technique
[F94](https://www.w3.org/WAI/WCAG22/Techniques/failures/F94). Add a part in `rem`, as in the sheet above.

## Step 5 — Check

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-type.mjs" src/styles
```

Give it the CSS that visitors receive. With utility classes, styles written in script, or a preprocessor
with loops, that means the built folder. A product with no stylesheet lists its values in the manifest
(`references/measures.md`). Exit 0 clean, 1 findings, 2 could not measure. Treat 2 as red: a line length
or a line height that could not be read is not a good one.

| Line | What to do |
|---|---|
| `FAMILIES` | drop one. Usually the third came with a component or an embed |
| `LICENCE` | write the row from the font's own licence, or remove the font |
| `SCALE` | merge the two sizes, or move them apart |
| `ZOOM` | add a part in `rem` |
| `LINE LENGTH` | a narrower `max-width` on the text, not on the page |
| `HEADING SPACE` | move space from below the heading to above it |
| `LINE HEIGHT` | raise it on the reading text only |
| `NOT MEASURED` | name the reading text under `"reading"`, set the missing line height, or give the missing file. A folder called `build`, `dist`, `out` or `vendor` is read only when you name it |

## Step 6 — Say what no script judged

The run ends with `LEFT TO A PERSON`. Pass that on. A clean result means that the text is set with care. It
does not mean that it is beautiful, or that the typeface is the right one. Ask the person to read a full
paragraph on their phone, and to look at the page for five seconds and say what they saw.

## Exit criteria

1. System fonts were offered as one of the options, and a person chose.
2. Every font sent to visitors has a licence row whose source somebody opened.
3. `check-type.mjs` exits 0 on the CSS that visitors receive, and runs in CI.
4. Each changed limit is in the manifest, and the report names it as a choice of the project.
5. The report repeats what was left to a person.

## Degradation

- No Node 22: apply the table of Step 3 by hand and report the result as not measured.
- Spacing that comes from the layout and not from margins: the script says it could not measure it. Look at
  the page: is each heading closer to its own text than to the text before it?

## References

- `references/measures.md`: how each thing is measured, the sources, the manifest, the limits of the check.
- `scripts/check-type.mjs`: no dependency, Node 22 or later.
