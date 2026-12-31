/**
 * The press texts say nothing without a source, and call nothing available that the roadmap still has open
 * (ROADMAP M179). Node standard library only.
 *
 *   pressReport(root, on)   { findings, unmeasured, notes } for the two pages of the press sheet
 *
 * What is read: `site/src/content/docs/{en,it}/project/press.md`, made by `site/scripts/gen-press.mjs` from the same
 * text as the sheets inside the kit. The words on the pictures and in the videos are not read.
 *
 * Sources: `brand/press-claims.json`, `{ claims: [{ text, source: { path | url, checkedOn } }] }`, in the form of a
 * post package (M181). A row of a table with a "Source" column is sourced by that column.
 *
 * Availability: `brand/press-open.json`, `{ capabilities: [{ milestone, box, en: [], it: [] }] }`. `box` is how the box
 * of the roadmap starts; while it is open, a clause that matches a pattern has to deny it or postpone it. Each milestone
 * of the two sections with an open box needs a row: one without is reported as not measured.
 *
 * It reads words, not meaning: a capability named with words nobody listed is not seen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { checkClaimRows, checkClaims, covers } from '../../plugins/emberdoor-marketing/lib/claims.mjs';
import { createReport, defect, note, unmeasured } from '../../plugins/emberdoor-marketing/lib/report.mjs';

const LANGUAGES = ['en', 'it'];
const SECTIONS = ['5.21', '5.24'];
const pageOf = (lang) => `site/src/content/docs/${lang}/project/press.md`;

const COMPARISON = new RegExp([
  String.raw`(?<!\p{L})(?:\p{L}{2,}er|(?:more|less|fewer)(?:\s+\p{L}+)?)\s+than(?!\p{L})`,
  String.raw`(?<!\p{L})(?:unlike|versus|vs\.?|compared\s+(?:to|with)|alternative\s+to|instead\s+of|better\s+than)(?!\p{L})`,
  String.raw`(?<!\p{L})(?:a\s+differenza\s+d(?:i|ei|egli|elle|ella|el|ell[’'])|rispetto\s+a(?:i|gli|lle|lla|l|ll[’'])?|alternativa\s+a|invece\s+di|(?:meglio|meno)\s+d(?:i|ei|egli|elle|ella|el))(?!\p{L})`,
  String.raw`(?<!\p{L})(?:più|meno)\s+(?!di(?!\p{L}))\p{L}+\s+d(?:i|ei|egli|elle|ella|el)(?!\p{L})`,
].join('|'), 'giu');
/** Words in quotation marks as long as a sentence. A shorter run is a term or a phrase of a program. */
const LONG_QUOTE = /[“"«][^“”"«»\n]{25,}[”"»]/gu;

const ONLY = /\bnot\s+(?:only|just|merely|simply)\b|\bnon\s+(?:solo|soltanto|solamente|semplicemente)\b/giu;
const DENIES = /(?<!\p{L})(?:not|never|cannot|neither|nor|non|né|mai)(?!\p{L})|n[’']t(?!\p{L})/iu;
const DENIES_NEXT = /(?<!\p{L})(?:no|nessun[oa]?)\s+(?:\p{L}+\s+)?$/iu;
const POSTPONES = /(?<!\p{L})(?:planned|later|will|not yet|demo|previst[oaie]|più avanti|non ancora|arriverà)(?!\p{L})/iu;

const blank = (s) => s.replace(/[^\n]/g, ' ');

/** The words of a page, on the lines they have in the file. */
function wordsOf(markdown) {
  return markdown.replaceAll('\r\n', '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, (head) => head.split('\n').map((l) => /^(?:title|description):\s*"?(.*?)"?$/.exec(l)?.[1] ?? '').join('\n'))
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<[^>]*>/g, (tag) => tag.replace(/[^\n]/g, ''))
    .replace(/\[([^\]\n]*)\]\(([^)\n]*)\)/g, '$1')
    .replace(/\*\*|`/g, '');
}

/** The addresses of a table cell that name something this repository holds, or a site. */
function sourceProblem(root, cell) {
  const target = /\]\(([^)]+)\)/.exec(cell)?.[1];
  if (!target) return 'the row has no source';
  const file = /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[^/]+\/([^#]+)/.exec(target)?.[1];
  if (file) return fs.existsSync(path.join(root, file)) ? null : `the source ${file} does not exist`;
  if (/^https?:\/\//.test(target)) return null;
  const page = path.join(root, 'site/src/content/docs', target.replace(/[#?].*$/, '').replace(/\/$/, ''));
  return [`${page}.md`, `${page}.mdx`, path.join(page, 'index.md'), path.join(page, 'index.mdx')].some((f) => fs.existsSync(f)) ? null : `the source ${target} is no page of the site`;
}

/** The page with the rows of a sourced table left out; what is wrong with a source is reported. */
function withoutSourcedRows(report, root, where, markdown) {
  let column = -1;
  const lines = markdown.replaceAll('\r\n', '\n').split('\n');
  return lines.map((line, i) => {
    if (!line.startsWith('|')) { column = -1; return line; }
    const cells = line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
    if (!lines[i - 1]?.startsWith('|')) { column = cells.findIndex((c) => /^(?:source|fonte)$/i.test(c)); return line; }
    if (column === -1 || /^:?-+:?$/.test(cells[0])) return line;
    const problem = sourceProblem(root, cells[column] ?? '');
    if (problem === null) return '';
    defect(report, `${where}:${i + 1}`, `${JSON.stringify(cells.slice(0, column).join(' | '))}: ${problem}`);
    return '';
  }).join('\n');
}

const lineOf = (text, at) => text.slice(0, at).split('\n').length;

function checkWords(report, where, markdown, text, claims) {
  checkClaims(report, where, text, claims);
  const need = (kind, fragment, at) => {
    if (!claims.some((c) => covers(text, c, { at, fragment }))) defect(report, `${where}:${lineOf(text, at)}`, `${kind} ${JSON.stringify(fragment.slice(0, 80))} has no row in brand/press-claims.json`);
  };
  for (const m of text.matchAll(COMPARISON)) need('comparison', m[0], m.index);
  for (const m of text.matchAll(LONG_QUOTE)) need('quotation', m[0], m.index);
  // The first part of the sheet offers its descriptions as quotes to copy. A quote after it is somebody's words.
  let part = 0;
  let at = 0;
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) part += 1;
    if (part > 1 && /^>\s*\S/.test(line)) need('quotation', line.replace(/^>\s*/, ''), at + /^>\s*/.exec(line)[0].length);
    at += line.length + 1;
  }
}

/** `{ milestone: [{ text, open }] }` of one section, or null when the section is not there. */
function boxesOf(roadmap, section) {
  const lines = roadmap.replaceAll('\r\n', '\n').split('\n');
  const start = lines.findIndex((l) => l.startsWith(`### ${section} `));
  if (start === -1) return null;
  const length = lines.slice(start + 1).findIndex((l) => /^#{1,3} /.test(l));
  const found = {};
  let milestone = null;
  for (const line of lines.slice(start + 1, length === -1 ? undefined : start + 1 + length)) {
    const heading = /^#### (M\d+) /.exec(line);
    if (heading) { [, milestone] = heading; found[milestone] = []; continue; }
    const box = /^- \[([ x])\] (.*)$/.exec(line);
    if (box && milestone) found[milestone].push({ text: box[2], open: box[1] === ' ' });
  }
  return found;
}

/** The capabilities whose box is open. What cannot be tied to the roadmap is reported as not measured. */
function openCapabilities(report, roadmap, rows) {
  const open = [];
  for (const section of SECTIONS) {
    const milestones = boxesOf(roadmap, section);
    if (!milestones || Object.keys(milestones).length === 0) { unmeasured(report, 'ROADMAP.md', `no milestone found in section ${section}`); continue; }
    for (const [milestone, boxes] of Object.entries(milestones)) {
      const own = rows.filter((r) => r?.milestone === milestone);
      if (own.length === 0 && boxes.some((b) => b.open)) unmeasured(report, 'brand/press-open.json', `${milestone} has open boxes and no words listed`);
      for (const row of own) {
        const box = typeof row.box === 'string' && row.box ? boxes.filter((b) => b.text.startsWith(row.box)) : [];
        if (box.length !== 1) { unmeasured(report, 'brand/press-open.json', `${milestone}: ${box.length} boxes start with ${JSON.stringify(row.box ?? '')}`); continue; }
        if (LANGUAGES.some((l) => !Array.isArray(row[l]) || row[l].length === 0)) { unmeasured(report, 'brand/press-open.json', `${milestone}: words are needed in ${LANGUAGES.join(' and ')}`); continue; }
        if (box[0].open) open.push(row);
      }
    }
  }
  return open;
}

/** Is what stands at `at` denied, or put off, by its own clause? */
const denied = (clause, at) => DENIES.test(clause.slice(0, at)) || DENIES_NEXT.test(clause.slice(0, at)) || POSTPONES.test(clause);

function checkAvailable(report, where, text, lang, capabilities) {
  text.split('\n').forEach((line, i) => {
    for (const raw of line.split(/[.;:!?](?=\s|$)|,\s/)) {
      const clause = raw.replace(ONLY, blank);
      for (const c of capabilities) {
        const hit = c[lang].map((words) => new RegExp(`(?<!\\p{L})(?:${words})`, 'iu').exec(clause)).find((m) => m && !denied(clause, m.index));
        if (hit) defect(report, `${where}:${i + 1}`, `${JSON.stringify(raw.trim().slice(0, 100))} calls available what ${c.milestone} still has open`);
      }
    }
  });
}

export function pressReport(root, on = new Date().toISOString().slice(0, 10)) {
  const report = createReport();
  const read = (rel, parse = (s) => s) => {
    try { return parse(fs.readFileSync(path.join(root, rel), 'utf8')); } catch (e) { unmeasured(report, rel, `cannot be read (${e.code ?? e.message})`); return null; }
  };
  const list = (rel, key) => { const rows = read(rel, JSON.parse)?.[key]; if (rows !== undefined && !Array.isArray(rows)) unmeasured(report, rel, `"${key}" is not a list`); return Array.isArray(rows) ? rows : []; };
  const claims = list('brand/press-claims.json', 'claims');
  checkClaimRows(report, claims, { dir: root, root, on });
  const roadmap = read('ROADMAP.md');
  const rows = list('brand/press-open.json', 'capabilities');
  const capabilities = roadmap === null ? [] : openCapabilities(report, roadmap, rows);
  const texts = [];
  for (const lang of LANGUAGES) {
    const where = pageOf(lang);
    const markdown = read(where);
    if (markdown === null) continue;
    const text = wordsOf(withoutSourcedRows(report, root, where, markdown));
    texts.push(text);
    checkWords(report, where, markdown, text, claims);
    checkAvailable(report, where, wordsOf(markdown), lang, capabilities);
  }
  for (const c of claims) if (typeof c?.text === 'string' && !texts.some((t) => t.includes(c.text))) note(report, `a source for words that are on no page: ${JSON.stringify(c.text)}`);
  return report;
}
