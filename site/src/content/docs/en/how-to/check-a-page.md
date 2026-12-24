---
title: Check a page before it goes out
description: Open a built page at phone, tablet and desktop widths to find broken layout, then check that every number, quotation, logo and rating on it has a source.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page when a web page is about to be called done. It works with any stack: both checks read a
built page or an address, not a framework. The steps before this one are in
[From "I want a site" to a checked page](/en/tutorials/from-idea-to-checked-page/).

Prerequisites: Node.js 22 or later. The first check needs `emberdoor-dev` and a Chromium-family browser
already on the machine (Chrome, Chromium, Edge or Brave); Emberdoor installs none. The second needs
`emberdoor-growth` and no browser.

## Look at the rendered page

```text title="Claude Code prompt"
/emberdoor-dev:check-rendered-page dist/index.html --root dist
```

The script opens the page at 390, 820 and 1440 CSS pixels, names what is broken and saves one picture
per width. This is part of its real output on the Italian home page of this documentation site, built on
2026-12-24, at 820 pixels:

```text
FINDING  cut-text  [tablet 820]  div.header > ... > a.site-title.sl-flex > span: text "Emberdoor" is cut by ... (sideways, 44 px outside)
FINDING  cut-text  [tablet 820]  nav.site-nav.site-nav--bar > ul > li:nth-of-type(1) > a: text "Documentazione" is cut by the top of the window (above, 9 px outside)
```

`--root` names the build folder, and `--base /path/` the path it is published under, so that assets
whose address starts with `/` load. Without `--root` the browser starts with name resolution off, because the folder a
file lies in may hold private files: what the page asked for outside is listed as not measured. Use `--root` only for
a build you trust, because the page can then read that folder and reach the network.

| Exit | Meaning |
|---|---|
| 0 | no breakage measured; it does not say that the page looks right |
| 1 | findings, each with its element |
| 2 | not measured: no browser, or the page did not load, stayed blank, was still loading, or sent the browser to another address |

Then the skill reads the pictures and writes what it sees, apart from what was measured. Looking costs
tokens. An agent tends to approve a page it built, so let a different agent or a person judge the pictures.

The pictures show whatever the page shows, and Claude reads them. Use test data if the page shows personal data, and
delete the folder printed at the end when you no longer need it.

## Check that the proof has a source

```text title="Claude Code prompt"
/emberdoor-growth:check-claim-sources dist --sources claims.json
```

Write each claim the page makes with where it comes from:

```json
{ "claims": [ { "claim": "10,000 customers", "source": "CRM export of 2026-12-01, evidence/customers.csv" } ] }
```

A number offered as proof, a customer quotation, a customer logo or a rating with no row is a finding,
with its `path:line:column`. Give the whole quotation: a source for one review does not cover the next one, or a sentence
added to it. Where there is nothing to show yet, leave a slot that says so, such as
`[empty: a quote from a customer]`: it is listed for the owner and is not a failure.

The check reads English and Italian. **A program cannot know whether a claim is true**, or whether the
source says it: a person reads the source.

## What neither check does

WCAG conformance is `audit-accessibility`, speed is `perf-budget`, and whether people can do their task
is `ux-review`. Frames, web component shadow roots, the dark version of a page, and
anything behind a click or a login are not measured. Some forms of proof are missed, such as "9 out of 10 customers".
