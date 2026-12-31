# reStructuredText constructs that are converted

Printed by `node doc-normalise.mjs constructs` from the converter's table. A document with any
other construct is left whole, and the plan names the construct and its line.

| Id | Construct |
|---|---|
| section | Section title with an underline, or an overline and underline, to a `#` heading |
| paragraph | Paragraph |
| bullet-list | Flat bullet list (`-`, `*`, `+`) |
| numbered-list | Flat list numbered with digits and a period |
| literal-block | Literal block after `::`, to a fenced block |
| code-directive | `.. code-block::`, `.. code::`, `.. sourcecode::` with no option, to a fenced block |
| image | `.. image::` with no option but `:alt:`, to an image |
| emphasis | Emphasis and strong emphasis |
| inline-literal | Inline literal in two backticks, to inline code |
| external-link | External link written `` `text <address>`_ ``, to a link |
