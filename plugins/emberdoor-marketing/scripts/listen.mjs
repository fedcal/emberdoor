#!/usr/bin/env node
// What is being said, as counts by theme. No handle, no post and no profile link is printed.
//
//   node listen.mjs --export <posts.csv> [--root <project>]
//
// Columns: date, theme, text (the post) and paraphrase (your own words). Other columns are ignored.
// marketing.listening.maxExamples: how many paraphrases per theme may be shown. A paraphrase is shown
// only when its own row holds the post in "text" to compare it with. One that shares a run of five
// words (or five characters, in a script written without spaces) with any other cell, or is itself a
// run of one, is withheld and counted; so is a theme that reads as a post. Rows are named by number.
import { check, isDay, isText } from '../lib/inputs.mjs';

const NAMES = /@[\p{L}\p{N}_.-]+|https?:\/\/\S+/gu;
const RUN = 5;
const LABEL = 40;
// A character of a script written without spaces counts as a word.
const UNSPACED = '[\\p{scx=Han}\\p{scx=Hira}\\p{scx=Kana}\\p{scx=Thai}\\p{scx=Lao}\\p{scx=Khmer}\\p{scx=Mymr}]';
const WORD = new RegExp(`(?=[\\p{L}\\p{N}])${UNSPACED}\\p{M}*|(?:(?!${UNSPACED})[\\p{L}\\p{M}\\p{N}])+`, 'gu');

const words = (text) => text.normalize('NFKC').toLowerCase().match(WORD) ?? [];
/** The words joined so that a run of them can be searched for whole. */
const joined = (list) => ` ${list.join(' ')} `;

/** True when a run of the words of `text` is also in one of the other cells, or holds one of them. */
function quotes(text, cells) {
  const said = words(text);
  if (!said.length) return false;
  const runs = said.length < RUN ? [joined(said)] : said.slice(RUN - 1).map((_, i) => joined(said.slice(i, i + RUN)));
  return cells.some((cell) => runs.some((run) => cell.includes(run)) || joined(said).includes(cell));
}

check(import.meta.url, {
  title: 'listening digest',
  values: ['export'],
  notCovered: 'who said it, what was not exported, whether a theme was assigned well, and a paraphrase that joins pieces of a post shorter than five words.',
}, ({ args, config, csv, missing, note }) => {
  if (!args.export) { missing('--export', 'no dated export was given, and this script reads no connector'); return; }
  const rows = csv(args.export, ['date', 'theme']);
  if (!rows) return;
  const max = config.listening?.maxExamples;
  if (!Number.isInteger(max) || max < 0) { missing('marketing.listening.maxExamples', 'say how many examples may be shown'); return; }
  // Every other cell of the export is treated as something that must not come out.
  const cells = rows.flatMap((r) => Object.entries(r).filter(([k]) => !['date', 'theme', 'paraphrase'].includes(k)).map(([, v]) => v))
    .filter((v) => v.length > 2).map((v) => joined(words(v))).filter((v) => v.trim());
  const numbered = rows.map((r, i) => ({ ...r, row: i + 2 }));
  const label = (theme) => {
    const clean = isText(theme) ? theme.replace(NAMES, '').trim() : '';
    if (!clean) return '(no theme)';
    const short = words(clean).length < RUN && clean.length <= LABEL;
    const said = words(clean);
    // A short label is often a word of a post ("price"): it is withheld only when it reads as a post.
    return short && !cells.includes(joined(said)) ? clean : '(a theme that reads as a post)';
  };
  const dates = rows.map((r) => r.date).filter(isDay).sort();
  note(`${rows.length} post(s)${dates.length ? ` from ${dates[0]} to ${dates.at(-1)}` : ''}`);
  const themes = Map.groupBy(numbered, (r) => label(r.theme));
  for (const [theme, group] of [...themes].sort((a, b) => b[1].length - a[1].length)) {
    note(`${theme}: ${group.length}`);
    const written = group.map((r) => ({ row: r.row, text: (r.paraphrase ?? '').replace(NAMES, '').trim(), post: r.text })).filter((w) => w.text);
    const safe = written.filter((w) => isText(w.post) && words(w.post).length && !quotes(w.text, cells));
    const held = written.filter((w) => !safe.includes(w)).map((w) => w.row);
    if (held.length) note(`  ${held.length} example(s) withheld, row(s) ${held.join(', ')}: too close to a post, or no post in "text" to compare with`);
    for (const example of [...new Set(safe.map((w) => w.text))].slice(0, max)) note(`  e.g. ${example}`);
    if (theme.startsWith('(')) note(`  row(s) ${group.map((r) => r.row).join(', ')}`);
  }
});
