/**
 * A markdown artefact as one HTML file that opens without a network (ROADMAP M106, REQ-K410B-030).
 *
 * The subset rendered: frontmatter, headings, paragraphs, lists, tables, fenced and inline code, quotes,
 * rules, bold, italic and links. Everything else is shown as written: raw HTML is text, an image is its alt
 * text with a link, and no tag this module emits loads anything.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter, printable } from './emberdoor.mjs';
import { fenceStep, headingOf } from './markdown.mjs';

export const GENERATOR = '<meta name="generator" content="emberdoor render">';

const STYLE = `
body{font:16px/1.55 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a;background:#fff}
h1,h2,h3{line-height:1.25}pre{overflow-x:auto;padding:.75rem;background:#f4f4f4;border-radius:4px}
code{font-family:ui-monospace,monospace;font-size:.9em}table{border-collapse:collapse;display:block;overflow-x:auto}
th,td{border:1px solid #888;padding:.3rem .6rem;text-align:left}blockquote{margin-left:0;padding-left:1rem;border-left:4px solid #888}
nav{border:1px solid #888;border-radius:4px;padding:.5rem 1rem}dl{display:grid;grid-template-columns:max-content 1fr;gap:.2rem 1rem}dd{margin:0}
a{color:#0a4f9e}
@media (prefers-color-scheme:dark){body{color:#eee;background:#161616}pre{background:#222}a{color:#8ec5ff}}
@media print{body{max-width:none;margin:0;color:#000;background:#fff}nav{display:none}pre{white-space:pre-wrap}h1,h2,h3{break-after:avoid}}
`;

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SAFE_URL = /^(https?:|mailto:|#)/i;
const INLINE = /(`+)([\s\S]*?[^`])\1(?!`)|(!?)\[([^\]\n]*)\]\(([^()\s]*(?:\([^()\s]*\))?)\)|\*\*([^*\n]+)\*\*|\*([^*\s][^*\n]*)\*|<(https?:[^\s<>]+)>/g;

function inline(text) {
  let out = '';
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    out += escape(text.slice(at, m.index));
    const [whole, , code, bang, label, url, bold, italic, auto] = m;
    if (code !== undefined) out += `<code>${escape(code.trim())}</code>`;
    else if (url !== undefined) {
      const words = bang ? escape(label || url) : inline(label);
      out += SAFE_URL.test(url) ? `<a href="${escape(url)}">${words}</a>` : words;
    } else if (bold !== undefined) out += `<strong>${inline(bold)}</strong>`;
    else if (italic !== undefined) out += `<em>${inline(italic)}</em>`;
    else out += `<a href="${escape(auto)}">${escape(auto)}</a>`;
    at = m.index + whole.length;
  }
  return out + escape(text.slice(at));
}

const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const startsBlock = (line) => /^(?:>|\s*\|)/.test(line) || headingOf(line) !== null || fenceStep(null, line).mark;

const cells = (line) => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/)
  .map((c) => c.trim().replace(/\\\|/g, '|'));

function list(lines) {
  let out = '';
  const open = [];
  for (const line of lines) {
    const m = ITEM.exec(line);
    if (!m) { out += ` ${inline(line.trim())}`; continue; }
    const depth = m[1].length;
    const tag = /\d/.test(m[2]) ? 'ol' : 'ul';
    while (open.length && depth < open.at(-1).depth) out += `</li></${open.pop().tag}>`;
    if (open.length && depth === open.at(-1).depth && tag !== open.at(-1).tag) out += `</li></${open.pop().tag}>`;
    if (!open.length || depth > open.at(-1).depth) { open.push({ depth, tag }); out += `<${tag}>\n<li>`; } else out += '</li>\n<li>';
    out += inline(m[3]);
  }
  while (open.length) out += `</li></${open.pop().tag}>`;
  return out;
}

function blocks(lines, headings) {
  const out = [];
  let i = 0;
  const take = (keep) => { const start = i; while (i < lines.length && keep(lines[i])) i += 1; return lines.slice(start, i); };
  while (i < lines.length) {
    const line = lines[i];
    // A block behind a list mark or in a quote belongs to the list or to the quote.
    const { fence: opened } = fenceStep(null, line);
    const fence = opened && !opened.quoted && !opened.column ? opened : null;
    const heading = headingOf(line);
    if (!line.trim()) i += 1;
    else if (fence) {
      i += 1;
      const code = take((l) => fenceStep(fence, l).fence !== null);
      i += 1;
      out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);
    } else if (heading) {
      const { level, text } = heading;
      const slug = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'section';
      let id = slug;
      for (let n = 2; headings.some((h) => h.id === id); n += 1) id = `${slug}-${n}`;
      headings.push({ level, id, text });
      out.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i += 1;
    } else if (RULE.test(line)) { out.push('<hr>'); i += 1; }
    else if (line.startsWith('>')) {
      const quoted = take((l) => l.startsWith('>')).map((l) => l.replace(/^>\s?/, ''));
      out.push(`<blockquote>\n${blocks(quoted, headings)}\n</blockquote>`);
    } else if (line.includes('|') && DELIMITER.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      i += 2;
      const rows = take((l) => l.includes('|') && l.trim() !== '');
      const row = (tag, r) => `<tr>${r.map((c) => `<${tag}>${inline(c)}</${tag}>`).join('')}</tr>`;
      out.push(`<table>\n<thead>${row('th', head)}</thead>\n<tbody>${rows.map((r) => row('td', cells(r))).join('\n')}</tbody>\n</table>`);
    } else if (ITEM.test(line)) out.push(list(take((l) => ITEM.test(l) || /^\s+\S/.test(l))));
    else {
      i += 1;
      const rest = take((l) => l.trim() !== '' && !startsBlock(l) && !ITEM.test(l) && !RULE.test(l));
      out.push(`<p>${inline([line, ...rest].join('\n'))}</p>`);
    }
  }
  return out.join('\n');
}

/** The whole HTML document for a markdown source. `lang` is the language of the text. */
export function renderHtml(source, { lang = 'en' } = {}) {
  const { data, body } = parseFrontmatter(source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const headings = [];
  const main = blocks(body.split('\n'), headings);
  const title = headings.find((h) => h.level === 1)?.text ?? data.title ?? 'Artefact';
  const meta = Object.entries(data).map(([k, v]) => `<dt>${escape(k)}</dt><dd>${escape(Array.isArray(v) ? v.join(', ') : v ?? '')}</dd>`);
  const listed = headings.filter((h) => h.level === 2 || h.level === 3);
  const contents = listed.length > 1
    ? `<nav aria-label="Contents">\n<ul>\n${listed.map((h) => `<li><a href="#${h.id}">${inline(h.text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))}</a></li>`).join('\n')}\n</ul>\n</nav>\n`
    : '';
  const hash = crypto.createHash('sha256').update(STYLE).digest('base64');
  return `<!DOCTYPE html>
<html lang="${escape(lang)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
${GENERATOR}
<title>${escape(title)}</title>
<style>${STYLE}</style>
</head>
<body>
${meta.length ? `<dl>${meta.join('')}</dl>\n` : ''}${contents}<main>
${main}
</main>
</body>
</html>
`;
}

const MAX_SOURCE = 2_000_000;
const USAGE = 'usage: emberdoor render <file.md> [--out <file.html>] [--lang <code>]';

/** `emberdoor render`: exit 0 written, 2 nothing was written. */
export function renderCommand(argv) {
  const refuse = (reason) => { process.stderr.write(`${printable(reason)}\n`); return 2; };
  const args = [...argv];
  const option = (name) => {
    const at = args.indexOf(name);
    return at === -1 ? undefined : args.splice(at, 2)[1] ?? '';
  };
  const out = option('--out');
  const lang = option('--lang');
  const [source] = args;
  if (args.length !== 1 || out === '' || lang === '') return refuse(USAGE);
  const target = path.resolve(out ?? source.replace(/\.[^./\\]+$|$/, '.html'));
  try {
    const stat = fs.statSync(source);
    if (!stat.isFile() || stat.size > MAX_SOURCE) return refuse(`${source} is not a file of at most ${MAX_SOURCE} bytes`);
    // A file this command did not write is somebody's work, and a link could lead anywhere.
    const there = fs.lstatSync(target, { throwIfNoEntry: false });
    if (there && !(there.isFile() && fs.readFileSync(target, 'utf8').includes(GENERATOR))) {
      return refuse(`${target} exists and was not written by emberdoor render: it is left as it is`);
    }
    const text = fs.readFileSync(source, 'utf8');
    if (!text.trim() || text.includes('\u0000')) return refuse(`${source} is empty or not a text file`);
    fs.writeFileSync(target, renderHtml(text, { lang }));
  } catch (err) {
    return refuse(`not rendered: ${err.code || err.message}`);
  }
  process.stdout.write(`${printable(target)}\n`);
  return 0;
}
