---
title: Get dropdowns, buttons and labels right
description: Rules for the details of an interface, a reference to copy from, and a check that finds missing labels, vague buttons, missing states and small targets.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page when you write a form, a dropdown, a menu, a button or a message, or when an interface works
and still feels unfinished.

Prerequisites: the `emberdoor-dev` plugin and Node.js 22 or later. Nothing is installed.

## Build with the rules

Ask for what you need. Claude uses the skill on its own when the work touches these controls; you can also
call it:

```text title="Claude Code prompt"
/emberdoor-dev:design-controls  Add a customer field to the invoice form. There are about 400 customers.
```

The rules are short and can be answered with yes or no. Some of them:

| Detail | Rule |
|---|---|
| Dropdown | A few choices are shown, not hidden. A short known list uses the select of the browser. A long one gets a field with suggestions. |
| Button | One main action for each view. The text is a verb and its object: "Save the invoice", not "Submit". |
| Deletion | If it can be undone, do it and offer the way back. If not, ask, and name what will be deleted. |
| Label | Always visible. The placeholder is not a label. |
| Error | At its field. It says how to put things right, and keeps what was typed. |
| Feedback | Every press is answered at once. A message says its kind with a word and an icon, not only a colour. |

Each rule gives its reason and its source, and says whether that source is a standard, a guideline or
Emberdoor's own judgement.

## Start from the reference

The folder `templates` of the skill holds a page with a menu, a field with suggestions, buttons, fields and
messages, in every state, in light and dark. It is plain HTML, CSS and JavaScript with no dependency. Open
`index.html` in a browser and try it with the keyboard. Copy what you need, and put your own colours in
`tokens.css`.

## Check a page

Ask Claude to check a built page, or run `check-controls.mjs` from the `scripts` folder of the skill:

```bash
node check-controls.mjs dist/join/index.html --root dist
```

Part of the real output for a bad form:

```text
FINDING  placeholder-as-label  bad-form.html:9  input#email: the placeholder "Email address" is the only visible label, and it goes when a person types
FINDING  error-not-tied  bad-form.html:11  input#vat: aria-invalid is set and nothing says what is wrong (aria-describedby)
FINDING  vague-text  bad-form.html:13  button: "Submit" does not say what happens: a verb and its object do
```

| Exit code | Meaning |
|---|---|
| 0 | nothing was found |
| 1 | at least one finding |
| 2 | no finding, but something could not be checked; treat it as a failure in CI |

If the script does not recognise your main button, name it: `--main '.my-button'`.

Some things cannot be decided from the source, because they depend on the layout or on the meaning: two main
buttons in separate parts of a page, or a label that the styles hide only at some widths. They are reported as
`NOT CHECKED` with the reason. Look at the page, then correct it, or answer that one line with its rule, its file,
the element and your reason:

```bash
node check-controls.mjs dist/post.html --allow 'no-visible-label::dist/post.html::#comment=the button says it'
```

A finding cannot be excused. An answer that fits no line is reported, so that an old one does not stay unnoticed.

## Limits

- The script reads the page. It does not press keys, and it does not hear a screen reader. Do both by hand.
- A menu that a script draws later is not seen. Neither is a clickable element that has no role.
- Without the page check of Emberdoor and a Chromium browser, sizes come from the styles. A size they do not
  settle is reported as `NOT CHECKED`.
- The common ways to hide a label are recognised in the styles, not all of them.
- The same verb on the items of a list counts as one action. "OK" passes in a dialog that asks something without a
  question mark.
- The lists of vague words cover English, Italian, French, German, Spanish and Portuguese, and are Emberdoor's
  judgement. You can add yours with `--words`.
- A clean result is not a statement of accessibility. For that, use `/emberdoor-dev:audit-accessibility`.
- There is no reference for date pickers, tables or file upload.
