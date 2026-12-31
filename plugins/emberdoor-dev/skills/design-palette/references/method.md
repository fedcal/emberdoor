# How a palette is found, and what the numbers do not say

## The method

1. The seed is read and converted to OKLCH: lightness, chroma, hue. The conversions are those of
   [CSS Color 4](https://www.w3.org/TR/css-color-4/) and are tested against the pairs published in
   [the post that defined OKLab](https://bottosson.github.io/posts/oklab/).
2. Scales share one lightness ladder. The step number says how dark a colour is: `--brand-500` and
   `--danger-500` have the same lightness. A step such as `--brand-540` exists only when a requirement
   needs it.
3. A colour the screen cannot show keeps its hue and lightness and loses chroma.
4. Each role is searched for, not assigned: the step nearest to the preferred one that meets its
   contrast on every surface where it may stand. The fills of the message states are searched for
   together, because each one's distance depends on the others.
5. The result goes through `check-palette.mjs`, the same program you run in CI.

## The requirements each role must meet

| Role | Against | light, dark | hc, hc-dark | Rule |
|---|---|---|---|---|
| text, muted, subtle, link, state text | every surface; state text also on its own tint | 4.5:1 | 7:1 | SC 1.4.3 (AA); SC 1.4.6 (AAA) |
| text on a solid fill | that fill, with hover and active | 4.5:1 | 7:1 | the same |
| solid fill, strong border, focus ring, selected border | every surface | 3:1 | 4.5:1 | SC 1.4.11 (AA); 4.5 is Emberdoor's choice |
| disabled text, dividers | — | reported | reported | inactive controls and decoration are exempt |

## Separation

Each pair of state fills is compared four times: typical vision, and simulated protan, deutan and
tritan vision. The distance is Euclidean in OKLab.

**The limit of 0.08 is Emberdoor's default. No standard sets one.** It was chosen from measurement:
common pairs of red and green at a similar lightness come out near 0.05 for simulated deutan vision,
and sets made to be told apart stay above 0.085. Raise it with `"separation": { "min": ... }`. A lower limit is used
only with `"loweredBy": { "person", "date", "reason" }` next to it, and every run prints that decision;
without it the separation is not measured and the run exits 2.

What separates two states for someone who does not see the difference between red and green is
**lightness**. That is why the generated success and error rarely have the same step.

The text colours of the states are not compared. At 4.5:1 on white they share a narrow band of
lightness, so they come close to each other in any palette. Text relies on its word.

## Limits

- The simulation is a model. For protan and deutan vision: Machado, Oliveira and Fernandes, "A Physiologically-based Model for
  Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 2009, pp. 1291-1298
  ([matrices](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html)), at full
  severity. Most people with a deficiency have a milder form.
- Emberdoor applies the matrices to linear RGB. The authors' page does not say which encoding they used,
  and an [independent review](https://daltonlens.org/opensource-cvd-simulation/) (read 2026-12-17)
  thinks they skipped the sRGB decoding, which matters mostly for very dark and very light colours.
  The same review advises the model for milder forms rather than full dichromacy, which is what
  severity 1.0 asks of it.
- For tritan vision: Brettel, Viénot and Mollon, "Computerized simulation of color appearance for
  dichromats", JOSA A 14(10), 1997, which was made for it. The numbers are those of
  [libDaltonLens](https://github.com/DaltonLens/libDaltonLens) (public domain, read 2026-12-31), and a test
  reproduces that project's reference pictures: 729 colours, each within one step of 255. That shows
  that the method is applied as published, not that it is what a tritan observer sees.
- A model does not replace a test with people.
- The hue windows that make a colour "a red" or "an amber" are a convention written into the script.
- Understanding SC 1.4.1 (read 2026-12-17) accepts a 3:1 difference in luminance between two colours as a
  second distinction for colour-coded content in general, not only links, but asks for another indicator whenever a person must recognise a particular colour,
  such as green for valid and red for invalid. States are that case, so the cue is always required.
- On white, an amber fill at 3:1 is darker than a warning sign. A brighter amber needs a border at
  3:1 and is then the border's job.

Sources read on 2026-12-17.
