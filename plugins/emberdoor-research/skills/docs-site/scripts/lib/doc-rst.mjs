/**
 * reStructuredText to Markdown (ROADMAP M137, REQ-ADOPT-015). The converter takes a construct only
 * through its row of RST_CONSTRUCTS: the row is what the reference page prints, what the tests pin
 * and what the parser reads, so that a construct with no row is left whole. Pure; no I/O.
 */
import { fenced, inline, outside, wordsIn } from './doc-shared.mjs';

export const RST_CONSTRUCTS = Object.freeze([
  { id: 'section', what: 'Section title with an underline, or an overline and underline, to a `#` heading', adornment: /^([!-/:-@[-`{-~])\1*\s*$/ },
  { id: 'paragraph', what: 'Paragraph', paragraph: true },
  { id: 'bullet-list', what: 'Flat bullet list (`-`, `*`, `+`)', marker: /^([-*+])( +)(\S.*)$/ },
  { id: 'numbered-list', what: 'Flat list numbered with digits and a period', marker: /^(\d+\.)( +)(\S.*)$/ },
  { id: 'literal-block', what: 'Literal block after `::`, to a fenced block', introducer: '::' },
  { id: 'code-directive', what: '`.. code-block::`, `.. code::`, `.. sourcecode::` with no option, to a fenced block', directives: ['code-block', 'code', 'sourcecode'] },
  { id: 'image', what: '`.. image::` with no option but `:alt:`, to an image', directives: ['image'] },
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
    let alt = '';
    let at = i + 1;
    for (; at < lines.length && indentOf(lines[at]) > 0 && lines[at].trim(); at += 1) {
      alt = /^\s+:alt: ([^[\]]*)$/.exec(lines[at])?.[1] ?? outside(`an option of \`.. ${name}::\``, at);
      consumed.push({ line: at + 1, words: ['alt'] });
    }
    out.push(`![${alt}](${arg})`, '');
    return at;
  }

  function list(lines, i, out) {
    let at = i;
    while (at < lines.length) {
      const item = itemOf(lines[at]);
      if (!item) break;
      const margin = item[1].length + item[2].length;
      out.push(`${item[1]} ${inline(item[3], at, inlines)}`);
      for (at += 1; at < lines.length && lines[at].trim() && indentOf(lines[at]) > 0; at += 1) {
        if (indentOf(lines[at]) !== margin || itemOf(lines[at].trim())) outside('a nested list or a block inside a list item', at);
        out.push(`${' '.repeat(margin)}${inline(lines[at].trim(), at, inlines)}`);
      }
      let next = at;
      while (next < lines.length && lines[next].trim() === '') next += 1;
      if (next < lines.length && indentOf(lines[next]) > 0) outside('a nested list or a block inside a list item', next);
      if (!itemOf(lines[next])) break;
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
      else if (adorned(line) && line.trim().length > 3) outside('a transition or a table', i);
      else if (indentOf(line) > 0) outside('a block quote or a nested list', i);
      else if (adorned(next) && !adorned(line) && next.trimEnd().length >= line.trimEnd().length) { heading(next[0], '', line, i); i += 2; }
      else if (/^\.\.(\s|$)/.test(line)) i = directive(lines, i, out, consumed);
      else if (/^:[^:]+:(\s|$)/.test(line)) outside('a field list', i);
      else if (itemOf(line)) i = list(lines, i, out);
      else i = paragraph(lines, i, out);
    }
    while (out.at(-1) === '') out.pop();
    return { text: out.length ? `${out.join('\n')}\n` : '', consumed };
  };
}
