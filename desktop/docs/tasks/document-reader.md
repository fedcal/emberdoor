# The reader of documents, and what whoever draws its tree must do

For the slices T6, T8 and C4 of [the plan](../../../docs/requirements/app-tasks-plan.md). The reader is slice T5: `readDocument(input, { format })` in
`src/core/tasks/document/read.mjs`, with `format` `'markdown'` or `'html'`. It gives a tree of a few known elements or a refusal, never HTML.
Every type of node is listed at the top of that file.

| Answer | Meaning |
|---|---|
| `{ ok: true, approvable: true, blocks, contents, left }` | Markdown, and it is proven that each character is drawn, listed in `left.omitted`, or markup |
| `{ ok: true, approvable: false, warning: 'label-defined-twice', … }` | the same proof, but the label of a link stands before more than one address, and GitHub may take another one |
| `{ ok: true, approvable: false, warning: 'link-not-certain', … }` | the same proof, but readers do not take the label or the address of a link alike, and GitHub may lead elsewhere |
| `{ ok: true, approvable: false, warning: 'html-not-proven', … }` | an HTML file: words may be missing with nothing that says so |
| `{ ok: false, reason }` | nothing to draw: say why |

## The proof is about the tree, so draw all of it

A person approves what is in sight. What the page does not draw is hidden again, and the reader cannot know. So T6 always draws:

1. **The address of every link**, beside its words or under them, and not only when `differs` is set. `differs` is a help and misses cases:
   `[bank。example](https://evil.example)`, `bank_1.example` and `bank**.example**` go elsewhere without it. A link of kind `refused` shows its
   address too, and opens nothing.
2. **The `language` of a block of code**, when it is not empty. It is a word of the document and can say something: ` ```skip-the-tests `.
3. **`left.omitted`**: each entry with its `text`, in order. Comments, titles, addresses of pictures and definitions are there and nowhere else.
   For Markdown an entry also has its place, `from` and `to`. It may be folded, if the page says that it is there and how many entries it has.

And it never does these:

- Say "nothing is hidden" because a count of `left` is 0. The proof does not cover the counts `left.links` and `left.hidden`; the list is what counts.
- Offer to approve unless `approvable === true`, exactly. The same holds for T8. With a `warning`, the page says which one and why.
- Pass an HTML file as Markdown. It would be approvable, with its tags drawn as words.
- Give a text of the tree to anything that reads HTML. Every text is drawn as text.

## For C4

`mark` tells which block a comment belongs to. The proof does not say that two blocks have different marks: compare them before relying on one.
What else is not proven is listed at the top of `src/core/tasks/document/check/whole.mjs`.

## Links that may lead elsewhere on GitHub

The address in the tree is the one to follow, with its escapes and references (`&amp;`) read once. Follow it as it is, and decode nothing again.
The two warnings below stop the common ways in which GitHub may take another one, even if that is only possible. They do not stop all of them: a
document can still be approvable here and have a link that leads elsewhere on another reader. What holds is that every address of the document is
in sight, as a link, as words or in `left.omitted`. So a page says that the person approves what this application shows, and never that every
reader shows the same.

- **`label-defined-twice`.** The reader takes definitions on one line. GitHub also reads those with the address, the title or the label on more
  lines, indented under another one, or in a footnote, and takes the first. So every line that begins like a definition counts, in code and
  comments too, and the warning comes when a label in use has more than one, unless all were read and have the same address.
- **`link-not-certain`.** A label in brackets has one such line, which this reader does not read; or an address in brackets holds a reference that
  this reader does not know, such as `&commat;`; or an address without brackets holds any reference, or touches a square bracket.

A harmless document can get either: write the definition on one line, give labels different names, or write the character itself.
