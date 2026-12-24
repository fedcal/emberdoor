# The direction record

One Markdown file, short enough to read on a phone. Any other section may be added; the check ignores it.

## The form

```markdown
# Direction: <name of the site>

Approved by:

## Who it is for

<who opens this page, and what they were doing a minute before>

## The one action

<the one thing a visitor should do>

## What is specific to this business

<what is true here that the place down the road could not say>

## What it will not look like

<a site or a kind of place nobody should confuse this with>

## The one memorable element

<the one thing people would describe to a friend>

## Kept on purpose
```

Text between angle brackets is a prompt and counts as empty.

## An example

```markdown
# Direction: Forno Rossi

Approved by: Maria Rossi, 2026-12-20, "yes, the one with the clock"

## Who it is for

People in the valley who buy bread before work and check the opening hours on a phone.

## The one action

Order bread by phone before six in the evening.

## What is specific to this business

Flour from three farms nearby, and one oven lit since 1961.

## What it will not look like

A delivery app, or a wine bar with black walls.

## The one memorable element

The oven clock at the top, showing when the next loaves come out.

## Kept on purpose

- side-stripe: the red band is on our vans since 1998
```

The business is invented.

## The parts

| Part | Rule |
|---|---|
| Approved by | a name, a date that is not in the future, and the words the person used. A placeholder, or the name of an assistant, approves nothing |
| The one action, the one memorable element | one. A list with two items is a finding |
| Every answer | at least one word that is neither a function word nor a generic one |
| Kept on purpose | optional. One line for each look rule switched off: its id, a colon, a reason of three words or more |

## Other languages

Italian headings are read as they are: "A chi serve", "L'unica azione", "Che cosa è solo di questa
attività", "Che cosa non deve sembrare", "L'elemento da ricordare", "Scelte volute", "Approvato da:".

For any other language, write the headings you like and put a marker under each. The five are `audience`,
`action`, `specific`, `avoid` and `memorable`:

```markdown
Language: de

## Für wen
<!-- field: audience -->
```

Generic words need a list. Give one with `--words words.json`; the same file can add words to a language
that exists:

```json
{ "de": { "function": ["und", "der", "die"], "generic": ["modern", "sauber", "professionell"] } }
```

Without a list the run exits 2, because that part was not measured.

## What the check cannot see

- **Whether an answer is good.** "A modern clock" passes: "clock" is concrete. The person judges the rest.
- **Whether it is true.** A program does not know whether the oven was lit in 1961.
- **Who typed the approval.** The file history shows who changed the line, and when.
- **Whether the answers changed after the approval.** Read the file history, and ask again when they did.
- **Whether code was written first.** The check does not stop anybody. It gives a red result that a
  project can run in CI.
