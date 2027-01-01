---
title: Choose and check a palette
description: Turn one brand colour into a measured palette, choose among options, and check that alerts stay readable and distinct for people who see colour differently.
sidebar:
  order: 3
last_reviewed: "2026-12-31"
---

Use this page when a product has a brand or logo colour and needs the rest: surfaces, text, buttons and
the colours of every alert, in light, dark and high contrast. Use the second half when the palette
already exists and you want to know whether it works.

Prerequisites: the `emberdoor-dev` plugin, and Node.js 22 or later. Nothing is installed and nothing is
sent over the network.

## Make a palette

```text title="Claude Code prompt"
/emberdoor-dev:design-palette --seed '#ffe600'
```

The skill runs a script and shows up to three options. This is part of the real output for a yellow brand:

```text
separated
  fills [light]: success #006f61  warning #bf8000  error #be270c  information #3993e6  neutral #908f87
  closest states: error and neutral, 0.089 (protan vision, hc theme; the limit is 0.08)
  NOTE  the brand action colour is close to "warning" (0.064): a main button will look like that state, …

  ADAPTED  [light] --color-action-primary: #ffe600 reaches 1.18:1 against the surfaces, needs 3:1;
           nearest step that passes #a09000 (distance 0.275)
```

Read it in this order:

1. **`ADAPTED`**: your yellow stays in the palette as `--brand-seed`, unchanged. It cannot be a button on
   white, so the button uses another token, and the line says how far that token is from yours.
2. **`NOTE`**: a yellow button looks like a warning. The palette cannot solve that. Give the button a
   label and keep warnings for messages.
3. **closest states**: the two alerts most easily confused, and by whom.

| Option | Choose it when |
|---|---|
| `conventional` | people should recognise the colours at once; this fits most products |
| `harmonised` | the page is led by the brand and shows few alerts |
| `separated` | alerts are read at a glance, side by side, such as on a dashboard |

Nothing is written until you choose. Then the skill writes three files:

| File | For |
|---|---|
| `palette.css` | CSS custom properties for each theme, with the system preferences for dark and for more contrast |
| `palette.tokens.json` | the same values for mobile apps, design tools or a build, in the Design Tokens Community Group format, which is not a W3C standard |
| `tokens.manifest.json` | what the two checkers read |

Is a state colour already decided? Pass it and the others are placed around it: `--state error=#b3261e`.

## Check a palette you already have

The checker works on any palette. A product with no CSS lists its values in the manifest:

```json title="tokens.manifest.json"
{
  "tokens": { "light": { "page": "#ffffff", "ink": "#1b1b1f", "ok": "#3f8f3c", "error": "#c14b42" } },
  "pairs": [{ "foreground": "ink", "background": "page" }],
  "states": {
    "success": { "solid": "ok", "cue": { "icon": "check", "label": "Saved" } },
    "error": { "solid": "error" }
  }
}
```

Ask Claude to check it with `/emberdoor-dev:design-palette --check`, or run `check-palette.mjs` from the
skill's `scripts` folder with `--manifest tokens.manifest.json`. The first two lines for that file:

```text
TOO CLOSE  [light] success and error, simulated deutan vision: 0.004 is below 0.08
COLOUR ALONE  error has no cue besides its colour  [WCAG 2.2 SC 1.4.1 Use of Color (A)]
```

That green and that red are easy to tell apart for most people, and almost the same colour for a person
with deuteranopia. Change the lightness of one of them, and give the error an icon and a word.

| Exit code | Meaning |
|---|---|
| 0 | everything was measured and passes |
| 1 | at least one finding |
| 2 | no finding, but something could not be measured; treat it as a failure in CI |

## Find the colours a product already uses

Ask Claude for the colours in your code, or run `extract-colours.mjs` from the skill's `scripts` folder on a
folder. It lists each colour with its places and groups those that are almost the same.

It exits with 0 only when it read whole every file that can draw. That holds for stylesheets, JSON and token
files, a theme written as plain data, and HTML or SVG with no program in them. In any other script, component
or template it lists the colours it finds, names the file as `NOT READ` and exits with 2, because a program can
make a colour in ways that no reader covers. Every other source file is named too, whatever stands in it. So
expect 2 on an application, and look at the files it names.

If some folders hold no interface, such as a back end, name them once in the settings of the project:

```json title=".emberdoor/config.json"
{ "architecture": { "foldersWithoutInterface": ["backend", "tools/import"] } }
```

They are left out, and each run lists them as excluded by the project, with the number of files. Paths start
at the root of the project. Wildcards and the whole project are refused.

## Put text on glass

For a translucent, blurred surface use `/emberdoor-dev:apply-visual-style glassmorphism`. Its checker measures
the text over the darkest and the lightest background the surface can meet, and prints the smallest
opacity that passes. The recipe becomes opaque where blur is not supported and for people who ask for less
transparency, more contrast or forced colours. Safari does not report a request for less
transparency, so offer a setting in the product as well.

The paint budget of the same skill covers animation too. In `budget.json` you can limit animations and transitions
that need layout or paint, how many run as the page opens and over how much of the window, endless ones, and what
still moves when reduced motion is asked for. The limits are yours: none is set by default. A canvas, a frame of another site and movement that a script keeps making in the first screen are named as not read, and the run does not pass. Slow movement by a script, or movement that ends as soon as the page has opened, or that starts later or after a click, may be missed. Below the first screen, only
animations, frames, canvases and quick changes of an element's own style are noticed: an animated image, or anything
else that a script moves there, may be missed.

## Limits

- The colour-vision check uses models at full severity: Machado, Oliveira and Fernandes (2009) for protan and
  deutan vision, Brettel, Viénot and Mollon (1997) for tritan vision. It does not replace a test with people.
- The limit of 0.08 is Emberdoor's default, chosen from measurements. No standard sets one, and a project
  can change it in the manifest. A value below 0.08 also needs
  `loweredBy` (person, date, reason), or the check exits 2.
- The checkers read the tokens, not the page. Look at the page to see that the icon is really there.
- The cost of blur on a weak device is not measured.
- Emberdoor does not draw logos. From an SVG logo it makes versions for light, dark and one-colour use.
- The list of colours does not include those inside pictures, except SVG.
