# WCAG 2.2 Level A + AA checklist, with the usual failures

Every success criterion at Level A and AA. Work top to bottom; record each as pass, fail or
not-applicable. **Recording a pass matters as much as recording a fail** — it is what makes
the audit falsifiable rather than a list of complaints.

Note: **SC 4.1.1 Parsing was removed in WCAG 2.2.** Do not report it. The criteria new in
2.2 are 2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7 and 3.3.8 (plus AAA criteria out of scope here);
they are the ones most often missing from older checklists and from tooling.

**EN 301 549 mapping (web content):** WCAG SC `X.Y.Z` → clause `9.X.Y.Z`. Confirm which
revision of EN 301 549 applies to your project before citing it; revisions differ in the
WCAG version they reference.

---

## 1. Perceivable

| SC | Level | How to test | Typical failure |
|---|---|---|---|
| 1.1.1 Non-text Content | A | Every `img` has `alt`; decorative ones `alt=""`; icon-only controls have a name | An icon inside a button with no name; an image component of the framework used without `alt` |
| 1.2.1 Audio-only / Video-only (Prerecorded) | A | Transcript for audio; transcript or audio track for video | Marketing video embedded with no transcript |
| 1.2.2 Captions (Prerecorded) | A | Captions on prerecorded video with audio | `<video>` with no `<track kind="captions">` |
| 1.2.3 Audio Description or Media Alternative | A | Description or full text alternative | — |
| 1.2.4 Captions (Live) | AA | Live streams captioned | — |
| 1.2.5 Audio Description (Prerecorded) | AA | Audio description track present | — |
| 1.3.1 Info and Relationships | A | Headings/lists/tables/groups are real semantics, not styled `div`s | Card "titles" as `<div class="title">`; form groups without `fieldset`/`legend`; `<table>` without `th scope` |
| 1.3.2 Meaningful Sequence | A | Disable CSS: does reading order still make sense? | `flex-direction: row-reverse`, CSS `order`, `grid-area` reordering visually only |
| 1.3.3 Sensory Characteristics | A | No instruction relies solely on shape, size or position | "Click the button on the right"; "the red field" |
| 1.3.4 Orientation | AA | Rotate the device: content is not locked | CSS locking to portrait; a viewport meta that blocks rotation |
| 1.3.5 Identify Input Purpose | AA | `autocomplete` tokens on fields collecting the user's own data | Forms built without `autocomplete` on name, email, tel, address, cc-* fields |
| 1.4.1 Use of Color | A | Remove colour: is every state still distinguishable? | Validation shown only by a red border; chart series distinguished only by hue |
| 1.4.2 Audio Control | A | Autoplaying audio > 3 s has a stop control | — |
| 1.4.3 Contrast (Minimum) | AA | Measure: 4.5:1 body, 3:1 large text; all states | Placeholder and disabled-but-meaningful text; the custom theme of a component library never measured |
| 1.4.4 Resize Text | AA | 200% text-only zoom, no loss | `px` font sizes inside fixed-height buttons and chips |
| 1.4.5 Images of Text | AA | Text is text, not an image | Banner images with baked-in copy |
| 1.4.10 Reflow | AA | 320 CSS px wide (or 400% zoom): one-direction scrolling only | Fixed-width dialog panel classes; toolbars that do not wrap; `min-width` on table cells |
| 1.4.11 Non-text Contrast | AA | 3:1 for control boundaries, focus rings, meaningful graphics | Pale input borders; a focus ring whose colour was chosen for looks |
| 1.4.12 Text Spacing | AA | Apply the spacing override: nothing lost | `height` (not `min-height`) on text containers |
| 1.4.13 Content on Hover or Focus | AA | Tooltip is dismissible, hoverable, persistent | A tooltip on hover only, disappearing when the pointer moves toward it; no `Escape` to dismiss |

## 2. Operable

| SC | Level | How to test | Typical failure |
|---|---|---|---|
| 2.1.1 Keyboard | A | Every action operable by keyboard alone | A click handler on a `div`, `li`, card or `tr` with no `tabindex`/role/key handler |
| 2.1.2 No Keyboard Trap | A | You can always `Tab`/`Shift+Tab`/`Escape` out | Hand-rolled modal with a focus trap and no restore; embedded third-party iframe widget |
| 2.1.4 Character Key Shortcuts | A | Single-key shortcuts disableable, remappable or focus-scoped | A `keydown` listener on the whole document that binds `/` or `n` |
| 2.2.1 Timing Adjustable | A | Time limits extendable or removable | Session timeout with no warning and no extend |
| 2.2.2 Pause, Stop, Hide | A | Auto-updating content > 5 s can be paused | Auto-rotating carousel; live-polling table with no pause |
| 2.3.1 Three Flashes or Below | A | Nothing flashes > 3×/s | Loading animations, some confetti effects |
| 2.4.1 Bypass Blocks | A | Skip link works and moves focus; landmarks present | Skip link that scrolls but does not focus (missing `tabindex="-1"` on the target) |
| 2.4.2 Page Titled | A | Unique descriptive title, updated on **every** route change | One `<title>` for every address; a title set on some routes only |
| 2.4.3 Focus Order | A | Order is logical; no positive `tabindex` | Focus lost to `<body>` when the focused element is removed; route change leaves focus behind |
| 2.4.4 Link Purpose (In Context) | A | Link text alone or with its context describes the destination | "Read more" repeated in a card grid; bare URLs |
| 2.4.5 Multiple Ways | AA | ≥ 2 ways to reach a page (nav, search, sitemap, breadcrumb) | Deep app section reachable only through one menu path |
| 2.4.6 Headings and Labels | AA | Headings and labels are descriptive | "Details", "Information", "Section 2" |
| 2.4.7 Focus Visible | AA | Visible indicator on every focusable element | `outline: none` in a global reset with no `:focus-visible` replacement |
| 2.4.11 Focus Not Obscured (Min) | AA | Focused element not entirely hidden — retest mid-scroll | Sticky header covering the focused field; cookie banner; chat bubble over the footer CTA |
| 2.5.1 Pointer Gestures | A | Multipoint/path gestures have a single-pointer alternative | Swipe-only carousel; pinch-only zoom on a chart |
| 2.5.2 Pointer Cancellation | A | Action fires on up-event, and is abortable | Handlers bound to `mousedown`/`pointerdown` for destructive actions |
| 2.5.3 Label in Name | A | Accessible name contains the visible label text | `aria-label="Submit form"` on a button reading "Continue" |
| 2.5.4 Motion Actuation | A | Device-motion features have a UI alternative and can be disabled | Shake-to-undo with no button |
| 2.5.7 Dragging Movements | AA | Every drag has a single-pointer alternative | Reordering by dragging with no move-up/move-down control; drag-only file upload; slider with no arrow-key or numeric input |
| 2.5.8 Target Size (Minimum) | AA | ≥ 24×24 CSS px or an exception; measure it | Icon buttons in dense table rows; chip remove "×"; pagination digits |

## 3. Understandable

| SC | Level | How to test | Typical failure |
|---|---|---|---|
| 3.1.1 Language of Page | A | `<html lang>` set and correct | `lang="en"` left in place after i18n switches the app to another locale at runtime |
| 3.1.2 Language of Parts | AA | `lang` on foreign-language passages | Untranslated strings mixed into a localised page |
| 3.2.1 On Focus | A | Focus alone never changes context | Auto-opening a dialog or navigating on focus |
| 3.2.2 On Input | A | Changing a value alone never changes context | `<select>` that navigates on change; auto-submit on the last OTP digit without warning |
| 3.2.3 Consistent Navigation | AA | Repeated navigation is in the same order everywhere | Lazy-loaded feature rendering its own reordered header |
| 3.2.4 Consistent Identification | AA | The same function is named and iconed identically | "Delete" vs "Remove" vs a bin icon for the same action |
| 3.2.6 Consistent Help | A | Help/contact appears in the same relative order across pages | Support widget on some routes only |
| 3.3.1 Error Identification | A | Errors described in text | Red border only; error rendered far from the field |
| 3.3.2 Labels or Instructions | A | Programmatic label on every control; format rules stated up front | Placeholder used as the label; format rule revealed only after failing |
| 3.3.3 Error Suggestion | AA | Correction suggested when the rule is known | "Invalid input"; "Field is required" with no indication which rule failed |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | Reversible, checked or confirmed | One-click irreversible delete; payment submitted with no review step |
| 3.3.7 Redundant Entry | A | Same information not requested twice in one process | Billing address re-typed after the shipping address with no "same as" option |
| 3.3.8 Accessible Authentication (Min) | AA | No cognitive function test without an alternative; paste allowed | A paste handler that refuses, on password or OTP fields; image-recognition CAPTCHA with no alternative |

## 4. Robust

| SC | Level | How to test | Typical failure |
|---|---|---|---|
| 4.1.2 Name, Role, Value | A | Every custom control exposes name, role, state; changes are exposed | `role="button"` without `tabindex` and key handlers; a custom toggle with no `aria-checked`; an accordion with no `aria-expanded` |
| 4.1.3 Status Messages | AA | Status announced without moving focus | Toast rendered with no `role="status"`/`aria-live`; validation summary appearing silently; result count updating silently |

*(4.1.1 Parsing was removed in WCAG 2.2 — do not report it.)*

---

## Static pre-screen

Before the browser is open, `static-scan.mjs` (Step 2 of the skill) finds handlers on what is no control, removed focus
rings, positive `tabindex`, images without a text and fields without a label, in the markup and styles of any stack.
What it does not look at, these searches list. `SRC` is the folder of the source. Each hit is a candidate, not a verdict.

```bash
SRC=${SRC:-src}
find_in() { grep -rniE "$1" "$SRC" --exclude-dir=node_modules --exclude-dir=dist | cut -c1-200 | head -30; }

# 4.1.2: ARIA roles written by hand
find_in 'role="(button|checkbox|combobox|dialog|listbox|menu|option|slider|switch|tab|tree)"'

# 1.3.5: fields with a person's own data; look for the ones without autocomplete
find_in 'type="(email|tel|password)"'

# 3.3.8: paste handlers
find_in 'onpaste|@paste|on:paste|\(paste\)'

# 2.4.2: where titles are set. Compare with the number of routes
find_in 'document\.title|<title|title:|useHead|metadata'

# 1.4.12: fixed heights; look for the ones around text
find_in '^[[:space:]]*height:[[:space:]]*[0-9]+(px|rem)'

# 2.4.11 and 1.4.10: what stays in place while the page scrolls
find_in 'position:[[:space:]]*(sticky|fixed)'
```

What helps in one stack only stands on the page that `lib/frontend-stack.mjs` of this plugin names, when there is one.
A component library does **not** confer conformance: its theme's contrast, the names you supply, the focus after a dialog
and after a route change all remain yours to verify.
