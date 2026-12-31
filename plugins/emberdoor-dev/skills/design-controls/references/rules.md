# The rules of the details

Each rule can be answered with yes or no on a screen. They hold for any technology. The last column says
why, and where it comes from. The sources were read on 2026-12-24 and are listed at the end.

- **[2.5.8 AA]** is a success criterion of WCAG 2.2 with its level. A and AA are the usual legal target; AAA is not.
- **[APG]** is the ARIA Authoring Practices Guide: guidance by the W3C, not a standard.
- **[Apple]**, **[GOV.UK]**, **[Microsoft]**, **[Android]**, **[NN/g]** are guidelines of those who published them.
- **[ours]** is Emberdoor's judgement. Change it when you have a reason, and write the reason down.

A platform or a design system that the project already uses wins over an [ours] or a guideline, never over an A or AA.

## 1. Which control

| # | Rule | Why, and source |
|---|---|---|
| 1.1 | Up to about 7 choices that a person must compare: show them all, as radio buttons or checkboxes. | Nothing is hidden and nothing must be opened. GOV.UK calls the select a last resort, because some people find it very hard to use [GOV.UK select]. The number 7 is [ours]. |
| 1.2 | A short list of known values (a month, a payment term, a setting): the native select. | It brings the keyboard, the screen reader and the phone's own picker with it. "No ARIA is better than bad ARIA" [APG read me first]. |
| 1.3 | More than about 15 choices, or choices that come from a server: a combobox, which is a field with suggestions. | Typing is faster than scrolling. The number 15 is [ours]. |
| 1.4 | Do not build your own select only to change how it looks. The closed select can be styled; the open list may stay the browser's. | The cost is every row of section 2, for ever [ours]. |
| 1.5 | Choices that are values go in a select or a combobox. Commands go in a menu of actions. Links to pages go in a list of links. | They are different roles with different keys [APG menu button, combobox]. |
| 1.6 | Choosing a value does not send the form or change the page. A button does, or the person is told before. | [3.2.2 A] |

## 2. Lists that open

| # | Rule | Why, and source |
|---|---|---|
| 2.1 | When it is closed, the control shows its label **and** the value chosen. If nothing is chosen it says so, and no answer is chosen for the person. A setting may have a default. | A value preselected in a question gets sent unread [GOV.UK select]. |
| 2.2 | The chosen row has a mark that is not only a colour. The row the keyboard is on looks different from the chosen one. | [1.4.1 A]; two states are two facts [ours] |
| 2.3 | The suggestions of a combobox are as wide as the field. A menu is as wide as its longest row, up to the edge of the screen. Long texts go to a second line; if they are cut, the whole text can be had without a pointer. | [1.4.10 AA]; a cut name cannot be told from another [ours] |
| 2.4 | The list opens below, or above when there is more room there. It is never higher than the room it has, at 400 % zoom too, and it scrolls inside itself. | [ours] |
| 2.5 | Groups have a visible name and are never empty. Frequent or recent choices come first; the rest is in an order people know. | [APG listbox], [Apple menus] |
| 2.6 | Nothing found: say what was looked for and what to do. An empty box is never shown. | [ours] |
| 2.7 | Loading: a sign and a sentence after about 300 ms, inside the open list. A late answer to an older question is thrown away, and so is its loading sign. | A sign that only flashes is noise [ours]. |
| 2.8 | It did not load: say so, keep the text typed, and say how to try again. | [ours] |
| 2.9 | A combobox says how many suggestions there are, or that there are none, to a screen reader, without moving the focus. | [4.1.3 AA] |
| 2.10 | What was typed is never deleted. A listed name typed in full counts as chosen. If only a listed value is accepted, say it as an error of the field, and do not send the form. | [3.3.1 A], [GOV.UK error message] |
| 2.11 | A menu shows unavailable actions as unavailable, in their place, and if possible with the reason. | A command that disappears is searched for [Apple menus]. |
| 2.12 | A dangerous action is last in the menu, after a separator. | [ours] |

### The keys

| Key | Menu of actions | Combobox with a list |
|---|---|---|
| Down | On the button: opens on the first. In the menu: next, then round to the first | Opens and goes to the first; then next; after the last, back to the text |
| Up | On the button: opens on the last. In the menu: previous | Goes to the last; then previous; before the first, back to the text |
| Enter | Does the action (Space too) | Takes the row; with no row, closes the list |
| Escape | Closes, focus back on the button | Closes the list; a second time, empties the field |
| Tab | Closes and goes on | Closes and goes on; takes nothing |
| Home, End | First, last | Move in the text |
| Letters | Go to the next action that starts so | Type |
| Alt+Down, Alt+Up | | Opens without moving; closes |

Focus: in a menu it is on the row. In a combobox it stays in the field, and `aria-activedescendant` names the
row. Names and roles: `aria-haspopup` and `aria-expanded` on the button; `role="combobox"`, `aria-expanded`,
`aria-controls` and `aria-autocomplete` on the field [APG menu button, menubar, combobox]. Going round at the end
of a menu, and going back to the text at the end of a combobox, are two of the ways APG allows.

## 3. Actions

| # | Rule | Why, and source |
|---|---|---|
| 3.1 | One main action for each view. An open dialog is a view of its own. All the others are lighter. | Apple allows one or two; GOV.UK says one [Apple buttons, GOV.UK button]. |
| 3.2 | The text is a verb and its object: "Save the invoice", "Send 3 invitations". Not "OK", "Submit", "Yes". | It can be understood without the rest of the screen. Apple and GOV.UK ask for it. Microsoft accepts "OK" and "Yes" as standard, and Apple accepts "OK" where a dialog only informs. The check lets "Yes" pass under a question that is on the screen, and "OK" as the only choice of a dialog. Its list is [ours]. |
| 3.3 | The same action has the same words everywhere: the button, the title of the dialog, the message after it. | [ours]. For the same function on several pages, naming it alike is [3.2.4 AA] |
| 3.4 | Weight comes from colour and border, not from size. | Buttons in a row stay a row [Apple buttons]. |
| 3.5 | "…" at the end means that another question comes before anything happens. | [Apple menus], [APG button] |
| 3.6 | An icon with no text only when everybody knows it (close, search). It has a name for a screen reader. In a menu, all rows of a group have an icon or none has. | [4.1.2 A], [Apple menus] |
| 3.7 | What can be undone is done at once, and offers the way back. What cannot be undone asks first. | A question asked every time is answered without reading [Apple alerts]. A way back, a check or a confirmation is required where a page makes a legal commitment or a payment, **changes or deletes data that the person controls**, or sends the answers of a test [3.3.4 AA]. |
| 3.8 | The question names the object and the consequence: "Delete invoice 2026-118? It cannot be brought back." Its buttons are the two outcomes: "Keep the invoice", "Delete the invoice". | Naming object and consequence: [Apple alerts]. The two outcomes as buttons: [ours], and it departs from others: Apple always calls the way out "Cancel", and Microsoft does so unless the word is unclear. In a product that follows a platform, write "Cancel" |
| 3.9 | In that question the focus starts on the safe answer. The dangerous one is never the default. | [ours] for the focus; the rest is [Apple buttons], [Microsoft] |
| 3.10 | The dangerous look is only for the final confirmation, and never red alone. | Red everywhere warns of nothing [GOV.UK button]; [1.4.1 A] |
| 3.11 | A second press while the first is being done does nothing, and the server also refuses the double. | People double-click [GOV.UK button]. |
| 3.12 | Do not disable the button that sends a form. Let it be pressed, and say what is missing. | It has poor contrast and confuses people [GOV.UK button]; and it cannot say what is missing [ours]. |
| 3.13 | It goes to a page: a link. It does something: a button. | They answer to different keys and are announced differently [APG button]. |

## 4. Fields and words

| # | Rule | Why, and source |
|---|---|---|
| 4.1 | Every field has a label that can be seen, before and while typing. | [3.3.2 A] |
| 4.2 | The placeholder is not the label, and holds nothing a person needs. | It goes away when typing starts [WAI forms]. |
| 4.3 | One exception: a single field beside its named button, as in a search. The field still has a name for a screen reader. | Technique [G167]. The check is sure only of a search whose field and button both say so. A button that repeats the whole name of another field is left to a person [ours] |
| 4.4 | The accessible name contains the words that are seen. | People who speak to the computer say what they see [2.5.3 A]. |
| 4.5 | Help stands between label and field, is always visible, and is tied to it with `aria-describedby`. | [3.3.2 A]; the place is [ours] |
| 4.6 | An error stands at its field, tied to it, and says what is wrong and how to put it right, with the words of the label: "Enter a due date from today on, for example 15 January 2027". No "invalid", no "please", no blame. | [3.3.1 A], [3.3.3 AA], [GOV.UK error message] |
| 4.7 | After a failed sending everything typed is still there, and the focus is on the first wrong field or on a list of the errors. | [GOV.UK error message]; the focus is [ours] |
| 4.8 | A field is judged when it is left, not at each key. An error goes away as soon as it is put right, and not before: leaving a field that is still empty changes nothing. | [ours] |
| 4.9 | Accept spaces, dashes and any usual form of a number, and tidy it yourself. | [ours] |
| 4.10 | Give the field its type, its keyboard and its `autocomplete`. Nothing asked before is asked again. | [1.3.5 AA], [3.3.7 A] |
| 4.11 | Mark the fewer: "(optional)" in words when most are required, or the opposite. | [ours] |
| 4.12 | One thing has one word in the whole product. Keep the list. | [ours]; [3.2.4 AA] asks it only of components with the same function |
| 4.13 | Leave room for other languages. A short word can become three times as long: "views" is "visualizzazioni" in Italian. No fixed width on a button or a label. | [W3C text size] |
| 4.14 | Sentence case, no full stop on a button. | [GOV.UK button] for the case; the stop is [ours] |

## 5. Feedback

| # | Rule | Why, and source |
|---|---|---|
| 5.1 | Every press is answered within 0.1 s, if only by the pressed look. | It feels immediate [NN/g]. |
| 5.2 | Over 1 s: a sign on the control that was pressed. The words and the width stay. | The thread of thought breaks at about 1 s [NN/g]; the place is Apple's [Apple buttons]. |
| 5.3 | Over 10 s: how much is done, and a way to stop. | [NN/g] |
| 5.4 | Progress is true. A bar moves only with something counted. If the length is not known, say what is being done. | An invented bar is a lie the person learns [ours]. |
| 5.5 | A result appears near what caused it. | [WAI notifications] |
| 5.6 | A message with an error or a choice stays until it is closed. No message that matters leaves on a timer. | [2.2.1 A], [APG alert] |
| 5.7 | Kind is told by a word and an icon, then by a colour. | [1.4.1 A] |
| 5.8 | It is announced without taking the focus: `role="status"`; `role="alert"` only for what cannot wait. The region is on the page before the message. | [4.1.3 AA], [APG alert]; the last part is [ours], from use |
| 5.9 | A dialog that opens takes the focus, and gives it back to what opened it. A message that is closed gives it back too: the focus is never lost with the part that held it. | [APG button]; [2.4.3 A] for the order of focus |

## 6. States, size, movement

| # | Rule | Why, and source |
|---|---|---|
| 6.1 | Every control has these looks, and each is different from rest: pointer over it, keyboard focus, pressed, disabled. A button that sends has busy. A field has wrong and read-only. A list has empty, loading and failed. | [ours] for the list |
| 6.2 | The focus can always be seen, and nothing covers it. A ring of 2 px at 3:1 is a good measure. | [2.4.7 AA], [2.4.11 AA]; the measure is that of [2.4.13 AAA] |
| 6.3 | Text 4.5:1. Border and icon of a control 3:1. A disabled control is excepted by the standard; keep it readable all the same. | [1.4.3 AA], [1.4.11 AA] |
| 6.4 | A target is at least 24 by 24 px, or has that much free space around its middle. Aim for 44. | [2.5.8 AA], [2.5.5 AAA]; Apple 44 pt, Android 48 dp |
| 6.5 | What appears with the pointer also appears with the focus, stays while it is read, and Escape closes it. | [1.4.13 AA] |
| 6.6 | Movement is short, explains a change, and is added only under `prefers-reduced-motion: no-preference`. Without it no state is lost. | [2.3.3 AAA], technique [C39], [Media Queries 5, a draft] |
| 6.7 | A state is an attribute that both the eye and the screen reader get: `disabled`, `aria-busy`, `aria-invalid`, `aria-expanded`. | One fact, written once, cannot disagree with itself [ours]. |
| 6.8 | What is `hidden` is really hidden: `[hidden] { display: none !important; }`. | Any `display` of yours wins over the browser's rule. The first version of our own reference showed two empty errors for this reason. |

## Sources

Read on 2026-12-24.

- WCAG 2.2: <https://www.w3.org/TR/WCAG22/>. Techniques [G167](https://www.w3.org/WAI/WCAG22/Techniques/general/G167) and [C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39)
- APG: [read me first](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/), [combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/), [listbox](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/), [menu button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/), [menubar](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/), [button](https://www.w3.org/WAI/ARIA/apg/patterns/button/), [alert](https://www.w3.org/WAI/ARIA/apg/patterns/alert/)
- WAI tutorials: [instructions in forms](https://www.w3.org/WAI/tutorials/forms/instructions/), [notifications](https://www.w3.org/WAI/tutorials/forms/notifications/) (this one in part)
- W3C: [text size in translation](https://www.w3.org/International/articles/article-text-size), [Media Queries 5](https://www.w3.org/TR/mediaqueries-5/)
- GOV.UK Design System: [select](https://design-system.service.gov.uk/components/select/), [button](https://design-system.service.gov.uk/components/button/), [error message](https://design-system.service.gov.uk/components/error-message/)
- Apple: [buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [menus](https://developer.apple.com/design/human-interface-guidelines/menus), [alerts](https://developer.apple.com/design/human-interface-guidelines/alerts)
- Android: [touch target size](https://support.google.com/accessibility/android/answer/7101858?hl=en)
- Microsoft: [command buttons](https://learn.microsoft.com/en-us/windows/win32/uxguide/ctrl-command-buttons)
- Nielsen Norman Group: [three limits of response time](https://www.nngroup.com/articles/response-times-3-important-limits/)
