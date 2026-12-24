---
title: Give a site a direction before the code
description: Write down in five answers what makes a site yours, choose fonts you may use, and read dated signs of a generated look as advice.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

Use this page when you want a site or a page built and you are not a designer. You answer a few plain
questions, choose between two directions you can picture, and say yes before any code is written. The whole
path, from here to the checked page, is in
[From "I want a site" to a checked page](/en/tutorials/from-idea-to-checked-page/).

Prerequisites: the `emberdoor-dev` plugin, and Node.js 22 or later. Nothing is installed and nothing is sent
over the network.

## Settle the direction

```text title="Claude Code prompt"
/emberdoor-dev:design-direction "a site for a bakery that takes orders by phone"
```

Emberdoor fills a short file from what you already said, and asks in one message only for what is missing:

| Answer | The question behind it |
|---|---|
| Who it is for | Who opens this page, and what were they doing a minute before? |
| The one action | If a visitor does only one thing here, what should it be? |
| What is specific to this business | What is true here that the place down the road could not say? |
| What it will not look like | Which site or kind of place should nobody confuse you with? |
| The one memorable element | What one thing should people describe to a friend after they close the page? |

A script reads the file. This is its real output for a first draft of an invented bakery:

```text
MORE THAN ONE  The one action: 2 are listed. Keep the first that matters and drop the rest. ask: If a visitor does only one thing here, what should it be?
GENERIC  What is specific to this business: "Quality products and a modern, professional service." would fit any business. ask: What is true here that the place down the road could not say?
EMPTY  The one memorable element. ask: What one thing should people describe to a friend after they close the page?
NOT APPROVED  no person, past date and words after "Approved by:"; write no code for this page yet
```

If you have no clear picture, you get two directions to choose from, each told as the first screen of the
site: the headline, the button, the picture, the memorable element. Your yes is written in the file with
your name, the date and your words.

## Change a page you already have

Ask for `--refine` and the page. Emberdoor first says how much must change:

- **leave it**: the page is clear and no check finds a fault. Nothing is changed;
- **refine it**: some details are fixed, and your identity and your words stay. A script compares the text
  before and after;
- **redesign it**: only when the page does not say who it is for, or when you ask for it.

## Set the text and the fonts

```text title="Claude Code prompt"
/emberdoor-dev:design-typography --check src/styles
```

The fonts already on your visitors' devices are a sound first choice: they are fast and need no licence. If
you want a font of your own, Emberdoor asks where its licence is before it uses it. Part of the real output for
a stylesheet with five defects:

```text
FAMILIES  3 text families (Georgia, Brand Serif, Verdana), at most 2: keep the one that carries the character and one for reading
LICENCE  "Brand Serif" is sent to visitors and has no licence row: add { "family", "licence", "source" } under "fonts" in type.manifest.json, read from the font's own licence
SCALE  sizes too close to look different, less than 1.1 times apart: 16px (body) and 17px (h2), 1.06 times. Use one size of each pair
LINE LENGTH  p: holds at least 120 characters a line, about 132; at most 80: give reading text a narrower max-width
HEADING SPACE  h2: 16px above and 24px below, with the paragraphs around it. A heading belongs to the text under it, so give it more space above
```

It reads the CSS that visitors receive, whatever made it. A phone app lists its values in a small file.

## Read the signs of a generated look

After the build, Emberdoor can list a few signs that many generated pages share, such as a violet gradient or
emoji in the place of icons. Each sign comes with a reason, its sources and a question for you:

```text
LOOK  side-stripe: a coloured band along one edge of a box with round corners
      where: src/s.css .card
      why: It looks like a message or a selected item, and here it marks neither, so the emphasis is spent on nothing.
      ask: Does the band say something, such as "urgent" or "open today"? If not, take it away.
```

It is advice, and it never makes a build fail. Each rule has an expiry date, because these signs change; after
that day it is no longer applied, and the run says so. If the sign is part of your brand, write it under "Kept on purpose" with the
reason, and the rule is switched off.

## Exit codes

| Code | Direction and type | Signs of a generated look |
|---|---|---|
| 0 | everything was measured and passes | the files were read, whatever was found |
| 1 | at least one finding | never |
| 2 | something could not be measured; treat it as a failure in CI | some files could not be read, or were skipped |

## Limits

- The check finds an empty answer, and one made only of the generic words it knows. It cannot tell a good answer from a poor one, or a true one
  from an invented one.
- It records an approval. It does not stop anybody from writing code first, and it does not know who typed the
  name.
- The limits for type are Emberdoor's own, and a project can change them. No standard requires them. Only the
  finding about text that does not grow when a visitor zooms cites one (WCAG 2.2 SC 1.4.4).
- Generic words are known in English and Italian. For another language the project gives a list.
- The scripts read files, not the page in a browser. Look at the page on a phone too.
