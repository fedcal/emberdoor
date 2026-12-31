/**
 * Every sentence of the press texts has an entry that says what kind of sentence it is and what it rests on
 * (ROADMAP M179). Node standard library only.
 *
 *   sentencesOf(markdown)   the sentences, headings and rows of a page: [{ line, text, isHeading, source }]
 *   pressReport(root, on)   { findings, unmeasured, notes, readers } for the two pages of the press sheet
 *
 * What is read: `site/src/content/docs/{en,it}/project/press.md`, made by `site/scripts/gen-press.mjs` from the same
 * text as the sheets inside the kit. The words on the pictures and in the videos are not read, nor is where a link goes.
 *
 * The rule is closed: `brand/press-sentences.json` holds `{ kindsGiven, confirmed, sentences: [{ lang, hash, text,
 * says }] }`. A sentence with no entry is a finding, and so is a changed one, because the entry is bound to the text
 * by its hash. `says` is a list, for a sentence can say more than one thing. The kinds:
 *
 *   exists                            describes what there is: `shown`, the page or file that shows it
 *   number, quotation, comparison     `source`: { path | url, checkedOn }
 *   not-yet                           `roadmap` and `box`: the milestone and the first words of its box, still open
 *   none                              `is`: "heading", "request" or "permission": it states no fact about the product;
 *                                     or "waiting", for a text that waits for something, which counts as not measured
 *
 * Whether the kind is right is judged by a person, not here: the file names who gave the kinds and who confirmed them,
 * who is not the same, and the confirmation is bound to the entries it was given on. The lists of words below, and
 * those of `brand/press-open.json`, are only a hint to that reader. They never change the exit code.
 *
 * In a table with a "Source" column the figures and the dates are left out of the hash: they are read from the
 * repository each time the page is made, and `gen-press.mjs --check` compares them. The source has to exist.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { figuresIn } from '../../plugins/emberdoor-marketing/lib/claim-rule.mjs';
import { checkClaimRows } from '../../plugins/emberdoor-marketing/lib/claims.mjs';
import { createReport, defect, isDay, note, unmeasured } from '../../plugins/emberdoor-marketing/lib/report.mjs';

const LANGUAGES = ['en', 'it'];
const ENTRIES = 'brand/press-sentences.json';
const WORDS = 'brand/press-open.json';
const pageOf = (lang) => `site/src/content/docs/${lang}/project/press.md`;
/** The page and the text it is made from cannot be what shows that the page is right. */
const ITSELF = [...LANGUAGES.map(pageOf), 'brand/source/press.mjs', 'site/scripts/gen-press.mjs', ENTRIES];

const SOURCED = ['number', 'quotation', 'comparison'];
const NO_FACT = ['heading', 'request', 'permission', 'waiting'];

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
export const hashOf = (text) => sha(text).slice(0, 16);
/** What a confirmation is bound to: every entry, with its kinds, in any order. */
export const digestOf = (entries) => sha(entries.map((e) => JSON.stringify([e.lang, e.hash, e.says])).sort().join('\n'));

const blank = (s) => s.replace(/[^\n]/g, ' ');
const tidy = (s) => s.replace(/\s+/g, ' ').trim();
/** Where one sentence ends and the next begins. A piece too many or too few is still a piece that needs an entry. */
const splitSentences = (s) => s.split(/(?<=[.!?][”"»’')]?)\s+(?=[\p{Lu}\p{N}“"«(])/u);
const cellsOf = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());

/** The title and the description of a page are words of it; the other fields are not. */
function frontLine(line) {
  const [, name, words] = /^(title|description):\s*"?(.*?)"?$/.exec(line) ?? [];
  return name ? `${name === 'title' ? '# ' : ''}${words}` : '';
}

/** The words of a page, on the lines they have in the file. A tag of HTML parts two pieces, and its `alt` is one. */
function wordsOf(markdown) {
  return markdown.replaceAll('\r\n', '\n')
    .replace(/^---\n[\s\S]*?\n---(?=\n)/, (head) => head.split('\n').map(frontLine).join('\n'))
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<\/?[a-z][^>]*>/gi, (tag) => `\0${/\salt="([^"\n]*)"/.exec(tag)?.[1] ?? ''}\0${tag.replace(/[^\n]/g, '')}`);
}
const plain = (s) => tidy(s.replace(/!?\[([^\]\n]*)\]\(([^)\n]*)\)/g, '$1').replace(/\*\*|`/g, ''));

export function sentencesOf(markdown) {
  const out = [];
  let head = null;
  const lines = wordsOf(markdown).split('\n');
  lines.forEach((line, i) => {
    const add = (text, more = {}) => { if (/[\p{L}\p{N}]/u.test(text)) out.push({ line: i + 1, text, isHeading: false, source: null, ...more }); };
    if (line.startsWith('|')) {
      const cells = cellsOf(line);
      if (head === null) { head = cells; add(plain(cells.join(' | ')), { isHeading: true }); return; }
      if (cells.every((c) => /^:?-+:?$/.test(c))) return;
      const at = head.findIndex((c) => /^(?:source|fonte)$/i.test(c));
      if (at === -1) { add(plain(cells.join(' | '))); return; }
      const fixed = cells.map((c, n) => (/^(?:date|data)$/i.test(head[n] ?? '') ? '(date)' : n === at ? c : c.replace(/\d+(?:[.,]\d+)*/g, '#')));
      add(plain(fixed.join(' | ')), { source: cells[at] ?? '' });
      return;
    }
    head = null;
    const isHeading = /^#{1,6}\s/.test(line);
    for (const piece of line.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '').split('\0')) for (const s of splitSentences(plain(piece))) add(s, { isHeading });
  });
  return out;
}

/** What is wrong with the source cell of a table row, or null. */
function sourceProblem(root, cell) {
  const target = /\]\(([^)]+)\)/.exec(cell)?.[1];
  if (!target) return 'the row has no source';
  const file = /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[^/]+\/([^#]+)/.exec(target)?.[1];
  if (file) return fs.existsSync(path.join(root, file)) ? null : `the source ${file} does not exist`;
  if (/^https?:\/\//.test(target)) return null;
  const page = path.join(root, 'site/src/content/docs', target.replace(/[#?].*$/, '').replace(/\/$/, ''));
  return [`${page}.md`, `${page}.mdx`, path.join(page, 'index.md'), path.join(page, 'index.mdx')].some((f) => fs.existsSync(f)) ? null : `the source ${target} is no page of the site`;
}

/** The boxes of the roadmap by milestone: `{ M179: [{ text, open }] }`. */
function boxesOf(roadmap) {
  const found = {};
  let milestone = null;
  for (const line of roadmap.replaceAll('\r\n', '\n').split('\n')) {
    if (/^#{1,4} /.test(line)) { milestone = /^#### (M\d+)\b/.exec(line)?.[1] ?? null; if (milestone) found[milestone] ??= []; continue; }
    const box = /^- \[([ x])\] (.*)$/.exec(line);
    if (box && milestone) found[milestone].push({ text: box[2], open: box[1] === ' ' });
  }
  return found;
}
const boxFor = (boxes, milestone, start) => (typeof start === 'string' && start ? (boxes[milestone] ?? []).filter((b) => b.text.startsWith(start)) : []);

/** What an entry rests on, looked up. `isHeading` is false when the text stands anywhere as something else. */
function checkSays(report, where, say, { root, on, boxes, isHeading }) {
  const wrong = (message) => defect(report, where, message);
  if (say?.kind === 'exists') {
    const file = typeof say.shown === 'string' ? say.shown : '';
    if (!file || path.isAbsolute(file) || file.split(/[\\/]/).includes('..')) wrong('"exists" needs `shown`, a page or file of this repository');
    else if (ITSELF.includes(file)) wrong(`${file} is this text itself: it shows nothing`);
    else if (!fs.existsSync(path.join(root, file))) wrong(`${file} does not exist`);
  } else if (SOURCED.includes(say?.kind)) {
    if (ITSELF.includes(say.source?.path)) wrong(`${say.source.path} is this text itself: it is no source`);
    const claims = createReport();
    checkClaimRows(claims, [{ text: say.kind, source: say.source }], { dir: root, root, on });
    for (const f of claims.findings) wrong(`${say.kind}: ${f.message}`);
  } else if (say?.kind === 'not-yet') {
    if (boxes === null) return;
    const found = boxFor(boxes, say.roadmap, say.box);
    if (found.length !== 1) wrong(`${found.length} boxes of ${say.roadmap} start with ${JSON.stringify(say.box ?? '')}`);
    else if (!found[0].open) wrong(`the box of ${say.roadmap} is ticked: "not yet" is no longer true`);
  } else if (say?.kind === 'none') {
    if (!NO_FACT.includes(say.is)) wrong(`"none" needs \`is\`: ${NO_FACT.join(', ')}`);
    else if (say.is === 'waiting') unmeasured(report, where, 'it waits for something, so the page is not complete');
    else if (say.is === 'heading' && !isHeading) wrong('it is not a heading, so it is not only the name of what follows');
  } else wrong(`unknown kind ${JSON.stringify(say?.kind ?? null)}`);
}

const COMPARISON = new RegExp([
  String.raw`(?<!\p{L})(?:\p{L}{2,}er|(?:more|less|fewer)(?:\s+\p{L}+)?)\s+than(?!\p{L})`,
  String.raw`(?<!\p{L})(?:unlike|versus|vs\.?|compared\s+(?:to|with)|alternative\s+to|instead\s+of|better\s+than)(?!\p{L})`,
  String.raw`(?<!\p{L})(?:a\s+differenza\s+d(?:i|ei|egli|elle|ella|el|ell[’'])|rispetto\s+a(?:i|gli|lle|lla|l|ll[’'])?|alternativa\s+a|invece\s+di|(?:meglio|meno)\s+d(?:i|ei|egli|elle|ella|el))(?!\p{L})`,
  String.raw`(?<!\p{L})(?:più|meno)\s+(?!di(?!\p{L}))\p{L}+\s+d(?:i|ei|egli|elle|ella|el)(?!\p{L})`,
].join('|'), 'iu');
/** Words in quotation marks as long as a sentence. A shorter run is a term or a phrase of a program. */
const LONG_QUOTE = /[“"«][^“”"«»\n]{25,}[”"»]/u;

/** The kinds that the words of a sentence make likely, with the reason. Words, not meaning: many are missed. */
function hintsFor(text, lang, capabilities) {
  return [
    ...(figuresIn(text).length ? [['number', 'it has a figure']] : []),
    ...(COMPARISON.test(text) ? [['comparison', 'it compares']] : []),
    ...(LONG_QUOTE.test(text) ? [['quotation', 'it has words in quotation marks']] : []),
    ...capabilities.filter((c) => c[lang].some((words) => new RegExp(`(?<!\\p{L})(?:${words})`, 'iu').test(text))).map((c) => ['not-yet', `it has words of ${c.milestone}, which has an open box`]),
  ];
}

const person = (who) => typeof who?.by === 'string' && who.by.trim() !== '' && isDay(who.on);

/** Who gave the kinds and who confirmed them. Without a second reader the kinds count as not measured. */
function checkReaders(report, { kindsGiven, confirmed }, entries) {
  if (!person(kindsGiven)) { defect(report, ENTRIES, '`kindsGiven` needs `by` and `on`: who gave the kinds, and when'); return []; }
  const said = [`kinds given by ${kindsGiven.by} on ${kindsGiven.on}`];
  if (!person(confirmed)) unmeasured(report, ENTRIES, `nobody but their author has confirmed the kinds; who does writes by, on and this digest: ${digestOf(entries)}`);
  else if (confirmed.by.trim().toLowerCase() === kindsGiven.by.trim().toLowerCase()) unmeasured(report, ENTRIES, `${confirmed.by} gave the kinds and cannot confirm them`);
  else if (confirmed.digest !== digestOf(entries)) unmeasured(report, ENTRIES, `the entries changed after ${confirmed.by} confirmed them on ${confirmed.on}; the digest of these is ${digestOf(entries)}`);
  else said.push(`confirmed by ${confirmed.by} on ${confirmed.on}`);
  return said;
}

export function pressReport(root, on = new Date().toISOString().slice(0, 10)) {
  const report = createReport();
  const read = (rel, parse = (s) => s) => {
    try { return parse(fs.readFileSync(path.join(root, rel), 'utf8')); } catch (e) { unmeasured(report, rel, `cannot be read (${e.code ?? e.message})`); return null; }
  };
  const file = read(ENTRIES, JSON.parse);
  if (file !== null && !Array.isArray(file?.sentences)) unmeasured(report, ENTRIES, '"sentences" is not a list');
  const entries = Array.isArray(file?.sentences) ? file.sentences : [];
  const roadmap = read('ROADMAP.md');
  const boxes = roadmap === null ? null : boxesOf(roadmap);
  const capabilities = (read(WORDS, JSON.parse)?.capabilities ?? []).filter((c) => LANGUAGES.every((l) => Array.isArray(c[l])) && boxFor(boxes ?? {}, c.milestone, c.box).some((b) => b.open));

  const pages = {};
  for (const lang of LANGUAGES) {
    const markdown = read(pageOf(lang));
    pages[lang] = markdown === null ? null : sentencesOf(markdown);
    if (pages[lang]?.length === 0) unmeasured(report, pageOf(lang), 'no sentence was found');
  }
  const byKey = new Map();
  entries.forEach((e, i) => {
    const where = `${ENTRIES}: ${JSON.stringify(String(e?.text ?? '').slice(0, 60))}`;
    if (!LANGUAGES.includes(e?.lang) || typeof e.text !== 'string' || hashOf(e.text) !== e.hash) { defect(report, where, `entry ${i}: the hash is not that of the text, or the language is missing`); return; }
    if (byKey.has(`${e.lang} ${e.hash}`)) { defect(report, where, 'a second entry for the same sentence'); return; }
    byKey.set(`${e.lang} ${e.hash}`, e);
    const uses = (pages[e.lang] ?? []).filter((s) => s.text === e.text);
    if (pages[e.lang] && uses.length === 0) { note(report, `${where} is on no page any more`); return; }
    if (!Array.isArray(e.says) || e.says.length === 0) { defect(report, where, '`says` is empty: give its kind'); return; }
    for (const say of e.says) checkSays(report, where, say, { root, on, boxes, isHeading: uses.every((s) => s.isHeading) });
  });
  for (const lang of LANGUAGES) for (const s of pages[lang] ?? []) {
    const where = `${pageOf(lang)}:${s.line}`;
    if (s.source !== null) { const problem = sourceProblem(root, s.source); if (problem) defect(report, where, problem); }
    const entry = byKey.get(`${lang} ${hashOf(s.text)}`);
    if (!entry) { defect(report, where, `no entry in ${ENTRIES} for ${JSON.stringify(s.text)} (hash ${hashOf(s.text)})`); continue; }
    const kinds = (Array.isArray(entry.says) ? entry.says : []).map((x) => x?.kind);
    for (const [kind, why] of hintsFor(s.text, lang, capabilities)) if (!kinds.includes(kind)) note(report, `hint, look again: ${where}: ${why}, and its kind is ${kinds.join(', ')}`);
  }
  return { ...report, readers: file === null ? [] : checkReaders(report, file, entries) };
}
