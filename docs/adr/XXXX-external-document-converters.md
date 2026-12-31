# XXXX. Allow pandoc, and no other external converter, for documents Emberdoor cannot convert

<!-- adr.v1: number + title. The integrator gives the number. -->

- **Status:** proposed
- **Date:** 2026-12-31
- **Deciders:** maintainer
- **Decision class:** two-way door (one name in a list, and a setting that is off)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the first report of a real conversion, or a security notice for pandoc

## Context

<!-- adr.v1: context -->

Emberdoor converts documents to Markdown with its own code and leaves a document whole when it holds a construct outside
the published lists. REQ-ADOPT-022 asks for help with those documents: an external converter, only when the project
turned it on, never installed by Emberdoor, and with the same measure of the content. The documents come from the
project, so they are not trusted.

This record was drafted by the agent that wrote the code, from the pages listed under Sources, read on 2026-12-31. No
converter was installed or run. `tech-scout` has not reviewed it, and neither has `licence-analyst`.

## Decision drivers

<!-- adr.v1: drivers -->

The weights are the author's assumption; no one has confirmed them. They add up to 100.

| Driver | Measure | ISO/IEC 25010:2023 | Weight |
|---|---|---|---|
| A document cannot reach other files or the network | documented isolation that covers includes and embedded content | Security | 40 |
| It reads the formats Emberdoor can measure | of reStructuredText, AsciiDoc, HTML, Org and MediaWiki, how many | Functional suitability | 35 |
| No program is added to Emberdoor | started as a separate program, not shipped and not a dependency | Maintainability | 15 |
| It is maintained | a dated release in the last year | Reliability | 10 |

Performance efficiency, compatibility, interaction capability, flexibility and safety were considered and weigh 0 here.

## Options

<!-- adr.v1: options -->

Scores go from 0 to 5; the total is the sum of score times weight.

| Option | What the source says | Security | Formats | Upkeep | Maintained | Total |
|---|---|---|---|---|---|---|
| A. None: a person converts what is left | nothing to isolate | 5 | 0 | 5 | 5 | 325 |
| B. pandoc | reads all five formats; `--sandbox` limits reading to the files named on the command line [1]; 3.15 is of 17 December 2026 [2]; GPL, version 2 or later [3] | 4 | 5 | 4 | 5 | 445 |
| C. MarkItDown | reads HTML and office files, none of the other four; works "with the privileges of the current process"; needs Python 3.10 or later; MIT [4] | 1 | 1 | 3 | not found on the page read: 0 | 120 |
| D. downdoc | AsciiDoc only, and "does not support the full AsciiDoc syntax"; needs Node.js 16.17 or later; MIT [5] | not stated: 0 | 1 | 4 | not found on the page read: 0 | 95 |

**Sensitivity.** With pandoc's security score lowered to 1, A and B are at 325 each. The decision rests on the sandbox.

## Decision

<!-- adr.v1: decision -->

Option B. `research.documents.converter` accepts one value, `"pandoc"`, and is absent by default.

- pandoc gets the document on its standard input, with `--sandbox`, in an empty folder, with 60 seconds and 512 MB. Its
  manual advises a time limit and shows the memory setting [1].
- No filter, no custom writer and no PDF engine is used: the manual says that `--sandbox` does not cover filters and PDF [1].
- Its output is measured like every conversion. One word, link, code block or table cell missing or new, and it is dropped.
- With the setting on and pandoc missing, the command exits 2 and names it. Nothing is installed.

## Consequences

<!-- adr.v1: consequences -->

- **Positive:** a document with nested lists, for example, can be converted without a person rewriting it.
- **Negative:** we accept security at a lower level (a large program reads untrusted text) in exchange for functional
  suitability at a higher one. The strict measure may discard many outputs of pandoc. How many was not measured.
- **Risks:** pandoc without the sandbox can read local files or call an address through an include or an `iframe`
  (CVE-2025-51591, as the manual reports [1]). Signal: `doc-assist.test.mjs` fails when `--sandbox` is not passed.
  A pandoc too old to know the option ends with an error, and the document stays whole.

**The strongest argument against this decision.** Option A costs nothing and cannot be attacked, and nobody has yet
counted how many real documents pass the measure after pandoc. If few do, the setting is weight without use.

## Fitness function

```bash
node --test plugins/emberdoor-research/test/doc-assist.test.mjs
```

It fails when a converter starts without the setting, when a name outside this record is accepted, when the sandbox is not
asked for, or when an output that lost something is kept. It uses a stand-in program and not the real pandoc.

## Sources

Read on 2026-12-31.

1. Pandoc User's Guide, options and "A note on security": <https://pandoc.org/MANUAL.html>
2. Releases of pandoc: <https://github.com/jgm/pandoc/releases>
3. Copyright notice of pandoc: <https://github.com/jgm/pandoc/blob/main/COPYRIGHT>
4. MarkItDown, README: <https://github.com/microsoft/markitdown>
5. downdoc, README: <https://github.com/opendevise/downdoc>
