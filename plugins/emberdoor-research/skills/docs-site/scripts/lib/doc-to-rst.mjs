/**
 * Markdown to reStructuredText, for a document that Emberdoor writes in a scope of that format (ROADMAP M138,
 * REQ-ADOPT-024). It writes only what RST_CONSTRUCTS reads back; the rest is refused with its line, because the
 * author of the draft is there to say it in another way. Pure; no I/O.
 */
import { fenceStep, headingOf } from './markdown.mjs';
import { outside } from './doc-shared.mjs';

const UNDERLINES = '=-~^"\'';
const LIST = /^([-*+]|\d+\.)( +)(\S.*)$/;
const DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/** Text at the start of a line or of a cell that would open a block. */
const OPENS = /^(\.\.(\s|$)|__(\s|$)|:[^:\s][^:]*:(\s|$)|>>>|[|>=]|\+[-=]|(?<mark>[!-/:-@[-`{-~])\k<mark>{3,}\s*$|[-*+\u2022\u2023\u2043](\s|$)|\(?([A-Za-z0-9#]{1,3}|[ivxlcdmIVXLCDM]+)[.)](\s|$))/;
/** What may stand before and after a marked word, so that the mark is read as one. */
const BEFORE = /(?:^|[\s'"([{</:-]|[\p{Ps}\p{Pi}\p{Pf}\p{Pd}])$/u;
const AFTER = /^(?:$|[\s'")\]}>/\\:.,;!?-]|[\p{Pe}\p{Pi}\p{Pf}\p{Pd}\u2026])/u;
const LEFT = /`|\\|\*|\||<(?![\s=\d])|\[|\]|~~|&#?\w+;|(?<=[\p{L}\p{N}_])_(?![\p{L}\p{N}_])/u;

const RULES = [
  [/(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g, (m) => (/^\s|\s$|`|\\/.test(m[2]) ? null : `\`\`${m[2]}\`\``)],
  [/!\[[^\]]*\]\([^)]*\)/g, (m, i) => outside('an image inside a line', i)],
  [/<(https?:\/\/[^\s<>]+)>/g, (m) => m[1]],
  [/\[([^[\]]+)\]\(([^\s()<>`]+)\)/g, (m, i) => (/[`*<>\\\u0000]/.test(m[1]) ? outside('markup inside the text of a link', i) : `\`${m[1]} <${m[2]}>\`__`)],
  [/(\*\*|__)(?=\S)([^*]*?\S)\1/g, (m, i) => (/[`*_\\\u0000]/.test(m[2]) ? outside('markup inside strong text', i) : `**${m[2]}**`)],
  [/(?<![\p{L}\p{N}_])([*_])(?=\S)([^*]*?\S)\1(?![\p{L}\p{N}_])/gu, (m, i) => (/[`*\\\u0000]/.test(m[2]) ? outside('markup inside slanted text', i) : `*${m[2]}*`)],
];

function inline(text, i) {
  const kept = [];
  let rest = text;
  for (const [re, write] of RULES) {
    rest = rest.replace(re, (...m) => {
      const [at, whole] = [m.at(-2), m.at(-1)];
      const out = write(m, i);
      if (out === null) return m[0];
      if (!out.startsWith('http') && !(BEFORE.test(whole.slice(0, at)) && AFTER.test(whole.slice(at + m[0].length)))) outside('a letter or a mark beside marked text', i);
      return `\u0000${kept.push(out) - 1}\u0000`;
    });
  }
  const bad = LEFT.exec(rest);
  if (bad) outside(`the character \`${bad[0]}\` in running text`, i);
  for (let n = 0; n <= RULES.length; n += 1) rest = rest.replace(/\u0000(\d+)\u0000/g, (_, k) => kept[Number(k)]);
  return rest;
}

/** Columns a title takes: a wide character takes two. */
const width = (text) => Math.max(text.length, [...text].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u.test(c) ? 2 : 1), 0));
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
/** In a cell a `>` or a `=` is text. */
const plainStart = (text, i, cell = false) => (OPENS.test(text) && !(cell && /^(?:>(?!>>)|=(?!=))/.test(text)) ? outside('text that starts like a list, a table or another block', i) : text);

/** `{ text }`; throws Outside. */
export function toRst(source) {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const tab = lines.findIndex((l) => l.includes('\t'));
  if (tab >= 0) outside('a tab', tab);
  const out = [];
  let level = 0;
  let i = 0;
  let last = null;
  const close = lines[0].trimEnd() === '---' ? lines.findIndex((l, k) => k > 0 && l.trimEnd() === '---') : -1;
  if (close > 0) {
    for (i = 1; i < close; i += 1) {
      const [, key, value = ''] = /^([A-Za-z][\w-]*):(?:[ ]+(\S.*?))?\s*$/.exec(lines[i]) ?? outside('front matter with more than one line for a key', i);
      if (/[`*|\\]|_(?![\p{L}\p{N}_])|^>|::$/u.test(value)) outside('a mark in the value of front matter', i);
      out.push(`:${key}:${value ? ` ${value}` : ''}`);
    }
    if (close === 1) outside('empty front matter', 0);
    out.push('');
    i = close + 1;
  }

  const code = ({ fence: opened, info }) => {
    const from = i;
    if (!/^[\w+-]*$/.test(info)) outside('more than a language on the first line of a code block', from);
    const body = [];
    let fence = opened;
    for (i += 1; i < lines.length && fence; i += 1) { ({ fence } = fenceStep(fence, lines[i])); if (fence) body.push(lines[i]); }
    if (fence) outside('a code block that is not closed', from);
    if (!body.some((l) => l.trim())) outside('an empty code block', from);
    if (!body[0].trim() || !body.at(-1).trim() || body.every((l) => !l.trim() || l.startsWith(' '))) outside('a code block that starts or ends with an empty line, or has every line indented', from);
    if (info && /^:[\w-]+:/.test(body[0])) outside('a code block that starts like an option', from);
    out.push(info ? `.. code-block:: ${info}` : '::', '', ...body.map((l) => (l.trim() ? `   ${l}` : '')), '');
  };

  const table = () => {
    const head = cells(lines[i]);
    const rows = [[head, i]];
    for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i += 1) rows.push([cells(lines[i]), i]);
    out.push('.. list-table::', '   :header-rows: 1', '');
    for (const [row, at] of rows) {
      if (row.length !== head.length || lines[at].includes('\\|')) outside('a table row with another number of cells, or with a bar inside a cell', at);
      row.forEach((cell, k) => out.push(`   ${k ? ' ' : '*'} -${cell ? ` ${inline(plainStart(cell, at, true), at)}` : ''}`));
    }
    out.push('');
  };

  const list = () => {
    while (i < lines.length) {
      const item = LIST.exec(lines[i]);
      if (!item) break;
      const margin = item[1].length + item[2].length;
      const [, task = '', words] = /^(\[[ xX]\] )?(.*)$/.exec(item[3]);
      out.push(`${item[1]}${item[2]}${task}${inline(plainStart(words, i), i)}`);
      for (i += 1; i < lines.length && lines[i].trim() && !LIST.test(lines[i]); i += 1) {
        const line = lines[i].trim();
        if (LIST.test(line)) outside('a nested list', i);
        if (headingOf(lines[i]) || fenceStep(null, lines[i]).mark || /^>/.test(line)) outside('a block inside a list item', i);
        out.push(`${' '.repeat(margin)}${inline(plainStart(line, i), i)}`);
      }
      let next = i;
      while (next < lines.length && !lines[next].trim()) next += 1;
      if (next < lines.length && /^\s/.test(lines[next])) outside('a nested list or a block inside a list item', next);
      if (!LIST.test(lines[next] ?? '')) break;
      if (next > i) out.push('');
      i = next;
    }
    out.push('');
  };

  const comment = () => {
    const from = i;
    let end = i;
    while (end < lines.length && !lines[end].includes('-->')) end += 1;
    const text = lines.slice(from, end + 1).join('\n').trim();
    const body = /^<!--([\s\S]*)-->$/.exec(text)?.[1].split('\n').map((l) => l.trim()).filter((l, k, all) => l || (k > 0 && k < all.length - 1));
    if (!body?.length || body.some((l) => !l || /--|[<>]/.test(l)) || (lines[end + 1] ?? '').trim()) outside('a comment with text beside it, an empty line or a mark in it', from);
    if (/^([\w-]+::|_|\[|\|)/.test(body[0])) outside('a comment that starts like a directive', from);
    out.push(`.. ${body[0]}`, ...body.slice(1).map((l) => `   ${l}`), '');
    i = end + 1;
  };

  const quote = () => {
    if (last === 'list' || last === 'comment') outside('a block quote right after a list or a comment', i);
    for (; i < lines.length && /^ {0,3}>/.test(lines[i]); i += 1) {
      const line = lines[i].replace(/^ {0,3}> ?/, '').trimEnd();
      if (/^\s/.test(line) || LIST.test(line) || headingOf(line) || fenceStep(null, line).mark || line.startsWith('--') || line.endsWith('::')) outside('a block quote that holds more than paragraphs', i);
      out.push(line ? `   ${inline(plainStart(line, i), i)}` : '');
    }
    if (lines[i]?.trim()) outside('a line that goes on from a block quote without its mark', i);
    out.push('');
  };

  while (i < lines.length) {
    const line = lines[i];
    const step = fenceStep(null, line);
    const heading = headingOf(line);
    const image = /^!\[([^\]]*)\]\(([^\s()<>]+)\)\s*$/.exec(line);
    if (!line.trim()) i += 1;
    else if (step.mark && !step.fence.column && !step.fence.quoted) code(step);
    else if (heading) {
      if (!heading.text) outside('a heading with no text', i);
      if (!level && heading.level !== 1) outside('a first heading that is not of the first level', i);
      if (heading.level > level + 1) outside('a heading that skips a level', i);
      level = heading.level;
      const title = inline(plainStart(heading.text.replace(/^\d+\.(?=\s)/, (n) => `${n}\u0001`), i).replace('\u0001', ''), i);
      out.push(title, UNDERLINES[level - 1].repeat(Math.max(4, width(title))), '');
      i += 1;
    } else if (/^ {0,3}([-*_])( *\1){2,} *$/.test(line)) {
      if (!out.length || (lines[i + 1] ?? '').trim() || !lines.slice(i + 1).some((l) => l.trim()) || last === 'line') outside('a line across the page at the start, at the end, or beside text', i);
      out.push('----', '');
      i += 1;
      last = 'line';
      continue;
    } else if (/^<!--/.test(line)) { comment(); last = 'comment'; continue; }
    else if (/^ {0,3}>/.test(line)) quote();
    else if (/^\s/.test(line)) outside('an indented line', i);
    else if (/^\d+\)\s/.test(line)) outside('a list numbered in another way than digits and a period', i);
    else if (line.includes('|') && DELIMITER.test(lines[i + 1] ?? '') && lines[i + 1].includes('-')) table();
    else if (LIST.test(line)) { list(); last = 'list'; continue; }
    else if (image) {
      if (/[[\]`*\\]/.test(image[1])) outside('markup in the text of an image', i);
      out.push(`.. image:: ${image[2]}`, ...(image[1] ? [`   :alt: ${image[1]}`] : []), '');
      i += 1;
    } else {
      if (/^ {0,3}(=+|-+) *$/.test(lines[i + 1] ?? '')) outside('an underlined heading', i);
      for (; i < lines.length && lines[i].trim() && !headingOf(lines[i]) && !fenceStep(null, lines[i]).mark && !LIST.test(lines[i]); i += 1) out.push(inline(plainStart(lines[i].trim(), i), i));
      if (out.at(-1).endsWith('::')) outside('a paragraph that ends with `::`', i - 1);
      out.push('');
    }
    if (line.trim()) last = 'text';
  }
  while (out.at(-1) === '') out.pop();
  return { text: out.length ? `${out.join('\n')}\n` : '' };
}
