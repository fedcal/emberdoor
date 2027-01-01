/**
 * AsciiDoc, Org, MediaWiki and HTML to Markdown (ROADMAP M138, REQ-ADOPT-021), each through its own
 * table of constructs, which is what the reference page prints and what the parser reads. Anything
 * with no row leaves the document whole. Pure; no I/O.
 */
import { fenced, inline, outside, wordsIn } from './doc-shared.mjs';

const link = (label, url) => `[${label}](${url})`;
const heading = (marks, text) => `${'#'.repeat(marks.length)} ${text}`;
const para = { id: 'paragraph', what: 'Paragraph', paragraph: true };

export const ASCIIDOC_CONSTRUCTS = Object.freeze([
  { id: 'title', what: 'Titles `=` to `======`', line: /^(={1,6}) +(.+)$/, write: (m, text) => heading(m[1], text) },
  { id: 'bullet-list', what: 'Flat bullet list with `*` or `-`', line: /^([*-]) +(.+)$/, write: (m, text) => `- ${text}`, list: true },
  { id: 'numbered-list', what: 'Flat list numbered with digits and a period', line: /^(\d+\.) +(.+)$/, write: (m, text) => `${m[1]} ${text}`, list: true },
  { id: 'source-block', what: '`[source,language]` and a `----` block, to a fenced block', open: /^\[source(?:,([\w+-]*))?\]$/, then: /^----$/, close: /^----$/, drop: ['source'] },
  { id: 'listing-block', what: '`----` block, to a fenced block', open: /^----$/, close: /^----$/ },
  { id: 'image', what: 'Block image `image::path[text]`', line: /^image::([^\s[\]]+)\[([^\]",=]*)\]$/, write: (m) => `![${m[2]}](${m[1]})`, drop: ['image'], link: { label: 2, target: 1 }, raw: true },
  para,
  { id: 'inline-code', what: 'Inline code in backticks', inline: /`([^`]+)`/g, write: (m) => m },
  { id: 'link', what: 'Link `link:path[text]` or `https://address[text]`', inline: /(?:link:|(?=https?:\/\/))([^\s[\]]+)\[([^\]]+)\]/g, write: (m, url, label) => link(label, url), link: { label: 2, target: 1 }, dropIf: 'link:' },
  { id: 'strong', what: 'Strong `*text*`', inline: /(?<![\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, write: (m, t) => `**${t}**` },
  { id: 'emphasis', what: 'Emphasis `_text_`', inline: /(?<![\w_])_(?=[^\s_])([^_]*[^\s_])_(?![\w_])/g, write: (m, t) => `*${t}*` },
]);

export const ORG_CONSTRUCTS = Object.freeze([
  { id: 'title', what: '`#+TITLE:` to a first heading', line: /^#\+TITLE: +(.+)$/i, write: (m, text) => `# ${text}`, drop: ['TITLE'] },
  { id: 'headline', what: 'Headlines `*` to `******` with no tag or keyword', line: /^(\*{1,6}) +(?!(?:TODO|DONE) )(.*[^:\s])$/, write: (m, text) => heading(m[1], text) },
  { id: 'bullet-list', what: 'Flat bullet list with `-` or `+`', line: /^([-+]) +(?!\[[ X-]\])(.+)$/, write: (m, text) => `- ${text}`, list: true },
  { id: 'numbered-list', what: 'Flat list numbered with digits and a period', line: /^(\d+\.) +(.+)$/, write: (m, text) => `${m[1]} ${text}`, list: true },
  { id: 'source-block', what: '`#+BEGIN_SRC` block with no header argument, to a fenced block', open: /^#\+(?:BEGIN_SRC|begin_src)(?: +([\w+-]+))? *$/, close: /^#\+(?:END_SRC|end_src) *$/, drop: ['BEGIN', 'SRC'], dropEnd: ['END', 'SRC'] },
  para,
  { id: 'link', what: 'Link `[[address][text]]`', inline: /\[\[(https?:\/\/[^\s[\]]+|(?:file:)?[^\s[\]*#:]+\.\w+)\]\[([^[\]]+)\]\]/g, write: (m, url, label) => link(label, url.replace(/^file:/, '')), link: { label: 2, target: 1 } },
  { id: 'code', what: 'Code `=text=` and `~text~`', inline: /(?<![\w=~])([=~])(?=\S)([^=~`]*[^\s=~`])\1(?![\w=~])/g, write: (m, c, t) => `\`${t}\`` },
  { id: 'bold', what: 'Bold `*text*`', inline: /(?<![\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, write: (m, t) => `**${t}**` },
  { id: 'italic', what: 'Italic `/text/`', inline: /(?<![\w/:.])\/(?=[^\s/])([^/]*[^\s/])\/(?![\w/])/g, write: (m, t) => `*${t}*` },
]);

export const MEDIAWIKI_CONSTRUCTS = Object.freeze([
  { id: 'heading', what: 'Headings `=` to `======`', line: /^(={1,6}) *([^=]+?) *\1 *$/, write: (m, text) => heading(m[1], text) },
  { id: 'bullet-list', what: 'Flat bullet list with `*`', line: /^(\*) *([^*#:\s].*)$/, write: (m, text) => `- ${text}`, list: true },
  { id: 'code-block', what: '`<syntaxhighlight>` and `<pre>` blocks on their own lines, to a fenced block', open: /^<(?:syntaxhighlight lang="([\w+-]+)"|pre)>$/, close: /^<\/(?:syntaxhighlight|pre)>$/, tags: true },
  para,
  { id: 'external-link', what: 'External link `[https://address text]`', inline: /\[(https?:\/\/[^\s\]]+) +([^\]]+)\]/g, write: (m, url, label) => link(label, url), link: { label: 2, target: 1 } },
  { id: 'bold', what: "Bold `'''text'''`", inline: /'''(?=[^\s'])([^']*(?:'(?!')[^']*)*)'''/g, write: (m, t) => `**${t}**` },
  { id: 'italic', what: "Italic `''text''`", inline: /''(?=[^\s'])([^']*(?:'(?!')[^']*)*)''/g, write: (m, t) => `*${t}*` },
]);

/** What starts a construct of the format that has no row: templates, directives, tables, comments. */
const REJECT = {
  asciidoc: /^(\[(?!\[)|:|\.|\/\/|\||include::|ifn?def::|={4,}$|(NOTE|TIP|IMPORTANT|WARNING|CAUTION):(\s|$))|::(\s|$)/,
  org: /^(#|:|\||\s*-{5,})/,
  mediawiki: /^([#:;|{]|__|----)/,
};

/** Markup of the format that Markdown would show as something else, wherever it stands. */
const ELSEWHERE = {
  asciidoc: /;;(\s|$)|\(\(|^\s*(?:[A-Za-z]|[ivxlIVXL]{2,})[.)]\s|^\s*\d+\)\s|^```| \+$|\+\+|\^\S+\^|~\S+~|'''|^\+$|^--$/,
  org: /(?<![\w+])\+(?=\S)[^+]*[^\s+]\+(?![\w+])|\^\{|_\{/,
  mediawiki: /^--$/,
};

/**
 * AsciiDoc has many more marks than the table: a line is converted only when, the listed constructs
 * taken away, plain words and punctuation are all that is left.
 */
function outsideClosedList(text) {
  const rest = text
    .replace(/(?<!["'])`([^`]+)`(?!["'])/g, (m, code) => (/[{+]|^[*_#^~]|[*_#^~]$/.test(code) ? m : ' '))
    .replace(/(?:link:|(?=https?:\/\/))[^\s[\]]+\[([^\]]+)\]/g, ' $1 ')
    .replace(/https?:\/\/[\w./?=&%~#-]*[\w/]/g, ' ')
    .replace(/(?<![\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, ' $1 ')
    .replace(/(?<![\w_])_(?=[^\s_])([^_]*[^\s_])_(?![\w_])/g, ' $1 ');
  return /[^\p{L}\p{M}\p{N}\s.,:;!?'"()/%&$€£@=\u2019\u201c\u201d\u2013\u2014-]|&#?\w+;/u.test(rest);
}

function markupConverter(format, table) {
  return (source) => {
    const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
    const inlines = table.filter((c) => c.inline);
    const out = [];
    const consumed = [];
    const drop = (i, words) => { if (words?.length) consumed.push({ line: i + 1, words }); };
    const blank = (i) => i === 0 || lines[i - 1].trim() === '';
    const closed = (text, i) => { if (format === 'asciidoc' && outsideClosedList(text)) outside('a mark that is not on the closed list', i); };
    let previous = null;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trimEnd();
      if (ELSEWHERE[format].test(line) && !table.some((c) => c.open?.test(line))) outside('markup that has no row in the table', i);
      if (line === '') { if (out.length && out.at(-1) !== '') out.push(''); previous = null; continue; }
      const block = table.find((c) => c.open?.test(line));
      if (block) {
        const start = block.then ? i + 1 : i;
        if (block.then && !block.then.test(lines[start] ?? '')) outside('a source line with no block after it', i);
        const end = lines.findIndex((l, k) => k > start && block.close.test(l.trimEnd()));
        if (end < 0) outside('a block that is not closed', i);
        const lang = block.open.exec(line)[1] ?? '';
        const body = lines.slice(start + 1, end);
        if (body.some((l) => /^\s*include::/.test(l))) outside('an include inside a block', i);
        // The language is kept on the fence, so it is not consumed.
        drop(i, block.tags ? wordsIn(line.replace(/"[^"]*"/, '')) : block.drop);
        drop(end, block.tags ? wordsIn(lines[end]) : block.dropEnd);
        if (out.length && out.at(-1) !== '') out.push('');
        out.push(...fenced(body, lang), '');
        previous = null;
        i = end;
        continue;
      }
      const row = table.find((c) => c.line?.test(line));
      if (row) {
        const m = row.line.exec(line);
        if (row.list && previous !== 'list' && !blank(i)) outside('a list that starts inside a paragraph', i);
        drop(i, row.drop);
        if (!row.raw) closed(m.at(-1), i);
        out.push(row.write(m, row.raw ? '' : inline(m.at(-1), i, inlines, consumed)));
        previous = row.list ? 'list' : 'line';
        continue;
      }
      if (/^\s/.test(line)) outside('an indented line', i);
      if (REJECT[format].test(line) || !table.some((c) => c.paragraph)) outside('a construct that has no row in the table', i);
      if (previous === 'list') outside('a line that goes on from a list item', i);
      for (const rule of inlines) if (rule.dropIf) for (const m of line.matchAll(rule.inline)) if (m[0].startsWith(rule.dropIf)) drop(i, wordsIn(rule.dropIf));
      // The line under a document title is the author, which is not a paragraph.
      if (format === 'asciidoc' && i > 0 && /^= /.test(lines[i - 1])) outside('a line under the document title', i);
      closed(line, i);
      const written = inline(line, i, inlines);
      if (/^([#>=|]|[+-] |\d+[.)]\s|~~~)|^([-=]+|([*_] ?){3,})\s*$/.test(written)) outside('a line that Markdown would read as something else', i);
      out.push(written);
      previous = 'paragraph';
    }
    while (out.at(-1) === '') out.pop();
    return { text: out.length ? `${out.join('\n')}\n` : '', consumed };
  };
}

export const HTML_CONSTRUCTS = Object.freeze([
  { id: 'wrapper', what: '`<!doctype>`, `<html>`, `<head>` with `<meta charset>`, `<body>`', tags: ['!doctype', 'html', 'head', 'meta', 'body'] },
  { id: 'heading', what: '`<h1>` to `<h6>`', tags: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] },
  { id: 'paragraph', what: '`<p>`', tags: ['p'] },
  { id: 'bullet-list', what: 'Flat `<ul>` with `<li>`', tags: ['ul', 'li'] },
  { id: 'preformatted', what: '`<pre>`, with or without `<code>`, to a fenced block', tags: ['pre'] },
  { id: 'strong', what: '`<strong>` and `<b>`', tags: ['strong', 'b'], mark: '**' },
  { id: 'emphasis', what: '`<em>` and `<i>`', tags: ['em', 'i'], mark: '*' },
  { id: 'code', what: '`<code>`', tags: ['code'], mark: '`' },
  { id: 'link', what: '`<a href>` with no other attribute', tags: ['a'] },
  { id: 'image', what: '`<img src alt>`', tags: ['img'] },
]);

export const HTML_PRE = /<pre>(?:<code(?: class="language-([\w+-]+)")?>)?\n?([\s\S]*?)\n?(?:<\/code>)?<\/pre>/g;
const ATTRIBUTES = { a: /^ href="([^"\s<>()]+)"$/, img: /^ src="([^"\s<>()]+)"(?: alt="([^"<>[\]&]*)")?\s*\/?$/, meta: /^ charset="[\w-]+"\s*\/?$/, '!doctype': /^ html$/i, html: /^( lang="[\w-]+")?$/, code: /^$/ };

function htmlConverter(table) {
  return (source) => {
    const rowOf = (tag) => table.find((c) => c.tags.includes(tag));
    const blocks = [];
    let block = null;
    let list = false;
    const open = [];
    const marks = [];
    const markup = new Set();
    const lineAt = (at) => source.slice(0, at).split('\n').length - 1;
    const pres = [];
    // A preformatted block is taken whole first: nothing inside it is markup.
    const masked = rowOf('pre') ? source.replace(HTML_PRE, (whole, lang, body) => {
      if (/[<&]/.test(body)) outside('markup or a character reference inside `<pre>`', lineAt(source.indexOf(whole)));
      markup.add('<pre>');
      return `<\u0000pre ${pres.push(fenced(body.split(/\r?\n/), lang ?? '')) - 1}>${'\n'.repeat(whole.split('\n').length - 1)}`;
    }) : source;
    let offset = 0;
    for (const token of masked.replace(/^\uFEFF/, '').split(/(<[^>]*>)/)) {
      const i = masked.slice(0, offset).split('\n').length - 1;
      offset += token.length;
      const pre = /^<\u0000pre (\d+)>$/.exec(token);
      if (pre) { if (block || list) outside('`<pre>` inside another element', i); blocks.push(pres[Number(pre[1])].join('\n')); continue; }
      if (!token.startsWith('<')) {
        const text = token.replace(/\s+/g, ' ');
        if (!block) { if (text.trim()) outside('text outside a paragraph, a heading or a list item', i); continue; }
        const bad = /`|<|>|\[|\]|\||\\|\*|~~|&|__|(?<=\w)_(?!\w)/.exec(text);
        if (bad) outside(`the character \`${bad[0]}\` in text`, i);
        block.text += text;
        continue;
      }
      const m = /^<(\/?)(!?[A-Za-z][A-Za-z0-9]*)([^>]*)>$/.exec(token) ?? outside('a comment or another `<...>` block', i);
      const [, closing, name, attributes] = m;
      const tag = name.toLowerCase();
      const row = rowOf(tag) ?? outside(`the element \`<${tag}>\``, i);
      if (!closing && !(ATTRIBUTES[tag] ?? /^$/).test(attributes)) outside(`an attribute of \`<${tag}>\``, i);
      markup.add(`<${tag}>`);
      if (row.id === 'wrapper') continue;
      if (row.id === 'bullet-list' && tag === 'ul') {
        if (block || (list && !closing)) outside('a nested list', i);
        list = !closing;
        if (closing) blocks.push('');
      } else if (row.id === 'heading' || tag === 'p' || tag === 'li') {
        if (closing) {
          const text = block?.text.trim() ?? outside('a closing tag with nothing open', i);
          if (open.length || marks.length) outside('an element that is not closed', i);
          if (tag !== 'li' && /^([#>=|+-]|\d+[.)]\s)/.test(text)) outside('a line that Markdown would read as something else', i);
          blocks.push(`${block.mark}${text}${tag === 'li' ? '\u0001' : ''}`);
          block = null;
        } else {
          if (block || (list !== (tag === 'li'))) outside(`\`<${tag}>\` where it cannot be written`, i);
          block = { text: '', mark: tag === 'li' ? '- ' : tag === 'p' ? '' : `${'#'.repeat(Number(tag[1]))} ` };
        }
      } else {
        if (!block) outside(`\`<${tag}>\` outside a paragraph`, i);
        if (tag === 'img') { const a = ATTRIBUTES.img.exec(attributes); block.text += `![${a[2] ?? ''}](${a[1]})`; } else if (tag === 'a') {
          if (closing) block.text += `](${open.pop() ?? outside('a closing tag with nothing open', i)})`;
          else { open.push(ATTRIBUTES.a.exec(attributes)?.[1] ?? outside('`<a>` with no address', i)); block.text += '['; }
        } else if (row.id === 'code') {
          block.text += row.mark;
        } else if (!closing) {
          marks.push({ mark: row.mark, at: block.text.length });
          block.text += row.mark;
        } else {
          // Markdown shows the asterisks when the marked text starts or ends with a space or a sign.
          const from = marks.pop();
          if (from?.mark !== row.mark) outside('emphasis that is not closed in order', i);
          const inner = block.text.slice(from.at + row.mark.length);
          const word = /[\p{L}\p{N}]/u;
          const tight = (edge, beside) => /\s/.test(edge) || (!word.test(edge) && word.test(beside));
          const after = masked.slice(offset)[0] ?? '';
          if (!inner || tight(inner[0], block.text[from.at - 1] ?? '') || tight(inner.at(-1), after)) outside('emphasis that Markdown would show as asterisks', i);
          block.text += row.mark;
        }
      }
    }
    if (block || list) outside('an element that is not closed', lineAt(source.length));
    const text = blocks.filter(Boolean).join('\n\n').replace(/\u0001\n\n(?=- )/g, '\n').replace(/\u0001/g, '');
    return { text: text ? `${text}\n` : '', consumed: [], markup: [...markup] };
  };
}

export const MARKUP_CONVERTERS = Object.freeze({
  asciidoc: (s) => markupConverter('asciidoc', ASCIIDOC_CONSTRUCTS)(s),
  org: (s) => markupConverter('org', ORG_CONSTRUCTS)(s),
  mediawiki: (s) => markupConverter('mediawiki', MEDIAWIKI_CONSTRUCTS)(s),
  html: (s) => htmlConverter(HTML_CONSTRUCTS)(s),
});
export const MARKUP_TABLES = Object.freeze({ asciidoc: ASCIIDOC_CONSTRUCTS, org: ORG_CONSTRUCTS, mediawiki: MEDIAWIKI_CONSTRUCTS, html: HTML_CONSTRUCTS });
