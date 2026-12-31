# Constructs that are converted

Printed by `node doc-normalise.mjs constructs` from the tables the converters read. A document with
any other construct is left whole, and the plan names it and its line.

## restructuredtext

| Id | Construct |
|---|---|
| section | Section title with an underline, or an overline and underline, to a `#` heading |
| paragraph | Paragraph |
| metadata | Field list of one-line values at the top of the file, to front matter |
| comment | Comment, to an HTML comment |
| block-quote | Indented paragraphs with one margin, to a `>` quote |
| separator | Empty comment `..` before a quote, which keeps it apart from the block above |
| transition | Line of four or more marks between blank lines, to a line across the page |
| bullet-list | Flat bullet list (`-`, `*`, `+`) |
| numbered-list | Flat list numbered with digits and a period |
| task-item | List item that starts with `[ ]` or `[x]` |
| literal-block | Literal block after `::`, to a fenced block |
| code-directive | `.. code-block::`, `.. code::`, `.. sourcecode::` with no option, to a fenced block |
| image | `.. image::` with no option but `:alt:`, to an image |
| list-table | `.. list-table::` with `:header-rows: 1` alone and one line for each cell, to a table |
| inline-literal | Inline literal in two backticks, to inline code |
| external-link | External link written `` `text <address>`_ ``, to a link |
| emphasis | Emphasis and strong emphasis |

## asciidoc

| Id | Construct |
|---|---|
| title | Titles `=` to `======` |
| bullet-list | Flat bullet list with `*` or `-` |
| numbered-list | Flat list numbered with digits and a period |
| source-block | `[source,language]` and a `----` block, to a fenced block |
| listing-block | `----` block, to a fenced block |
| image | Block image `image::path[text]` |
| paragraph | Paragraph |
| inline-code | Inline code in backticks |
| link | Link `link:path[text]` or `https://address[text]` |
| strong | Strong `*text*` |
| emphasis | Emphasis `_text_` |

## org

| Id | Construct |
|---|---|
| title | `#+TITLE:` to a first heading |
| headline | Headlines `*` to `******` with no tag or keyword |
| bullet-list | Flat bullet list with `-` or `+` |
| numbered-list | Flat list numbered with digits and a period |
| source-block | `#+BEGIN_SRC` block with no header argument, to a fenced block |
| paragraph | Paragraph |
| link | Link `[[address][text]]` |
| code | Code `=text=` and `~text~` |
| bold | Bold `*text*` |
| italic | Italic `/text/` |

## mediawiki

| Id | Construct |
|---|---|
| heading | Headings `=` to `======` |
| bullet-list | Flat bullet list with `*` |
| code-block | `<syntaxhighlight>` and `<pre>` blocks on their own lines, to a fenced block |
| paragraph | Paragraph |
| external-link | External link `[https://address text]` |
| bold | Bold `'''text'''` |
| italic | Italic `''text''` |

## html

| Id | Construct |
|---|---|
| wrapper | `<!doctype>`, `<html>`, `<head>` with `<meta charset>`, `<body>` |
| heading | `<h1>` to `<h6>` |
| paragraph | `<p>` |
| bullet-list | Flat `<ul>` with `<li>` |
| preformatted | `<pre>`, with or without `<code>`, to a fenced block |
| strong | `<strong>` and `<b>` |
| emphasis | `<em>` and `<i>` |
| code | `<code>` |
| link | `<a href>` with no other attribute |
| image | `<img src alt>` |
