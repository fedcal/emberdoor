---
title: From "I want a site" to a checked page
description: Say what your site is for, approve a direction, get the text and the page made, and have it checked on phone, tablet and computer. No design knowledge needed.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

You want a site and you are not a designer or a programmer. This page takes you from that sentence to a page
that was opened at three widths and carries no invented proof. The example is an invented bakery.

You talk to Claude in your own words. It runs the checks and tells you what they found. Your part is small:
answer a few questions, choose, say yes, and look.

| Step | What you do | What you have at the end |
|---|---|---|
| 1. Direction | answer, choose, say yes | five answers in a file |
| 2. Colours and text | choose | colours and fonts you may use |
| 3. The page | wait | a page in your browser |
| 4. Look at it | look at three pictures | no breakage that the check could measure |
| 5. Proof | say where each number comes from | no invented numbers or reviews |
| 6. Last look | answer one or two questions, or none | a page that is yours |

The outputs below are real: the scripts ran on the bakery files at the end of this page, on 2026-12-24. The
conversation with Claude was not recorded, so its words are described and not quoted.

## Before you start

You need Claude Code, Node.js 22 or later, and Chrome, Chromium, Edge or Brave for step 4. Emberdoor installs no
browser. In Claude Code:

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-dev@emberdoor
/plugin install emberdoor-growth@emberdoor
/plugin enable emberdoor-dev@emberdoor
/plugin enable emberdoor-growth@emberdoor
/reload-plugins
```

## 1. Say what the site is for

```text title="Claude Code prompt"
/emberdoor-dev:design-direction "a site for my bakery, people order by phone"
```

Claude writes down what you already said and asks, in one message, only for what is missing: who opens the page,
the one thing they should do, what is true only of you, what the site must not look like, and what people should
remember. If you have no picture in mind, you choose between two first screens told in words.

Then say yes, or say what to change. Your yes goes in the file with your name, the date and your words. The
check answers:

```text
approved by Maria Rossi on 2026-12-20: "yes, the one with the clock"
five answers, none empty. Whether they are concrete, and the right ones, is for a person to say.
```

No page is written before this. More in [Give a site a direction](/en/how-to/give-a-site-a-direction/).

## 2. Choose the colours and the text

If you have a logo or a brand colour, start from it: [Choose and check a palette](/en/how-to/choose-a-palette/).
If you have none, ask for two colours taken from your direction, such as the crust or the van, and pick one. Then the text:

```text title="Claude Code prompt"
/emberdoor-dev:design-typography
```

The fonts already on your visitors' devices are a good choice, and they need no licence. If you prefer another
font, you will be asked where its licence is.

## 3. Get the page made

```text title="Claude Code prompt"
Build the home page from docs/direction.md. We open Monday to Saturday, 7:00 to 19:00. The rye loaf is 6 euros, the white one 3.
Put no fact, number, review or logo I did not give you.
```

Claude checks the text of the page as it goes. In the bakery, the first version did not limit the length of
the lines, and the check refused to call that good:

```text
NOT MEASURED  line length: no rule for reading text sets a max-width (body holds at least 111 characters a line, about 129, but the text in it may be narrower). Set one, or name the selectors under "reading" in the manifest
```

One line of style fixed it: `max-width: 62ch`.

## 4. Look at it on a phone, a tablet and a computer

```text title="Claude Code prompt"
/emberdoor-dev:check-rendered-page site/index.html --root site
```

A browser you already have opens the page at three widths. The bakery's price list was wider than a phone:

```text
FINDING  sideways-scroll  [phone 390]  main > table: the page is 664 px wide in a 390 px window; this element reaches 664 px
```

After the fix:

```text
result: clean: no breakage measured. Measurements do not say how the page looks: open the pictures.
```

**Open the three pictures yourself,** with your five answers beside you: is each one on the page? An agent tends to
approve a page it built. Then open the page on your own
phone: a browser at a set width is not a real phone.

## 5. Say where each number comes from

```text title="Claude Code prompt"
/emberdoor-growth:check-claim-sources site
```

The first version of the bakery page said "Loved by over 2,000 customers". Nobody had counted them:

```text
FINDING  no source  site/index.html:22:8 <p>  a count of people or things: "2,000 customers"
```

If the number is true, say where it comes from and it goes in a file. If not, it goes away. Where a real quote is
still missing, the page keeps a visible empty place, and the check reminds you:

```text
EMPTY SLOT  site/index.html:22:5  for the owner: "[empty: a quote from a customer]"
```

An empty place does not fail the check. **Fill it or take it away before you publish.** More in
[Check a page before it goes out](/en/how-to/check-a-page/).

## 6. Take a last look

Ask `/emberdoor-dev:design-direction` for the signs of a default look. Some looks appear on many generated pages, such
as a coloured band beside a box. The list is advice: each sign comes with a question, and nothing fails. The bakery has
such a band on purpose, and its direction says why:

```text
OFF  side-stripe: the red band is on our vans since 1998
```

## What you can say now, and what you cannot

The page has a direction you approved, text set by rule, no breakage measured at three widths, and no number,
quotation, logo or rating that the check found without a source. It does **not** follow that:

- **the page is beautiful, or right for you.** You are the judge of that;
- **what it says is true.** The check looks for a source; it does not read it;
- **everyone can use it.** No step here measured whether the text stands out from its background. For that, the keyboard
  and the screen reader ask for `/emberdoor-dev:audit-accessibility`;
- **its dark version works.** Only the light one was opened;
- **it is fast, legal or online.** Speed is `/emberdoor-quality:perf-budget`, in another plugin. For privacy and terms ask a lawyer.
  Publishing is a separate step.

## If something stops you

| What you see | What to do |
|---|---|
| Claude goes on asking | say "you decide, and show me". It proposes an answer and you correct it |
| "Emberdoor does not install a browser" | install one of the four browsers, or look at the page yourself at three widths |
| `NOT MEASURED` | it is not a pass. Ask what is missing |
| You already have a site | ask for `/emberdoor-dev:design-direction --refine` and name the page. If little is wrong, it says so and stops |

## The files of the example

<details>
<summary>The direction, the page and its style, as they are after all the fixes</summary>

```markdown title="docs/direction.md"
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

The oven clock at the top, showing when the loaves come out: 7:30 and 11:30.

## Kept on purpose

- side-stripe: the red band is on our vans since 1998
```

```html title="site/index.html"
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Forno Rossi, bread from the valley</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <p class="clock">Loaves come out of the oven at 7:30 and 11:30</p>
    <h1>Bread made with flour from three farms nearby</h1>
    <p>The oven has been lit since 1961. Call before six in the evening and your loaf waits for you at seven.</p>
    <p><a class="button" href="tel:+390000000000">Call to order</a></p>
    <p>Open Monday to Saturday, 7:00 to 19:00.</p>
    <h2>Our loaves</h2>
    <table>
      <tr><td>Rye loaf, one kilo</td><td>6 euros</td></tr>
      <tr><td>White loaf, half a kilo</td><td>3 euros</td></tr>
    </table>
    <h2>What people say</h2>
    <p data-proof-slot="empty">[empty: a quote from a customer]</p>
  </main>
</body>
</html>
```

```css title="site/style.css"
:root { --font-text: Georgia, "Times New Roman", serif; }
body { font-family: var(--font-text); font-size: 1.0625rem; line-height: 1.55; margin: 0 auto; padding: 1.5rem; max-width: 60rem; color: #2b211c; background: #fffaf3; }
p { margin: 0 0 1em; max-width: 62ch; }
h1 { font-size: clamp(2rem, 1.5rem + 2.5vw, 3rem); line-height: 1.1; margin: 0 0 1rem; }
h2 { font-size: 1.625rem; line-height: 1.2; margin: 2.5rem 0 0.75rem; }
.clock { font-size: 1.625rem; padding: 1rem 1.25rem; border-left: 6px solid #b3261e; border-radius: 8px; background: #fff; }
.button { display: inline-block; padding: 0.75rem 1.25rem; color: #fff; background: #8c1d18; }
table { width: 100%; max-width: 40rem; }
td { padding: 0.5rem 0; }
```

</details>
