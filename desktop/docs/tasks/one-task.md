# What is known of one task, and text that is suspect

For whoever works on the panel `taskFacts` (screen E-08, slice T4 of [the plan](../../../docs/requirements/app-tasks-plan.md)), or draws a text
that somebody outside the app wrote. The page around the panel is in [frame.md](frame.md).

## What the panel says

The panel is on the page at every step, above the others. It reads the record of the task and changes nothing. Its one command, `taskFacts.open`,
opens the page of the task in the browser, from the top of the page and from the comments: the window sends only which project and which task, and the address comes from the record.

A field is one of five things, by `valueOf` in `src/parts/taskFacts/facts.mjs`:

| State | When | What is said |
|---|---|---|
| `none` | the platform has no such field | for conditions, that they have no place of their own there; other fields are not listed |
| `unknown` | `read` is `null` | **Not known**, with its mark |
| `empty` | `''` or an empty list | that nobody wrote it |
| `emptied` | only the value written here is empty | that it was left empty here |
| `there` | there is a value | the value |

Where the person changed a field, the value of the platform is under theirs. A platform value that is `null` is *Not known* there too, never
*Nothing*, and the page does not say that the platform changed. Two cards say what nobody can know yet: whether each condition holds, because no
result of a test reaches this panel, and what has still to come, only where the reason of the step says plainly how far the work is.

## Draw a text from outside

Everything is in `src/core/tasks/suspect-text.mjs`, with no window and no disk.

| Function | For |
|---|---|
| `visibleText(text)` | a text with its lines. Each character that is not seen has its number: `[U+202E]`, or `[U+200B ×3]` for a run |
| `visibleLine(text, most)` | a name, a label, a state: the same on one line, with a limit |
| `readOutside(text)` | what is suspect in one text: `hidden`, `turns`, `written` and `orders` |
| `placesIn(task)` | the same for every text, name and label of a task, in the order of the page |

Draw the result as the child of a text, never as anything that reads HTML or Markdown.

## What "suspect" means

It says what was measured, and never "safe" or "dangerous". A text with no mark is not proven to be anything, and the page says so once.

- **Hidden characters** are marked wherever they are, except where they do their work: in an emoji, in a flag, in the spelling of a language, and
  beside a letter that runs from the right. A soft hyphen, a vertical tab or a form feed that stands alone is shown by its number and is no mark:
  they come along from a document. The search for sentences leaves them out like the others, so an order that they cut is found.
- **Sentences** are marked for several words together. The rules know some forms in English and Italian. Typing errors, codes such as base64 and
  other languages are not recognised, and `test/unit/suspect-text.test.mjs` lists the published attacks that are missed.
- **The words of a mark name an AI assistant only when the sentence does.** A name such as Claude has a rule of its own, `named`, because
  people have it too: a greeting alone, "Hi Claude, can you take this?", is not marked, and one with an order after it is.
- **A quotation is the text as it is shown**, with what was put between the letters. The rules look at another text, without those signs and with
  look-alike letters changed; `textsOf` keeps where each piece of it came from. No expression reads the text itself: a run of characters that
  are not seen can have any length there, and some of them are spaces to JavaScript.

To change a rule, first add the sentence to `HONEST`, `OURS` or `EITHER` in the test, and see it fail.

**Every repetition in a rule has a limit**, and `normalize` never gets more than nine characters: it puts the marks after a letter in order, which
for a long run takes a time that grows with its square. A rule on `\p{M}` alone is not enough, because U+FF9E and U+FF9F are not marks and become
marks in it. The tests compare the work for a text with the work for one eight times as long, in time of the processor and not of the clock.
