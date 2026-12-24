# How type is measured

## What is a standard here, and what is not

| Statement | Status |
|---|---|
| Text can be resized to 200% without loss | **Standard.** WCAG 2.2 SC 1.4.4 (AA). A size in viewport units alone is likely to fail it: technique F94, which adds that media queries or controls on the page may change that. The check reports it as likely |
| Nothing is lost when a visitor sets line height to 1.5, space after paragraphs to 2, letter spacing to 0.12 and word spacing to 0.16 times the font size | **Standard.** WCAG 2.2 SC 1.4.12 (AA). It does **not** ask you to use those values: "Content is not required to use these text spacing values." It is tested on the open page, so this check says nothing about it |
| Lines of at most 80 characters, line spacing of 1.5 | **Not required at AA.** SC 1.4.8 (AAA) asks that a mechanism is available to get them, and says that content is not required to use the values |
| Every limit in `check-type.mjs` | **House rule** of Emberdoor. The figure of 80 characters is borrowed from SC 1.4.8; the others are choices |

Read in [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and in
[F94](https://www.w3.org/WAI/WCAG22/Techniques/failures/F94) on 2026-12-24.

## Line length: `ch` is not a character

One `ch` is the width of the zero in the font in use
([CSS Values 4](https://www.w3.org/TR/css-values-4/), read 2026-12-24). A zero is wider than the average letter,
so a box of `66ch` holds more than 66 characters.

Measured on 2026-12-24 from the character widths of 13 proportional fonts installed on macOS (Arial, Avenir,
Baskerville, Futura, Georgia, Gill Sans, Helvetica, Helvetica Neue, SF, Tahoma, Times New Roman, Trebuchet MS,
Verdana), over one paragraph of English and one of Italian:

| One unit | Smallest | Middle | Largest |
|---|---|---|---|
| `1ch` | 1.16 characters | 1.27 | 1.54 |
| `1em` | 1.98 characters | 2.29 | 2.58 |

The finding uses the smallest figure: when it says 80 is passed, it is passed in all 13 fonts. With another
font a line that passes can still hold more than 80. In the middle case 80 characters are about `63ch`.

A width in `px`, `rem` or `em` is divided by the font size of the text it holds.

**What is reading text?** Rules that end on `p`, `li`, `dd`, `blockquote` or `article`, or on a class such as
`prose` or `post-content`. If your text has another name, list the selectors: `"reading": [".story-text"]`. That
list then replaces the guess. With no width on reading text, a narrow `main` or `body` is enough. A wide one
is not a finding, because the text in it may be narrower: it is reported as not measured.

## Sizes

- Each different font size is compared with the next one. A size in `clamp()` counts at both ends, and small
  and large screens are judged apart.
- A size in `em` or `%` depends on the text around it. On `body`, and on a plain `p` or `h1` to `h6`, it is read,
  taking the heading to sit in the body. Elsewhere it is not compared and a note lists it, like `calc()`.
- Code, superscript and subscript are left out: they are a little smaller on purpose.
- Tokens named `--text-…` or `--font-size-…` count as sizes.

## Space around a heading

Between two paragraphs, vertical margins of neighbours collapse into the larger one. The check therefore takes
the larger of the heading's margin and the paragraph's, on each side, and adds the padding of the heading. Where
a margin is not set, it uses what a browser applies by itself
([HTML Standard, Rendering](https://html.spec.whatwg.org/multipage/rendering.html), read 2026-12-24). In a flex or
grid container margins do not collapse, and `gap` is not read. A heading with no margin and no padding is
not measured.

## Families and fonts

- The first name of each stack counts. All spellings of the system interface font are one family.
- A font is **sent to visitors** when an `@font-face` rule has a `url()`, or when a stylesheet address names it
  (`?family=…`). Those need a licence row. `local()` sends nothing.
- A font that is named and never loaded in the files given is not measured: either the file that loads it
  was left out, or most visitors never see it.
- `licence` cannot be "free" or "unknown", and `source` cannot be empty. The check does not open the source and
  does not know whether the licence covers your use.

## The manifest

`type.manifest.json`, beside the stylesheets or given with `--manifest`. Every key is optional.

```json
{
  "fonts": [{ "family": "Example Serif", "licence": "OFL-1.1", "source": "fonts/example-serif/OFL.txt", "role": "text" }],
  "reading": [".story-text"],
  "limits": { "lineLength": 90 }
}
```

`role` is `text`, `code` or `icon`; only `text` counts towards the two families. `read`, the day somebody opened
the licence, is for people: the check does not use it.

A product with no stylesheet, such as a phone app, writes its values instead, in pixels or in the unit of the
platform:

```json
{
  "fonts": [{ "family": "Brand Sans", "licence": "Commercial, invoice 114", "source": "docs/fonts/invoice-114.pdf" }],
  "values": {
    "families": ["Brand Sans"],
    "body": 16,
    "sizes": [13, 16, 20, 28],
    "lineLength": 64,
    "lineHeight": 1.5,
    "headings": [{ "name": "section title", "above": 32, "below": 12 }]
  }
}
```

`lineLength` is in characters, counted on a real line. Then run the script with `--manifest` alone.

## What the check does not see

- Rules inside `@media`, `@supports` or `@container`. It counts them and says so.
- Which rule wins on a given element. It reads each selector by itself.
- A token with two values, for example one for pages with a side menu and one for the others. The last value read
  counts for all of them, so check a finding that depends on such a token on the page itself.
- Styles made by a script while the page runs.
- Anything about taste.
