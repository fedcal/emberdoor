/**
 * reStructuredText to Markdown (ROADMAP M137, REQ-ADOPT-015). The converter takes a construct only
 * through its row of RST_CONSTRUCTS: the row is what the reference page prints, what the tests pin
 * and what the parser reads, so that a construct with no row is left whole. Pure; no I/O.
 */
import { nextNumber, fenced, inline as running, outside, wordsIn } from './doc-shared.mjs';

/** As for every format, but a bracket is text in both unless a link, a note or a citation can start with it. */
const MARKS = /`|<(?![\s=\d])|\](?=[[(:_])|\[\^|\||\\|\*|~~|&#?\w+;|__|\{[A-Za-z][\w-]*\}|(?<=[\p{L}\p{N}])_(?![\p{L}\p{N}_])/u;
const inline = (text, i, rules) => running(text, i, rules, [], MARKS);

export const RST_CONSTRUCTS = Object.freeze([
  { id: 'section', what: 'Section title with an underline, or an overline and underline, to a `#` heading', adornment: /^([!-/:-@[-`{-~])\1*\s*$/ },
  { id: 'paragraph', what: 'Paragraph', paragraph: true },
  { id: 'metadata', what: 'Field list of one-line values at the top of the file, to front matter', field: /^:([A-Za-z][\w-]*):(?: (\S.*))?$/ },
  { id: 'comment', what: 'Comment, to an HTML comment', comment: /^\.\. (?![\w-]+::|_|\[|\|)(\S.*)$/ },
  { id: 'block-quote', what: 'Indented paragraphs with one margin, to a `>` quote', quote: true },
  { id: 'separator', what: 'Empty comment `..` before a quote, which keeps it apart from the block above', separator: /^\.\.\s*$/ },
  { id: 'transition', what: 'Line of four or more marks between blank lines, to a line across the page', transition: true },
  { id: 'bullet-list', what: 'Flat bullet list (`-`, `*`, `+`)', marker: /^([-*+])( +)(\S.*)$/ },
  { id: 'numbered-list', what: 'Flat list numbered with digits and a period', marker: /^(\d+\.)( +)(\S.*)$/ },
  { id: 'task-item', what: 'List item that starts with `[ ]` or `[x]`', task: /^(\[[ xX]\] )(.*)$/ },
  { id: 'literal-block', what: 'Literal block after `::`, to a fenced block', introducer: '::' },
  { id: 'code-directive', what: '`.. code-block::`, `.. code::`, `.. sourcecode::` with no option, to a fenced block', directives: ['code-block', 'code', 'sourcecode'] },
  { id: 'image', what: '`.. image::` with no option but `:alt:`, to an image', directives: ['image'] },
  { id: 'list-table', what: '`.. list-table::` with `:header-rows: 1` alone and one line for each cell, to a table', directives: ['list-table'] },
  { id: 'inline-literal', what: 'Inline literal in two backticks, to inline code', inline: /``([^`]+)``/g, write: (_, code) => `\`${code}\`` },
  { id: 'external-link', what: 'External link written `` `text <address>`_ ``, to a link', inline: /(?<![`\w])`([^`<>]+?) <([^\s<>`]+)>`__?(?!\w)/g, write: (_, label, url) => `[${label}](${url})`, link: { label: 1, target: 2 } },
  { id: 'emphasis', what: 'Emphasis and strong emphasis', inline: /(?<![\w*])(\*\*?)(?=[^\s*])([^*]*[^\s*])\1(?![\w*])/g, write: (m) => m },
]);

export const indentOf = (line) => line.length - line.trimStart().length;

/** The indented block that starts at `from`, after blank lines: `{ body, next, at }`, body dedented. */
export function indented(lines, from) {
  let at = from;
  while (at < lines.length && lines[at].trim() === '') at += 1;
  let end = at;
  while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > 0)) end += 1;
  let last = end;
  while (last > at && lines[last - 1].trim() === '') last -= 1;
  const block = lines.slice(at, last);
  const margin = Math.min(...block.filter((l) => l.trim()).map(indentOf));
  return { body: block.map((l) => l.slice(margin)), next: end, at };
}

/** The converter that a table of constructs gives: `(source) => { text, consumed }`; throws Outside. */
export function rstConverter(table = RST_CONSTRUCTS) {
  const row = (id) => table.find((c) => c.id === id);
  const inlines = table.filter((c) => c.inline);
  const lists = table.filter((c) => c.marker);
  const section = row('section');
  const adorned = (line) => section?.adornment.test(line) ?? false;
  const itemOf = (line) => lists.map((c) => c.marker.exec(line ?? '')).find(Boolean);

  /** A line with an underline is a title, also when it starts with a number after a list. */
  const titled = (lines, i) => Boolean(lines[i]?.trim()) && !adorned(lines[i]) && adorned(lines[i + 1] ?? '') && lines[i + 1].trimEnd().length >= lines[i].trimEnd().length;

  function directive(lines, i, out, consumed) {
    const [, name, arg] = /^\.\. ([a-z-]+)::\s*(.*)$/.exec(lines[i]) ?? outside('a comment, a target or another `..` block', i);
    const taken = table.find((c) => c.directives?.includes(name)) ?? outside(`directive \`.. ${name}::\``, i);
    consumed.push({ line: i + 1, words: wordsIn(name) });
    if (taken.id === 'code-directive') {
      if (!/^[\w+-]*$/.test(arg)) outside(`the argument of \`.. ${name}::\``, i);
      const block = indented(lines, i + 1);
      if (!block.body.length || /^:[\w-]+:/.test(block.body[0])) outside(`\`.. ${name}::\` with an option or no body`, i);
      out.push(...fenced(block.body, arg), '');
      return block.next;
    }
    if (taken.id === 'list-table') return listTable(lines, i, arg, out, consumed);
    let alt = '';
    let at = i + 1;
    for (; at < lines.length && indentOf(lines[at]) > 0 && lines[at].trim(); at += 1) {
      alt = /^\s+:alt: ([^[\]]*)$/.exec(lines[at])?.[1] ?? outside(`an option of \`.. ${name}::\``, at);
      consumed.push({ line: at + 1, words: ['alt'] });
    }
    out.push(`![${alt}](${arg})`, '');
    return at;
  }

  /** The field list at the top: values stay as they are, because front matter is not running text. */
  function metadata(lines, i, out) {
    const field = row('metadata')?.field ?? outside('a field list', i);
    const found = [];
    let at = i;
    for (; at < lines.length && lines[at].trim(); at += 1) {
      const m = field.exec(lines[at].trimEnd()) ?? outside('a field list with a value of more than one line', at);
      found.push(m[2] === undefined ? `${m[1]}:` : `${m[1]}: ${m[2]}`);
    }
    out.push('---', ...found, '---', '');
    return at;
  }

  function comment(lines, i, out) {
    const first = row('comment').comment.exec(lines[i])[1];
    let end = i + 1;
    while (end < lines.length && lines[end].trim() && indentOf(lines[end]) > 0) end += 1;
    const body = [first, ...lines.slice(i + 1, end).map((l) => l.trim())].map((l) => l.trimEnd());
    if (body.some((l) => /--|[<>]/.test(l)) || (lines[end]?.trim() ?? '') || indentOf(lines.slice(end).find((l) => l.trim()) ?? '') > 0) outside('a comment that an HTML comment cannot hold', i);
    out.push(`<!-- ${body.join('\n')} -->`, '');
    return end;
  }

  function quote(lines, i, out) {
    if (!row('block-quote')) outside('a block quote or a nested list', i);
    const { body, next } = indented(lines, i);
    body.forEach((line, k) => {
      if (indentOf(line) > 0 || itemOf(line) || /^(\.\.|[>|:=#]|\+[-=]|--|::$)/.test(line) || line.endsWith('::') || adorned(line)) outside('a block quote that holds more than paragraphs', i + k);
      out.push(line ? `> ${inline(line.trimEnd(), i + k, inlines)}` : '>');
    });
    out.push('');
    return next;
  }

  function listTable(lines, i, title, out, consumed) {
    const { body, next, at } = indented(lines, i + 1);
    if (title || at !== i + 1 || body[0]?.trimEnd() !== ':header-rows: 1' || body[1]?.trim()) outside('`.. list-table::` with a title or other options than `:header-rows: 1`', i);
    consumed.push({ line: i + 2, words: ['header', 'rows', '1'] });
    const rows = [];
    body.slice(2).forEach((line, k) => {
      const cell = /^([* ]) -(?: (\S.*))?$/.exec(line.trimEnd());
      if (!cell || (cell[1] === ' ' && !rows.length)) outside('a cell of `.. list-table::` that is not one line', at + 2 + k);
      if (cell[1] === '*') rows.push([]);
      rows.at(-1).push(inline(cell[2] ?? '', at + 2 + k, inlines));
    });
    if (!rows.length || rows.some((r) => r.length !== rows[0].length || r.some((c) => c.includes('|')))) outside('`.. list-table::` with rows of different lengths, or a bar in a cell', i);
    const row = (r) => `|${r.map((c) => ` ${c ? `${c} ` : ''}|`).join('')}`;
    out.push(row(rows[0]), `|${'---|'.repeat(rows[0].length)}`, ...rows.slice(1).map(row), '');
    return next;
  }

  function list(lines, i, out) {
    let at = i;
    let number = null;
    while (at < lines.length) {
      const item = itemOf(lines[at]);
      if (!item) break;
      number = nextNumber(number, item[1], at);
      const margin = item[1].length + item[2].length;
      if (!row('task-item') && /^\[[ xX]\] /.test(item[3])) outside('a list item with a box', at);
      const [, task, words] = row('task-item')?.task.exec(item[3]) ?? [null, '', item[3]];
      out.push(`${item[1]} ${task}${inline(words, at, inlines)}`);
      for (at += 1; at < lines.length && lines[at].trim() && indentOf(lines[at]) > 0; at += 1) {
        if (indentOf(lines[at]) !== margin || itemOf(lines[at].trim())) outside('a nested list or a block inside a list item', at);
        out.push(`${' '.repeat(margin)}${inline(lines[at].trim(), at, inlines)}`);
      }
      if (number !== null && lines[at]?.trim() && Number.parseInt(itemOf(lines[at])?.[1], 10) !== number + 1) outside('a numbered list with other text right under it', at);
      let next = at;
      while (next < lines.length && lines[next].trim() === '') next += 1;
      if (next < lines.length && indentOf(lines[next]) > 0) outside('a nested list or a block inside a list item', next);
      if (!itemOf(lines[next]) || titled(lines, next)) break;
      if (next > at) out.push('');
      at = next;
    }
    out.push('');
    return at;
  }

  function paragraph(lines, i, out) {
    if (!row('paragraph')) outside('a paragraph', i);
    let at = i;
    while (at < lines.length && lines[at].trim() && indentOf(lines[at]) === 0) at += 1;
    if (at < lines.length && lines[at].trim()) outside('an indented line inside a paragraph (a definition list)', at);
    const body = lines.slice(i, at);
    const mark = row('literal-block')?.introducer;
    const literal = mark !== undefined && body.at(-1).trimEnd().endsWith(mark);
    if (literal) {
      const tail = body.at(-1).trimEnd().slice(0, -mark.length);
      body[body.length - 1] = tail === '' ? '' : /\s$/.test(tail) ? tail.trimEnd() : `${tail}:`;
    }
    body.forEach((line, k) => {
      if (!line) return;
      if (/^(\(?[A-Za-z0-9#]{1,3}\)|[A-Za-z#]\.|\d+\.)\s/.test(line)) outside('a list numbered in another way than digits and a period', i + k);
      if (/^([#>=|]|~~~|\+[-=]|[=-]{2,})/.test(line)) outside('a line that starts like a table, a quote or a heading', i + k);
      out.push(inline(line.trimEnd(), i + k, inlines));
    });
    if (body.some(Boolean)) out.push('');
    if (!literal) return at;
    const block = indented(lines, at);
    if (!block.body.length || block.at === at) outside('`::` with no indented block after a blank line', at - 1);
    out.push(...fenced(block.body, ''), '');
    return block.next;
  }

  return (source) => {
    const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
    const tab = lines.findIndex((l) => l.includes('\t'));
    if (tab >= 0) outside('a tab', tab);
    const out = [];
    const consumed = [];
    const styles = [];
    const heading = (char, over, title, i) => {
      const key = `${char}${over}`;
      if (!styles.includes(key)) styles.push(key);
      if (styles.indexOf(key) > 5) outside('a seventh level of title', i);
      out.push(`${'#'.repeat(styles.indexOf(key) + 1)} ${inline(title.trim(), i, inlines)}`, '');
    };
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const next = lines[i + 1] ?? '';
      if (line.trim() === '') i += 1;
      else if (adorned(line) && line.trim().length > 2 && next.trim() && lines[i + 2]?.trimEnd() === line.trimEnd()) { heading(line[0], 'over', next, i + 1); i += 3; }
      else if (adorned(line) && line.trim().length > 3 && !next.trim() && !(lines[i - 1] ?? '').trim() && out.length && row('transition')) { out.push('---', ''); i += 1; }
      else if (adorned(line) && line.trim().length > 3) outside('a transition or a table', i);
      else if (indentOf(line) > 0) i = quote(lines, i, out);
      else if (titled(lines, i)) { heading(next[0], '', line, i); i += 2; }
      else if (row('separator')?.separator.test(line) && !next.trim() && indentOf(lines.slice(i + 1).find((l) => l.trim()) ?? '') > 0) i += 1;
      else if (row('comment')?.comment.test(line)) i = comment(lines, i, out);
      else if (/^\.\.(\s|$)/.test(line)) i = directive(lines, i, out, consumed);
      else if (/^:[^:]+:(\s|$)/.test(line)) i = out.length ? outside('a field list', i) : metadata(lines, i, out);
      else if (itemOf(line)) i = list(lines, i, out);
      else i = paragraph(lines, i, out);
    }
    while (out.at(-1) === '') out.pop();
    return { text: out.length ? `${out.join('\n')}\n` : '', consumed };
  };
}
