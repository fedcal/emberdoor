# Dated rules for the generated look

`data/look-rules.json` holds a short list of signs that many generated pages share. They are opinions of
people who look at many pages. They are not defects, and no one has measured that removing them helps a
business.

## The rules today

Written on 2026-12-24. They expire on 2027-06-24.

| Rule | The sign | Named by | It gives way when |
|---|---|---|---|
| `violet-gradient` | a gradient with violet or indigo in it | [1], [2], [3] | `--brand-seed` has that hue, or the project keeps it |
| `side-stripe` | a coloured band down one side of a rounded box | [2], [3] | the selector names a message, a quotation, a menu or a selected item, or the project keeps it |
| `colour-glow` | a coloured shadow with 30 px of blur or more | [2], [3] | the project keeps it |
| `emoji-icon` | emoji in the place of icons, three times or more | [2], [3] | the project keeps it. Flags do not count |

Sources, all read on 2026-12-24:

1. Anthropic, [Improving frontend design through Skills](https://claude.com/resources/articles/improving-frontend-design-through-skills), 2025-11-12. The maker of a model describes what that model does with no guidance.
2. Adrian Krebs, [Scoring Show HN submissions for AI design patterns](https://adriankrebs.ch/blog/design-slop/), 2026-04-20. He counted patterns on 1,590 pages with a browser. He gives no figure for a single pattern, puts wrong hits at "maybe 5-10%", and says that one pattern alone does not show that a page was generated.
3. Jeff Humble, [7 Signs a UI Has Been Vibe Coded](https://www.thefountaininstitute.com/blog/signs-vibe-coded-ui), 2026-04-24. The view of a design teacher, with examples.

The numbers in `detect` (blur, width, hue range, count) are Foundry's own. No source gives them.

## The format

| Key | Meaning |
|---|---|
| `id` | lower-case words joined by hyphens, unique, never used again for another sign |
| `sign` | what a person sees |
| `reason` | why it is worth a question, in one sentence |
| `ask` | the question for the owner of the page |
| `source` | one or more: `title`, `url`, `read` (the day somebody opened it), `published` when known |
| `date` | the day the rule was written or renewed |
| `expiry` | at most 366 days after `date`. The last day still counts |
| `advisory` | always `true` |
| `detect` | the detector and its numbers |

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-look.mjs" --validate
```

It exits 1 when a rule lacks a part, and a test of the plugin runs it, so such a rule fails the build.
A project can keep its own list and pass it with `--rules`.

## When a rule expires

It is no longer applied, and each run says `EXPIRED` with the date. When every rule has expired the run
exits 2, because nothing was looked for. For this reason, do not make a build depend on this check.

To renew one, open its sources again. If they still say it, or a newer one does, write the new `read`,
`date` and `expiry`. If nobody says it any more, delete it.

## Adding a rule

All of these must hold:

1. two sources that do not quote each other name the sign, and you opened both;
2. it can be seen in the source files with few wrong hits, and there is a fixture that has it and one that
   nearly has it;
3. it does not go against another part of Foundry;
4. the reason says what the visitor loses, not that the look is out of fashion.

## Refused

| Sign | Why it is not a rule |
|---|---|
| a certain typeface, or system fonts | `design-typography` holds that system fonts are a sound first choice. They are fast and need no licence |
| frosted glass | `apply-visual-style` has a recipe with a check. Whether the text can be read is a better question |
| the components of one library | it would be a rule about one framework |
| a gradient of any colour, a dark theme, a centred headline | far too common on pages made by people |
| three equal boxes with an icon | often right for three equal things, and source files do not show it with certainty |
| certain words in the text | that is about writing, and it differs in each language |
