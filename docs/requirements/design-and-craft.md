# Requirements: visual design and engineering craft (REQ-CRAFT, 2026-12-17)

This file holds the requirements behind milestones **M145** to **M151** of
[`ROADMAP.md`](../../ROADMAP.md) (§5.20, revision 2n), and since 2026-12-24 one of M25 and those of **M172** (§5.23, revision 2o). Each one can be shown true or false with the
check written under it. The roadmap's exit boxes cite these ids.

## What was asked

The maintainer, 2026-12-17, relayed by the coordinator:

1. "Another very important thing I keep meeting in my work, besides glassmorphism, accessible UI and
   UX, mobile first and so on, is colour coding, the creation of palettes for logos and for all the
   alerts, reusable code, very advanced software patterns. Are all these in the plugin we are
   building? If the answer is no, we must plan to include everything." (**D120**)
2. "Let us also strengthen what is already there." In his words: "Potenziamo anche quello che c'è
   già". (**D121**)

## Where each thing he named went

| He named | Before this revision (searched on `release/0.3.2`) | Requirements | Milestone | State on the branch of this revision |
|---|---|---|---|---|
| Palettes for logos | none: `design-tokens` says it "structures decisions, it does not make them"; the brand kit of M128 is a file that references other files | 001 to 003, 007, 009, 011, 020 to 022, 026 | M145, M146 | built: a palette from the logo colour; planned: logo variants (M146) |
| Colours for all the alerts, colour coding | contrast of declared pairs only; nothing compares two states with each other | 004 to 006, 010, 023 to 025, 027 | M145, M146 | built: alert colours, their contrast and separation, the cue check; planned: domain states, one meaning per colour (M146) |
| Glassmorphism and other styles | 0 files, 0 roadmap lines | 030 to 037 | M147 | built: the glass recipe and its check; planned: other styles, cost measured (M147) |
| Accessible UI and UX | `audit-accessibility`, `accessibility-engineer`, `ux-review`, `ux-architect` | 100 to 127 | M151 | built: 28 of 28 audit rows; compositor layers are not counted (row 120) |
| Mobile first | the words, in four assets, with no check | 040 to 047 | M148 | planned (M148) |
| Reusable code | no asset looks for existing code before writing new code | 050 to 057 | M149 | planned (M149) |
| Very advanced software patterns | integration patterns in `integration-architect`; both architects exclude design inside one process | 060 to 068 | M150 | planned (M150) |

## What is an assumption, and whose

None of these was said by the maintainer when it was written. Each is a question in `ROADMAP.md` §7.2; two were answered on
2026-12-31, and the row says how.

| Assumption | Whose | Question |
|---|---|---|
| The order: colour, then styles and the existing assets, then mobile, reuse and patterns | planner | Q180 |
| Two state colours are "separate" at a distance of 0.08 or more. No standard sets a value; the default is Emberdoor's own and a project can change it | planner | Q181 |
| "Palettes for logos" means colour variants of a logo that exists. Emberdoor does not draw a logo | planner | Q182 |
| Always try to refactor, avoiding duplicated code ("Cercare sempre di fare refactor evitando la duplicazione del codice") | maintainer, 2026-12-31 | Q183, closed |
| That this holds from the second copy on, new or existing, with one exception (different reasons to change), only for what the task touches, and never blocks unless a project asks for it | the coordinator's reading | Q183 |
| Skills first, no new role agent until one is shown to be needed, because a name in a stable plugin is frozen (D95) | planner | Q184 |
| The styles after glassmorphism that have a real use are layered elevation and dark first | maintainer, 2026-12-31 | Q185, closed |

## Words used here

| Term | Meaning |
|---|---|
| seed | the colour a person gives: the brand or logo colour |
| role | what a colour is for: text, surface, border, solid fill, focus ring |
| state | what a colour says: success, warning, error, information, neutral, and the states of a control |
| cue | what carries a state besides colour: an icon, a word, a shape |
| separation | the distance between two colours in OKLab, as a person with a given colour vision is simulated to see them |
| recipe | one visual style written as: when to use it, when not, tokens, code, fallbacks, checks |
| force | a need or limit that pushes a design one way: load, change rate, team size, consistency |

Exit codes of every check in this file: **0** clean, **1** findings, **2** could not measure. A run
with findings and parts it could not measure exits 1 and prints both.

## Counts

86 requirements, 81 of 2026-12-17 and 5 of 2026-12-24. By milestone: M145 11, M146 9, M147 8, M148 9, M149 8, M150 9, M151 28, M172 3, M25 1. By priority: 46 `must`, 37 `should`, 3 `could`. Built: 47; planned: 39, counted from the state lines on 2027-01-01.

## Sources

Opened on 2026-12-17. No text or code was copied from them; matrices and constants are data, cited
where they are used.

| Source | Used for |
|---|---|
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) SC 1.3.4, 1.3.5, 1.4.1, 1.4.3, 1.4.4, 1.4.6, 1.4.10, 1.4.11, 2.3.3, 2.4.7, 2.4.11, 2.4.13, 2.5.8 | every accessibility threshold |
| [Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | "the computed values should not be rounded (e.g., 4.499:1 would not meet the 4.5:1 threshold)" |
| [Understanding 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) | a 3:1 luminance difference between two colours is a second visual distinction, except where a person must recognise a particular colour |
| [CSS Color 4](https://www.w3.org/TR/css-color-4/), Candidate Recommendation Draft of 2026-12-17 | sRGB transfer function, OKLab and OKLCH matrices, colour difference, gamut mapping |
| [Björn Ottosson, "A perceptual color space for image processing"](https://bottosson.github.io/posts/oklab/) | definition of OKLab and its published XYZ test pairs |
| [Machado, Oliveira and Fernandes, IEEE TVCG 15(6), 2009, pp. 1291-1298](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html) | matrices that simulate protan, deutan and tritan vision |
| [DaltonLens, review of simulation methods](https://daltonlens.org/opensource-cvd-simulation/) and [how they work](https://daltonlens.org/understanding-cvd-simulation/) | Emberdoor applies the matrices to linear RGB, which the authors' page does not state and the review thinks they did not; the paper, as quoted there, calls its tritan simulation an approximation; the review advises the model for milder forms rather than full dichromacy |
| [Filter Effects 2](https://drafts.csswg.org/filter-effects-2/), Working Draft | `backdrop-filter` |
| [Media Queries 5](https://www.w3.org/TR/mediaqueries-5/), Working Draft of 2026-02-19 | reduced motion, reduced transparency, contrast and forced-colours preferences |
| [CSS Color Adjustment 1](https://www.w3.org/TR/css-color-adjust-1/) | what forced colours changes, and when `forced-color-adjust: none` is right |
| [CSS Conditional 5](https://www.w3.org/TR/css-conditional-5/), [CSS Environment Variables 1](https://www.w3.org/TR/css-env-1/) | container queries, safe-area insets |
| [MDN browser-compat-data](https://github.com/mdn/browser-compat-data) | support for `backdrop-filter` and for the preference queries |
| [Design Tokens Format 2025.10](https://www.designtokens.org/tr/2025.10/format/) | the JSON shape of the output. It is a Final Community Group Report, not a W3C standard |
| [Jonauskaite et al., Psychological Science, 2020](https://doi.org/10.1177/0956797620948810) | colour and emotion in 30 nations: mostly shared (r = .88), with local differences |
| [Fowler, Beck design rules](https://martinfowler.com/bliki/BeckDesignRules.html); [Metz, "The Wrong Abstraction"](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction) | criteria for extracting code and for waiting |
| [Fowler, Catalog of Patterns of Enterprise Application Architecture](https://martinfowler.com/eaaCatalog/); [Azure cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/); [Anthropic, "Building effective agents"](https://www.anthropic.com/research/building-effective-agents) | names of patterns, what each costs, and "the simplest solution possible" |
| [EN 301 549 V3.2.1](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | the clause numbers corrected in REQ-CRAFT-121 |
| [What is new in Lighthouse 13](https://developer.chrome.com/blog/lighthouse-13-0); [Lighthouse source at 13.9.0](https://github.com/GoogleChrome/lighthouse/tree/main/core) | the audit ids corrected in REQ-CRAFT-124 |
| [`ng test`](https://angular.dev/cli/test) | the default test runner, corrected in REQ-CRAFT-118 |

## M145: palettes and state colours, the first slice

### REQ-CRAFT-001 · Colours are converted by the published definitions

Priority: must · Milestone: M145 · State: built

As a designer, I want lightness, chroma and hue computed in a perceptual space so that steps look even.

- **Given** the XYZ and OKLab pairs Ottosson publishes, **when** the converter runs, **then** it returns them to the three decimals he prints.
- **Given** the eight corners of the sRGB cube and a grid of colours, **when** each is converted to OKLCH and back, **then** the same hexadecimal value returns.
- **Given** a colour outside sRGB, **when** it is mapped in, **then** its hue and lightness are kept and its chroma is lowered, never clipped in silence.

### REQ-CRAFT-002 · One seed gives a whole palette

Priority: must · Milestone: M145 · State: built

As a developer with one brand colour, I want every colour an interface needs so that nobody invents the missing ones.

- **Given** a seed, **when** `generate-palette.mjs` runs, **then** it writes a brand scale, a neutral scale, and for light and dark themes the surfaces, texts, borders, the control states (default, hover, active, disabled, focus, selected) and five message states (success, warning, error, information, neutral), each with a solid fill, the text on it, a text colour, a tinted surface and a border.
- **Given** the same input twice, **when** the generator runs, **then** the two outputs are byte-identical.
- **Given** the output, **when** it is read, **then** it is CSS custom properties in the three tiers of `design-tokens`, JSON in the Design Tokens Community Group format, and a manifest the contrast checker accepts.

### REQ-CRAFT-003 · The brand colour is never changed in silence

Priority: must · Milestone: M145 · State: built

As the owner of a brand, I want my colour kept exactly, and to be told where it does not work.

- **Given** any seed, **when** a palette is made, **then** the seed is in the output unchanged, as a token of its own.
- **Given** a seed that cannot be a button fill or a text colour at the required contrast, **when** a palette is made, **then** the report names the role, the ratio it reaches, the ratio needed, the nearest colour that passes and how far it is, and the adapted colour is a different token.
- **Given** `--strict`, **when** any role had to move away from the seed, **then** the exit code is 1.

### REQ-CRAFT-004 · Contrast is checked for each role and theme, without rounding

Priority: must · Milestone: M145 · State: built

As a person with low vision, I want text and controls I can see in every theme.

- **Given** a palette, **when** `check-palette.mjs` runs, **then** text pairs need 4.5:1 (SC 1.4.3), borders of controls, focus rings and solid fills need 3:1 (SC 1.4.11), and the high-contrast theme needs 7:1 for text (SC 1.4.6).
- **Given** a pair at 4.499:1, **when** it is checked, **then** it fails.
- **Given** a palette file, **when** it is checked, **then** the ratio comes from the one implementation in `check-token-contrast.mjs`; a test fails if a second one appears in the plugin.

### REQ-CRAFT-005 · States stay apart for people who see colour differently

Priority: must · Milestone: M145 · State: built

As a person with a colour-vision deficiency, I want an error not to look like a success.

- **Given** a palette, **when** it is checked, **then** every pair of message states is compared as seen with typical vision and under simulated protanopia, deuteranopia and tritan deficiency, and a pair closer than the limit is a finding that names both states, the vision and the distance.
- **Given** a red and a green of equal lightness, **when** they are checked, **then** the deuteranopia comparison is a finding.
- **Given** any report, **when** it is printed, **then** it says that the simulation is a model, and that the tritan result is an approximation.

### REQ-CRAFT-006 · No state depends on colour alone

Priority: must · Milestone: M145 · State: built

As any user, I want each state to carry a word, an icon or a shape, so that it survives a grey screen (SC 1.4.1).

- **Given** a palette file, **when** a state declares no cue besides colour, **then** it is a finding.
- **Given** two states that declare the same icon and the same shape and no text label, **when** they are checked, **then** it is a finding: only colour tells them apart.
- **Given** a file that holds no cue data at all, **when** it is checked, **then** the exit code is 2 for that part, never a pass.

### REQ-CRAFT-007 · A person chooses among real options

Priority: must · Milestone: M145 · State: built

As the person responsible for a product, I want two or three different palettes with what each costs, so that the choice is mine.

- **Given** a seed, **when** the skill runs, **then** it shows up to three options that differ by strategy (conventional hues, hues close to the brand, widest separation), each with its smallest separation, its smallest contrast margin and its trade-off in one sentence.
- **Given** no answer, **when** the skill stops, **then** nothing is written into the project.
- **Given** a choice, **when** it is recorded, **then** the seed, the strategy and the reason are kept as a decision.

### REQ-CRAFT-008 · A palette check never passes without measuring

Priority: must · Milestone: M145 · State: built

As a reviewer, I want a green result to mean something was measured.

- **Given** a missing file, malformed JSON, no themes, no states or a colour that cannot be read, **when** the checker runs, **then** it exits 2 and names what it could not measure.
- **Given** a clean palette, one with a finding and one that cannot be read, **when** they are checked, **then** the exit codes are 0, 1 and 2.

### REQ-CRAFT-009 · Control states are told apart

Priority: should · Milestone: M145 · State: built

As a keyboard or pointer user, I want to see which control is hovered, pressed, selected, focused or disabled.

- **Given** a generated palette, **when** it is read, **then** default, hover and active differ by at least 0.02 in OKLab, a value Emberdoor chose (CSS Color 4 uses 0.02 for gamut mapping, not as a limit of what people can see), and the focus ring reaches 3:1 on every surface it is drawn on.
- **Given** the disabled pair, **when** it is checked, **then** its ratio is reported and not judged, because SC 1.4.3 and SC 1.4.11 exempt inactive controls.

### REQ-CRAFT-010 · The palette can be seen before it is chosen

Priority: should · Milestone: M145 · State: built

As a person choosing, I want to see alerts, buttons and text in each option, and each simulated vision.

- **Given** the generated options, **when** the preview is made, **then** one HTML file shows them in light and dark, with the simulated visions, and it loads nothing from the network and runs no script.

### REQ-CRAFT-011 · A high-contrast theme

Priority: should · Milestone: M145 · State: built

As a person who needs strong contrast, I want a theme made for it.

- **Given** a seed, **when** the high-contrast theme is asked for, **then** every text pair reaches 7:1 (SC 1.4.6) and every border and ring 4.5:1, and the CSS applies it under `prefers-contrast: more` and by an explicit attribute.

## M146: the rest of colour: logos, briefs, chart series, domain states

### REQ-CRAFT-020 · Logo colour variants

Priority: must · Milestone: M146 · State: planned

As the owner of a logo, I want its versions for light, dark and single-colour use.

- **Given** a logo in SVG and its colours, **when** the skill runs, **then** it writes a version for light backgrounds, one for dark backgrounds, one in a single dark ink and one in a single light ink, and leaves the original file unchanged.
- **Given** each variant and the surfaces of the palette, **when** they are checked, **then** the contrast of the mark with each surface is reported. Logotypes have no contrast requirement (SC 1.4.3), so a low value is a warning, not a failure.
- **Given** a raster logo, a gradient or an embedded image, **when** the skill runs, **then** it says which part it cannot recolour.

### REQ-CRAFT-021 · A palette from a brief

Priority: should · Milestone: M146 · State: planned

As a person with no brand colour yet, I want candidates from a description of the product.

- **Given** a brief that names the audience, the feeling and the colours to avoid, **when** the skill runs, **then** it proposes two or three seeds, each with the sentence of the brief it answers, and each goes through M145 unchanged.
- **Given** a brief with no usable statement, **when** the skill runs, **then** it asks one question instead of inventing a brand.

### REQ-CRAFT-022 · Colours taken from what exists

Priority: should · Milestone: M146 · State: planned

As a developer of an existing product, I want the palette it already uses found first.

- **Given** a repository with CSS, SCSS, a Tailwind theme, a JavaScript theme object or a platform colour file, **when** the extraction runs, **then** it lists each distinct colour with its uses, groups those closer than 0.02, and marks which roles they serve.
- **Given** a styling method it cannot read, **when** it runs, **then** it names the files and exits 2 for them.

### REQ-CRAFT-023 · Colour series for charts

Priority: should · Milestone: M146 · State: planned

As a reader of a chart, I want series I can tell apart.

- **Given** a seed and a number of series, **when** a categorical set is made, **then** each colour reaches 3:1 against the plot surface (SC 1.4.11) and every pair is checked for separation as in REQ-CRAFT-005.
- **Given** a sequential or a diverging scale, **when** it is made, **then** lightness changes in one direction in each arm, also under simulation.
- **Given** more series than can be told apart, **when** the set is asked for, **then** the skill says the number it can reach and proposes direct labels, patterns or small multiples.

### REQ-CRAFT-024 · Domain states map onto the state grammar

Priority: should · Milestone: M146 · State: planned

As a product owner, I want "draft", "paid" or "shipped" coloured by a rule.

- **Given** a list of domain states, **when** the map is made, **then** each one names the message state it belongs to or the reason for a colour of its own, and its icon and label.
- **Given** two domain states with the same colour and the same cue, **when** the map is checked, **then** it is a finding.

### REQ-CRAFT-025 · One meaning for each colour across a product

Priority: must · Milestone: M146 · State: planned

As a user, I want red to mean the same thing on every page.

- **Given** a state map and the source of a product, **when** the scan runs, **then** it lists each place where one state uses two tokens, or one token serves two states, with `path:line`.
- **Given** a component whose state changes only a colour, **when** the scan can see it, **then** it is a finding under SC 1.4.1; where it cannot tell, it says so.

### REQ-CRAFT-026 · The palette is the one the brand kit references

Priority: should · Milestone: M146 · State: planned

As a marketing manager, I want copy, interface and brand kit to draw on one palette.

- **Given** the brand kit of M128 (REQ-CONS-MKT-008), **when** it is made, **then** its token-file entry points at the file this work writes, and its logo entries point at the variants of REQ-CRAFT-020. No second palette file and no second check is written.

### REQ-CRAFT-027 · A cultural remark about colour carries its source

Priority: must · Milestone: M146 · State: planned

As a person who sells in more than one country, I want facts about colour meaning, not folklore.

- **Given** any sentence in an output that says what a colour means in a place or a culture, **when** it is written, **then** it names a source that was opened, with its date, or it is left out.
- **Given** the skill text, **when** it is checked, **then** a table of "what colours mean by country" with no source fails the review.

### REQ-CRAFT-028 · A validated simulation for tritan vision

Priority: could · Milestone: M146 · State: planned

As a reviewer, I want the third simulation to rest on a method made for it.

- **Given** the method of Brettel, Viénot and Mollon (1997), **when** it is added, **then** it is tested against published reference output, and the note "approximation" of REQ-CRAFT-005 is removed only then.

## M147: visual styles as recipes, glassmorphism first

### REQ-CRAFT-030 · A style is a recipe with limits

Priority: must · Milestone: M147 · State: built

As a developer, I want a visual style as something I can apply and check.

- **Given** a recipe, **when** it is read, **then** it has: when to use, when not to use, tokens, code, fallbacks, cost, and the check that decides whether it was applied safely. A test fails if a recipe lacks one of them.
- **Given** a project in any stack, **when** a recipe is applied, **then** it is plain CSS and tokens; nothing in it needs a framework.

### REQ-CRAFT-031 · The glassmorphism recipe

Priority: must · Milestone: M147 · State: built

As a designer who wants frosted glass, I want it readable over any content.

- **Given** the recipe, **when** it is read, **then** it names its uses (a small layer over varied content, such as a toolbar, a sheet or a media control) and its refusals (body text, data tables, forms, whole pages, a plain background that shows no glass).
- **Given** the code of the recipe, **when** a browser does not support `backdrop-filter`, **then** the surface is opaque: the blur is added inside `@supports`, never assumed.

### REQ-CRAFT-032 · Text on glass is checked against the worst background

Priority: must · Milestone: M147 · State: built

As a reader, I want text on glass to pass whatever scrolls under it.

- **Given** a glass tint with its opacity and a text colour, **when** `check-glass.mjs` runs, **then** it composites the tint over the darkest and the lightest background it may meet, black and white by default, and reports the lowest ratio.
- **Given** a tint too transparent to pass, **when** it is checked, **then** it exits 1 and prints the smallest opacity that passes, or says that none does.
- **Given** the blur radius, **when** the ratio is computed, **then** the radius is not used: blur lowers variation and guarantees nothing.

### REQ-CRAFT-033 · A person who asked for less gets less

Priority: must · Milestone: M147 · State: built

As a person who turned on reduced transparency, reduced motion or forced colours, I want the style to obey.

- **Given** CSS that uses `backdrop-filter`, **when** it is checked, **then** a missing `@supports` fallback, a missing `prefers-reduced-transparency` rule and, where the surface animates, a missing `prefers-reduced-motion` rule are findings.
- **Given** forced colours, **when** the recipe is applied, **then** the boundary is a real border, because the browser removes shadows and background images.
- **Given** a browser that does not implement the reduced-transparency query, **when** the recipe is documented, **then** it says so and offers an in-product setting.

### REQ-CRAFT-034 · The cost of blur is measured

Priority: should · Milestone: M147 · State: planned

As a person with a weak phone, I want scrolling to stay smooth.

- **Given** a page with blurred surfaces and a throttled profile, **when** it is recorded, **then** the report gives frame times with and without the blur, the area blurred and the number of nested blurs.
- **Given** no browser, **when** the check runs, **then** it counts the blurred surfaces in the CSS and says the cost was not measured.

### REQ-CRAFT-035 · Further recipes, each with a real use

Priority: should · Milestone: M147 · State: planned

As a designer, I want other styles at the same standard.

- **Given** a candidate (soft-shadow "neumorphic" controls, layered elevation, flat minimal, high-contrast "brutalist", gradient surfaces, tile grids, dark-first), **when** it is considered, **then** it becomes a recipe only with a named use and a passing check, or it is listed as refused with the reason.
- **Given** soft-shadow controls, **when** the recipe is written, **then** it states how the control boundary reaches 3:1 (SC 1.4.11).

### REQ-CRAFT-036 · Choosing a style starts from the product

Priority: should · Milestone: M147 · State: planned

As a product owner, I want a style chosen for the task, not for fashion.

- **Given** a product, its audience and its devices, **when** the skill compares styles, **then** it offers at least two, one of them the plain one, with what each costs in legibility, speed and upkeep.

### REQ-CRAFT-037 · Motion belongs to the style

Priority: could · Milestone: M147 · State: planned

As a person sensitive to motion, I want animation that can be turned off.

- **Given** a recipe with movement, **when** it is checked, **then** durations and easings are tokens and the movement stops under `prefers-reduced-motion` (SC 2.3.3 is level AAA and is reported as advice).

## M148: mobile first and responsive, checked on a page

### REQ-CRAFT-040 · Content is put in order before layout

Priority: must · Milestone: M148 · State: planned

As a phone user, I want the thing I came for first.

- **Given** a page, **when** the skill runs, **then** it writes the order of content for the smallest width, with the reason for each item, before any column is drawn.
- **Given** content hidden at small widths, **when** the list is checked, **then** each hidden item says how a phone user reaches it.

### REQ-CRAFT-041 · Styles start small

Priority: should · Milestone: M148 · State: planned

As a developer, I want the base style to be the small one.

- **Given** the stylesheets of a project, **when** the check runs, **then** it reports base rules that later `max-width` queries undo, with `path:line`, and the share of `min-width` and `max-width` queries. It is advice, not a failure, when a project has declared another convention.

### REQ-CRAFT-042 · A component answers to its container

Priority: should · Milestone: M148 · State: planned

As a developer of shared components, I want them to fit where they are placed.

- **Given** a component used in more than one column width, **when** it is reviewed, **then** it uses a container query, or a layout that needs none, and the reason is stated.

### REQ-CRAFT-043 · Touch targets are measured

Priority: must · Milestone: M148 · State: planned

As a person with large fingers or a tremor, I want targets I can hit.

- **Given** a rendered page at a phone width, **when** it is measured, **then** every target under 24 by 24 CSS pixels that no exception of SC 2.5.8 covers is a finding, with its size; 44 by 44 (SC 2.5.5, level AAA) is reported as advice.

### REQ-CRAFT-044 · Reflow at 320 CSS pixels is measured

Priority: must · Milestone: M148 · State: planned

As a person who zooms to 400%, I want to read without scrolling sideways (SC 1.4.10).

- **Given** a rendered page at 320 CSS pixels, **when** it is measured, **then** the elements that cause sideways scrolling are named; content that needs two dimensions is listed as a claimed exception with its reason.

### REQ-CRAFT-045 · Safe areas and the on-screen keyboard

Priority: should · Milestone: M148 · State: planned

As a user of a phone with a notch, I want nothing under it.

- **Given** a page that extends to the screen edges, **when** it is checked, **then** fixed bars use the safe-area insets, and a fixed height of `100vh` on a full-screen layout is reported.

### REQ-CRAFT-046 · Each field asks for the right keyboard

Priority: should · Milestone: M148 · State: planned

As a person typing on a phone, I want the right keyboard and autofill.

- **Given** form markup in HTML, JSX, Vue, Svelte or Angular templates, **when** it is checked, **then** a field for an email, a telephone, a number, a code or an address without the matching `type`, `inputmode` or `autocomplete` is reported (SC 1.3.5 for personal data).

### REQ-CRAFT-047 · The checks run on a real page, or say they did not

Priority: must · Milestone: M148 · State: planned

As a reviewer, I want to know what was measured.

- **Given** a browser the project already has, **when** the page check runs, **then** it measures REQ-CRAFT-043 and -044 at the widths given and writes one record for each.
- **Given** no browser, **when** it runs, **then** the static part runs, the rest is "not measured" and the exit code is 2. Nothing is installed.

### REQ-CRAFT-048 · The finished page is looked at, on three widths

Priority: must · Milestone: M148 · State: planned · Added on 2026-12-24 (D130)

As the owner of a site, I want someone to look at the real page on a phone, a tablet and a computer before it is called done.

- **Given** a built page or an address, **when** the check runs, **then** it opens the page at three widths, reports hidden, covered or cut text, broken images, script errors and sideways scrolling with their place, and saves one picture for each width.
- **Given** the pictures, **when** they are looked at, **then** what was seen is written apart from what was measured, and each remark names the picture and the place (REQ-ECCS-029).
- **Given** no browser, or a page that does not load, **when** the check runs, **then** the exit code is 2 and nothing is installed.

## M149: reuse before writing

### REQ-CRAFT-050 · Look before writing

Priority: must · Milestone: M149 · State: built

As a developer, I want to be shown what already does the job before a new component, function or token is written.

- **Given** a description or a signature of what is about to be written, **when** the search runs, **then** it lists candidates in the repository with `path:line`, how many places use them, and why each matches; with none it says what it searched.
- **Given** a fixture that holds a date formatter under another name, **when** a date formatter is asked for, **then** the fixture's one is in the list.
- **Given** a language the index cannot read, **when** the search runs, **then** the language is named as not searched and the exit code is 2.

### REQ-CRAFT-051 · An index of what can be reused

Priority: should · Milestone: M149 · State: planned

As an agent, I want components, functions, hooks and tokens listed once.

- **Given** the repository inventory of M137 or the graph of M107, **when** either exists, **then** the index is built from it and not from a second walk.
- **Given** a changed file, **when** the index is read, **then** it says it is out of date.

### REQ-CRAFT-052 · Duplicates are found

Priority: must · Milestone: M149 · State: built

As a maintainer, I want copies found, also when names were changed.

- **Given** a fixture with an exact copy, a copy with renamed identifiers and two unrelated functions, **when** the detector runs, **then** it reports the first two with both places and their length, and not the third.
- **Given** generated, vendored and test-fixture files, **when** it runs, **then** they are left out and counted.

### REQ-CRAFT-053 · When to extract

Priority: must · Milestone: M149 · State: planned

As a developer, I want a rule for making shared code.

- **Given** repeated code, **when** the skill decides, **then** it proposes to share them from the second copy on, new or existing, with a name in the words of the domain, unless they change for different reasons (the coordinator's reading of Q183, 2026-12-31; before it the rule asked for three places).
- **Given** copies that exist already, **when** a task meets them, **then** the refactor covers those that the task touches, and the others are listed as a follow-up and not rewritten unasked.

### REQ-CRAFT-054 · When not to extract yet

Priority: must · Milestone: M149 · State: planned

As a maintainer, I want duplication left alone when sharing would cost more.

- **Given** two pieces that look alike and change for different reasons, **when** the skill decides, **then** it leaves them apart, and says what would change the answer.
- **Given** a shared piece with flags that select behaviour for single callers, **when** it is reviewed, **then** the skill proposes to put the code back into the callers.

### REQ-CRAFT-055 · The interface of a shared component is designed

Priority: should · Milestone: M149 · State: planned

As a consumer of a component, I want an interface I can predict.

- **Given** a component to share, **when** its interface is written, **then** it states its required and optional inputs, events, slots or children, states, accessibility contract and what it refuses to do, in terms any component framework can express.
- **Given** two boolean inputs that cannot both be true, **when** the interface is reviewed, **then** they become one input with named values.

### REQ-CRAFT-056 · A path from shared code to a shared library

Priority: should · Milestone: M149 · State: planned

As a team with several products, I want to know when code leaves the repository.

- **Given** code used by more than one deployable, **when** the skill advises, **then** it walks the steps (folder, internal package, published package) with the cost of each: versions, a changelog, an owner, a deprecation rule.

### REQ-CRAFT-057 · New code says what it did not reuse

Priority: should · Milestone: M149 · State: planned

As a reviewer, I want the search to be visible.

- **Given** a change that adds a component, a utility or a token, **when** it is handed over, **then** it names the candidates found and why each was not used.
- **Given** new code that repeats something that exists, **when** it is found, **then** the place to reuse is named and the refactor is proposed concretely (call, extend or extract). It is carried through in the same task when it is within its scope, and recorded as a follow-up otherwise. Two pieces that change for different reasons are no duplicate, and the reason is written down. It does not block, except where a project asks for it (Q183, as the coordinator reads it).

## M150: choosing a software pattern

### REQ-CRAFT-060 · Forces before patterns

Priority: must · Milestone: M150 · State: planned

As an engineer, I want to start from my problem.

- **Given** a request that names a pattern, **when** the chooser starts, **then** it first writes the forces and at most three quality attributes with a number each, and asks for what is missing.
- **Given** no forces, **when** it is asked for a pattern, **then** it gives none.

### REQ-CRAFT-061 · A catalogue that covers the families

Priority: must · Milestone: M150 · State: built

As an engineer, I want more than the object-oriented list.

- **Given** the catalogue, **when** it is checked, **then** it has entries for object, functional, concurrency, architectural, distributed-system, data, front-end state and AI-agent patterns, and the check fails when a family is empty.
- **Given** an entry that another asset owns (outbox, saga, retry, circuit breaker in `integration-architect`; agent topologies in `agent-architect`), **when** it is read, **then** it points there and repeats nothing.

### REQ-CRAFT-062 · Each pattern states its price

Priority: must · Milestone: M150 · State: built

As an engineer, I want to know when not to use it.

- **Given** an entry, **when** the catalogue check runs, **then** it has: the force it resolves, what it costs, when not to use it, the simpler thing to try first, the signs that it was the wrong choice, and a source that was opened. A missing field exits 1.

### REQ-CRAFT-063 · Patterns already in the code are recognised

Priority: should · Milestone: M150 · State: planned

As a newcomer to a codebase, I want to continue what is there.

- **Given** a fixture in two languages that uses a repository, an observer and a state machine, **when** the recognition runs, **then** each is listed with `path:line` and the evidence, marked as a reading and not a proof.
- **Given** a recommendation that differs from what the code already does for the same force, **when** it is made, **then** it says so and gives the cost of having both.

### REQ-CRAFT-064 · The simplest option that is enough

Priority: must · Milestone: M150 · State: planned

As a maintainer, I want the smallest design that meets the numbers.

- **Given** any request, **when** options are compared, **then** one of them is "no pattern: a function, a module or the language's own feature", and it is recommended unless a stated number rules it out.
- **Given** a pattern with one implementation and no second one named, **when** it is proposed, **then** the chooser refuses it.

### REQ-CRAFT-065 · The choice is recorded

Priority: must · Milestone: M150 · State: planned

As the next developer, I want to know why.

- **Given** an accepted choice that is hard to undo, **when** it is recorded, **then** `write-adr` writes it with the forces, the options and what was given up. A choice that is easy to undo gets one line in the change, not an ADR.

### REQ-CRAFT-066 · A check keeps the choice true

Priority: must · Milestone: M150 · State: planned

As a reviewer, I want drift to fail a build.

- **Given** a recorded pattern, **when** it is accepted, **then** one command that fails when the code stops following it is written beside it, using what the project already has (an import rule, a search, a test), and it was seen to fail once.

### REQ-CRAFT-067 · Every stack

Priority: must · Milestone: M150 · State: planned

As a developer in any language, I want advice in my terms.

- **Given** the same forces in a Python, a Go and a TypeScript project, **when** the chooser answers, **then** it names the idiom of each language where one replaces the pattern, and no entry needs a framework.

### REQ-CRAFT-068 · In-process design has an owner

Priority: should · Milestone: M150 · State: planned

As a person who asks for design inside one program, I want an agent that answers.

- **Given** `solution-architect` and `integration-architect`, which both exclude it today, **when** a request about the design inside one process arrives, **then** the router reaches the chooser. Whether that is a skill alone or also an agent is Q184.

## M151: the existing design and frontend assets, strengthened

### REQ-CRAFT-100 · The ratio is compared before it is rounded

Priority: must · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. A pair just under the limit passes: the ratio is rounded to two decimals and then compared.

- **Check:** the pair fails and the printed value is below 4.5

### REQ-CRAFT-101 · Transparency is measured, not ignored

Priority: must · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. The alpha of a colour is dropped, so faint text passes.

- **Check:** the pair fails with its true ratio; a transparent background exits 2

### REQ-CRAFT-102 · Nothing measured is never a pass

Priority: must · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. An empty pair list, or `--theme` with a misspelt name, checks nothing and exits 0.

- **Check:** each fixture exits 2

### REQ-CRAFT-103 · The checker runs from any path

Priority: must · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. Copied to a path with a space, or reached through a symbolic link, the script does nothing, prints nothing and exits 0.

- **Check:** both paths report the failure and exit 1

### REQ-CRAFT-104 · A dark block in a media query is the dark theme

Priority: must · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. Values inside `@media (prefers-color-scheme: dark)` overwrite the light ones, and `:root:not([data-theme='light'])`, the form the skill recommends, is read as the light theme. The light theme is then never measured.

- **Check:** both forms report the light failure

### REQ-CRAFT-105 · A commented-out SCSS line is not a token

Priority: must · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. `// --fg: #000;` replaces the real value.

- **Check:** the fixture exits 1

### REQ-CRAFT-106 · Theme completeness is a tested command

Priority: must · Milestone: M151 · State: built

`design-tokens: references/theming.md`. The published one-liner never reports a missing token: the shell removes its inner quotes, so its base list is empty.

- **Check:** the fixture names the missing token and exits 1

### REQ-CRAFT-107 · Current colour syntax is read

Priority: should · Milestone: M151 · State: built

`design-tokens: check-token-contrast.mjs`. `oklch()`, `oklab()` and most named colours end as "unparseable".

- **Check:** fixtures for each form

### REQ-CRAFT-108 · Forced colours and focus advice follow the specifications

Priority: should · Milestone: M151 · State: built

`design-tokens: references`. The forced-colours example opts the button out with `forced-color-adjust: none`, and the contrast page cites SC 2.4.11, which is about a focused element being hidden.

- **Check:** a test that fails if either sentence returns

### REQ-CRAFT-109 · Token adoption is measured for each category

Priority: should · Milestone: M151 · State: built

`design-tokens: SKILL.md`. The skill asks for five adoption rates; its commands give totals that cannot produce them, and read only `.css`, `.scss` and `.html`.

- **Check:** five rates on a mixed fixture; exit 2 with no readable style

### REQ-CRAFT-110 · The token skill works in any stack

Priority: should · Milestone: M151 · State: built

`design-tokens: SKILL.md`. It is written for Angular: `src/app` in four exit criteria, one wiring chapter.

- **Check:** a fixture project without `src/app` completes each command

### REQ-CRAFT-111 · It hands colour choice to the palette skill

Priority: must · Milestone: M151 · State: built

`design-tokens: SKILL.md`. It refuses to choose colours and names nobody who does.

- **Check:** the link exists and the palette manifest passes the checker

### REQ-CRAFT-112 · The static scan sees every stack

Priority: must · Milestone: M151 · State: built

`audit-accessibility: SKILL.md step 3`. It searches `.html` for `(click)` only. On a React, Vue or Svelte project it finds nothing, which reads as clean. With no `src/` it prints an error and continues.

- **Check:** the same defect in six syntaxes is found six times; no readable file exits 2

### REQ-CRAFT-113 · The audit uses the colour checks

Priority: must · Milestone: M151 · State: built

`audit-accessibility: SKILL.md step 7`. Contrast is computed by hand, with a snippet that rounds, and colour-only states are left to the eye.

- **Check:** the step names the three commands; the snippet gives 4.499 as a fail

### REQ-CRAFT-114 · The usability review uses the state check

Priority: should · Milestone: M151 · State: built

`ux-review: SKILL.md step 3`. Consistency and system status are judged with no look at what the state colours say.

- **Check:** the step names the command and how a finding maps to severity

### REQ-CRAFT-115 · The flow is found in any stack

Priority: should · Milestone: M151 · State: built

`ux-review: SKILL.md step 2`. Every command reads Angular routes, forms and dialogs under `src/app`.

- **Check:** the step table is filled for one fixture in each of three stacks

### REQ-CRAFT-116 · The verdict is checked by a program

Priority: should · Milestone: M151 · State: built

`ux-review: SKILL.md step 7`. The rule is "applied mechanically, no discretion" and the script checks only the length of one field.

- **Check:** a `pass` with a critical finding exits 1

### REQ-CRAFT-117 · Signal inputs are detected

Priority: must · Milestone: M151 · State: built

`angular-component: SKILL.md probe E`. The search has an unbalanced parenthesis, so `grep` fails and the count is always 0. A project that uses `input()` then gets decorators.

- **Check:** the command of the skill, run on a fixture, prints 1

### REQ-CRAFT-118 · The test command follows the project

Priority: should · Milestone: M151 · State: built

`angular-engineer`. It always runs Karma with `--browsers=ChromeHeadless`. Vitest is now the default runner of new projects, with Karma still supported.

- **Check:** the agent text holds no fixed browser flag outside the Karma case

### REQ-CRAFT-119 · Frontend work in other stacks has an owner

Priority: should · Milestone: M151 · State: built

`angular-engineer, frontend-performance-engineer, accessibility-engineer`. Three of the five frontend assets assume Angular. A React or Vue project gets Angular file names and `ng` commands.

- **Check:** a routing test: a React accessibility request gets no Angular instruction

### REQ-CRAFT-120 · Budgets cover what is painted

Priority: should · Milestone: M151 · State: built

`frontend-performance-engineer`. No budget for blur, layers or animation.

- **Check:** a page over the budget is a finding
- **Proof:** blur, `test/visual-styles.test.mjs`; animation, `test/animation-budget.test.mjs`, `test/animation-unread.test.mjs` and `test/animation-frames.test.mjs`, on five fixture pages and pages written by the tests. Layers are limited as nested blurs and, in `check-layers.mjs`, as heights that cast a shadow; compositor layers are not counted

### REQ-CRAFT-121 · The clause numbers of EN 301 549 are right

Priority: must · Milestone: M151 · State: built

`accessibility-engineer`. It says clause 9.2 covers "the Level AA set as a whole". In V3.2.1 clause 9.2 is "Operable"; the conformance requirements are 9.6.

- **Check:** a test that fails if the old sentence returns

### REQ-CRAFT-122 · The size gate fails when there is nothing to weigh

Priority: must · Milestone: M151 · State: built

`frontend-performance-engineer`. On an empty or wrong directory it prints 0 kB and exits 0, and it ignores files in subdirectories.

- **Check:** the gate, taken from the page and run: 0, 1 and 2

### REQ-CRAFT-123 · Colour and style requests reach someone

Priority: should · Milestone: M151 · State: built

`ux-architect`. It declares visual language "out of Emberdoor's scope", which is no longer true.

- **Check:** the table names both skills

### REQ-CRAFT-124 · The Lighthouse gate asserts audits that exist

Priority: should · Milestone: M151 · State: built

`frontend-performance-engineer`. Its sample asserts `uses-responsive-images`, which Lighthouse 13 removed in favour of `image-delivery-insight`. The page itself warns that a wrong id asserts nothing.

- **Check:** the sample holds no removed id without its version

### REQ-CRAFT-125 · Design inside one process is not excluded twice

Priority: should · Milestone: M151 · State: built

`solution-architect, integration-architect`. Both say it is not theirs, and name nobody.

- **Check:** a routing test after M150

### REQ-CRAFT-126 · Reflow and target size are measured by a tool

Priority: should · Milestone: M151 · State: built

`audit-accessibility, accessibility-engineer`. Both are done by hand with a console snippet; the result is typed in.

- **Check:** the audit record cites the check's output

### REQ-CRAFT-127 · It looks for an existing component first

Priority: should · Milestone: M151 · State: built

`angular-component`. It creates a component without asking whether one exists.

- **Check:** a fixture with the same component under another name is reported

## M172 and M25: direction, type, the generated look, proof (added on 2026-12-24)

The maintainer approved these on 2026-12-24 (`ROADMAP.md` §7.2, D130). They were written from scratch; no text or code of
another project was copied.

### REQ-CRAFT-130 · A direction is approved before the code

Priority: must · Milestone: M172 · State: planned

As someone who has never worked with a designer, I want to say in five short answers what my site must be.

- **Given** a new site, **when** the work starts, **then** a record says who it serves, the one action, what only this business can say, what it must not look like and one memorable element, and a named person approves it.
- **Given** a page that is already good, **when** the skill reads it, **then** it says how much must change, "nothing" included, before proposing anything.
- **Given** a record with a missing answer, or with an adjective and nothing concrete behind it, **when** the check runs, **then** the exit code is 1; an unreadable record gives 2.

### REQ-CRAFT-131 · Rules for type

Priority: should · Milestone: M172 · State: planned

- **Given** a page, **when** the check runs, **then** more than two families, a size outside the declared scale, a line too long to read and a font with no licence line are findings with their place.
- **Given** a page that uses only the fonts of the system, **when** the check runs, **then** it passes.
- **Given** nothing to read, **when** the check runs, **then** the exit code is 2.

### REQ-CRAFT-132 · Advice on the generated look, with a date

Priority: could · Milestone: M172 · State: planned

- **Given** a rule about the look models give by default, **when** it is loaded, **then** it has an id, a reason, a source, a date and an expiry, or it is refused.
- **Given** a page that matches such a rule, **when** the check runs, **then** it is told as advice and the exit code does not change.
- **Given** an expired rule, **when** the check runs, **then** it is not applied and it is listed.

### REQ-CRAFT-133 · No invented proof

Priority: must · Milestone: M25 · State: planned

- **Given** a built page in English or Italian, **when** the check runs, **then** a number used as proof, a customer's quotation, a customer's logo or a rating with no recorded source is a finding with its place.
- **Given** a place for proof and no proof, **when** the page is written, **then** the place stays visibly empty and is listed for the owner.
- **Given** a page that cannot be read, **when** the check runs, **then** the exit code is 2.

## The audit of the existing assets

Ten assets were read and their scripts were run on fixtures on 2026-12-17: `design-tokens`,
`ux-review`, `audit-accessibility`, `angular-component`, `ux-architect`, `accessibility-engineer`,
`angular-engineer`, `frontend-performance-engineer`, `solution-architect`, `integration-architect`.
The number is the requirement: 100 is REQ-CRAFT-100. "Fixed here" means a test on this branch failed
before the change and passes after it, or, for wording, fails if the old wording returns.

| Req | Asset | What is weak | Evidence | Improvement | Acceptance check | Milestone | State |
|---|---|---|---|---|---|---|---|
| 100 | `design-tokens: check-token-contrast.mjs` | A pair just under the limit passes: the ratio is rounded to two decimals and then compared. | `#6c7b67` on white is 4.4999996:1 and was printed as 4.5 and "pass"; Understanding SC 1.4.3 forbids rounding | Compare the exact ratio; print enough decimals to show the failure | the pair fails and the printed value is below 4.5 | M151 | fixed here |
| 101 | `design-tokens: check-token-contrast.mjs` | The alpha of a colour is dropped, so faint text passes. | `rgb(0 0 0 / .3)` on white: passed as 21:1; composited it is 2.10:1 | Composite the text over its background; a background that is itself transparent is "not measured" unless the pair names what is under it | the pair fails with its true ratio; a transparent background exits 2 | M151 | fixed here |
| 102 | `design-tokens: check-token-contrast.mjs` | An empty pair list, or `--theme` with a misspelt name, checks nothing and exits 0. | two fixtures: "pairs checked: 0", exit 0 | Exit 2 and say what was not measured; also for a missing file and a colour that cannot be read | each fixture exits 2 | M151 | fixed here |
| 103 | `design-tokens: check-token-contrast.mjs` | Copied to a path with a space, or reached through a symbolic link, the script does nothing, prints nothing and exits 0. | the same failing file: exit 0 from `with space/` and from a link | Compare real file paths | both paths report the failure and exit 1 | M151 | fixed here |
| 104 | `design-tokens: check-token-contrast.mjs` | Values inside `@media (prefers-color-scheme: dark)` overwrite the light ones, and `:root:not([data-theme='light'])`, the form the skill recommends, is read as the light theme. The light theme is then never measured. | light text `#eeeeee` on white passed with both forms | Read nested blocks; give the media query a theme of its own; read `:not()` as an exclusion | both forms report the light failure | M151 | fixed here |
| 105 | `design-tokens: check-token-contrast.mjs` | `// --fg: #000;` replaces the real value. | fixture: exit 0 on a failing pair | Drop line comments, without touching `//` inside `url()` | the fixture exits 1 | M151 | fixed here |
| 106 | `design-tokens: references/theming.md` | The published one-liner never reports a missing token: the shell removes its inner quotes, so its base list is empty. | a theme lacking one of two tokens: "not overridden: 0", exit 0 | `--complete` on the checker, with exit codes; the one-liner is removed | the fixture names the missing token and exits 1 | M151 | fixed here |
| 107 | `design-tokens: check-token-contrast.mjs` | `oklch()`, `oklab()` and most named colours end as "unparseable". | fixture with `oklch(0.6 0.1 250)` | Read `oklch()`, `oklab()` and the named colours of CSS Color 4; anything else is "not measured" | fixtures for each form | M151 | fixed here |
| 108 | `design-tokens: references` | The forced-colours example opts the button out with `forced-color-adjust: none`, and the contrast page cites SC 2.4.11, which is about a focused element being hidden. | CSS Color Adjustment 1 §3.2; WCAG 2.2 SC 2.4.11 and 1.4.11 | Use system colours and leave the adjustment on; cite SC 1.4.11 and 2.4.7 | a test that fails if either sentence returns | M151 | fixed here |
| 109 | `design-tokens: SKILL.md` | The skill asks for five adoption rates; its commands give totals that cannot produce them, and read only `.css`, `.scss` and `.html`. | exit criterion 2 against Mode 1, read 2026-12-17 | A script that counts tokens and literals for colour, spacing, radius, shadow and motion, in CSS, SCSS, Less, Vue, Svelte, JSX and CSS-in-JS | five rates on a mixed fixture; exit 2 with no readable style | M151 | fixed here |
| 110 | `design-tokens: SKILL.md` | It is written for Angular: `src/app` in four exit criteria, one wiring chapter. | search for `src/app` and `Angular` | Paths as a parameter; the Angular chapter stays as one of several | a fixture project without `src/app` completes each command | M151 | fixed here |
| 111 | `design-tokens: SKILL.md` | It refuses to choose colours and names nobody who does. | "that is a design decision" | Point to `design-palette` and read its output | the link exists and the palette manifest passes the checker | M151 | fixed here |
| 112 | `audit-accessibility: SKILL.md step 3` | It searches `.html` for `(click)` only. On a React, Vue or Svelte project it finds nothing, which reads as clean. With no `src/` it prints an error and continues. | `<div onClick>` in a `.jsx` file: no line, exit 0 | One script for HTML, JSX, TSX, Vue, Svelte and Angular templates, with exit codes | the same defect in six syntaxes is found six times; no readable file exits 2 | M151 | fixed here |
| 113 | `audit-accessibility: SKILL.md step 7` | Contrast is computed by hand, with a snippet that rounds, and colour-only states are left to the eye. | `references/manual-checks.md` §5 | Use the contrast checker, the palette checker and the glass checker when tokens exist; the snippet no longer rounds | the step names the three commands; the snippet gives 4.499 as a fail | M151 | fixed here |
| 114 | `ux-review: SKILL.md step 3` | Consistency and system status are judged with no look at what the state colours say. | steps 2 and 3 | Heuristics 1 and 4 run the palette checker when a palette file exists | the step names the command and how a finding maps to severity | M151 | fixed here |
| 115 | `ux-review: SKILL.md step 2` | Every command reads Angular routes, forms and dialogs under `src/app`. | `SKILL.md` lines 76 to 81, `task-based-protocol.md` lines 82 to 107 | Route and form detection for file-based routers, React, Vue and server templates, through the stack detector of M94 | the step table is filled for one fixture in each of three stacks | M151 | fixed here |
| 116 | `ux-review: SKILL.md step 7` | The rule is "applied mechanically, no discretion" and the script checks only the length of one field. | the script in step 7 | Recompute the verdict from the findings and compare | a `pass` with a critical finding exits 1 | M151 | fixed here |
| 117 | `angular-component: SKILL.md probe E` | The search has an unbalanced parenthesis, so `grep` fails and the count is always 0. A project that uses `input()` then gets decorators. | "parentheses not balanced", 0 for a file that has both | A correct expression, as in `detection-probes.md` | the command of the skill, run on a fixture, prints 1 | M151 | fixed here |
| 118 | `angular-engineer` | It always runs Karma with `--browsers=ChromeHeadless`. Vitest is now the default runner of new projects, with Karma still supported. | angular.dev/cli/test, the `runner` option (default `vitest`), read 2026-12-17 | Read the runner from the workspace file and use its command | the agent text holds no fixed browser flag outside the Karma case | M151 | fixed here |
| 119 | `angular-engineer, frontend-performance-engineer, accessibility-engineer` | Three of the five frontend assets assume Angular. A React or Vue project gets Angular file names and `ng` commands. | descriptions and exit criteria | Split what holds for any stack from what is Angular; the stack parts come from the packs of M104 and the stack milestones of Phase 4 | a routing test: a React accessibility request gets no Angular instruction | M151 | fixed here |
| 120 | `frontend-performance-engineer` | No budget for blur, layers or animation. | its budget tables | A frame budget, fed by REQ-CRAFT-034; compositor layers are not counted | a page over the budget is a finding | M151 | built |
| 121 | `accessibility-engineer` | It says clause 9.2 covers "the Level AA set as a whole". In V3.2.1 clause 9.2 is "Operable"; the conformance requirements are 9.6. | EN 301 549 V3.2.1, contents and pp. 45 to 51 | Correct the sentence and name the version read | a test that fails if the old sentence returns | M151 | fixed here |
| 122 | `frontend-performance-engineer` | On an empty or wrong directory it prints 0 kB and exits 0, and it ignores files in subdirectories. | run on an empty directory: exit 0 | Walk the tree; no JavaScript found is exit 2 | the gate, taken from the page and run: 0, 1 and 2 | M151 | fixed here |
| 123 | `ux-architect` | It declares visual language "out of Emberdoor's scope", which is no longer true. | its scope table | Point to `design-palette` and `apply-visual-style`; model and effort unchanged | the table names both skills | M151 | fixed here |
| 124 | `frontend-performance-engineer` | Its sample asserts `uses-responsive-images`, which Lighthouse 13 removed in favour of `image-delivery-insight`. The page itself warns that a wrong id asserts nothing. | "What is new in Lighthouse 13"; the file is gone from the 13.9.0 source, while `server-response-time` is still defined and run, hidden from the report | Assert the current ids, and say which belong to which major version | the sample holds no removed id without its version | M151 | fixed here |
| 125 | `solution-architect, integration-architect` | Both say it is not theirs, and name nobody. | their "does not cover" lists | Point to the chooser of M150 when it ships; no change of model or effort | a routing test after M150 | M151 | fixed here |
| 126 | `audit-accessibility, accessibility-engineer` | Both are done by hand with a console snippet; the result is typed in. | steps 4 and 5 | Use the page check of M148 when a browser exists | the audit record cites the check's output | M151 | fixed here |
| 127 | `angular-component` | It creates a component without asking whether one exists. | steps 0 to 2 | Run the search of REQ-CRAFT-050 as the first probe | a fixture with the same component under another name is reported | M151 | fixed here |

What was read and needed no change: the thresholds and criterion numbers of
`wcag22-aa-checklist.md`, the nine characteristics in `solution-architect`, and the delivery, retry
and outbox rules of `integration-architect`, which were read for internal consistency and not
re-verified against their sources. No model or effort was changed and no asset was renamed.
