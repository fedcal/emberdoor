#!/usr/bin/env node
// What is being said, as counts by theme. No handle, no post and no profile link is printed.
//
//   node listen.mjs --export <posts.csv> [--root <project>]
//
// Columns: date, theme, and optionally paraphrase (your own words). Other columns are ignored.
// marketing.listening.maxExamples: how many paraphrases per theme may be shown. One that shares a run
// of five words with any other cell, or is itself a run of words of one, is withheld and counted.
import { check, isText } from '../lib/inputs.mjs';

const NAMES = /@[\p{L}\p{N}_.-]+|https?:\/\/\S+/gu;
const RUN = 5;

/** The words of a text, lower case, joined so that a run of words can be searched for whole. */
const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const joined = (list) => ` ${list.join(' ')} `;

/** True when nothing of the other cells shows in the paraphrase. With nothing to compare it is false. */
function isOwnWords(paraphrase, posts) {
  if (!posts.length) return false;
  const said = words(paraphrase);
  const runs = said.length < RUN ? [joined(said)] : said.slice(RUN - 1).map((_, i) => joined(said.slice(i, i + RUN)));
  return !posts.some((post) => runs.some((run) => post.includes(run)));
}

check(import.meta.url, {
  title: 'listening digest',
  values: ['export'],
  notCovered: 'who said it, what was not exported, and whether a theme was assigned well.',
}, ({ args, config, csv, missing, note }) => {
  if (!args.export) { missing('--export', 'no dated export was given, and this script reads no connector'); return; }
  const rows = csv(args.export, ['date', 'theme']);
  if (!rows) return;
  const max = config.listening?.maxExamples;
  if (!Number.isInteger(max) || max < 0) { missing('marketing.listening.maxExamples', 'say how many examples may be shown'); return; }
  // Every other cell of the export is treated as something that must not come out.
  const others = rows.flatMap((r) => Object.entries(r).filter(([k]) => !['date', 'theme', 'paraphrase'].includes(k)).map(([, v]) => v));
  const posts = others.filter((v) => v.length > 2).map((v) => joined(words(v)));
  const themes = Map.groupBy(rows, (r) => (isText(r.theme) ? r.theme.replace(NAMES, '').trim() : '(no theme)'));
  const dates = rows.map((r) => r.date).sort();
  note(`${rows.length} post(s) from ${dates[0]} to ${dates.at(-1)}`);
  for (const [theme, group] of [...themes].sort((a, b) => b[1].length - a[1].length)) {
    note(`${theme}: ${group.length}`);
    const written = [...new Set(group.map((r) => (r.paraphrase ?? '').replace(NAMES, '').trim()))].filter(Boolean);
    const short = (t) => posts.some((post) => post.trim() && joined(words(t)).includes(post));
    const safe = written.filter((t) => isOwnWords(t, posts) && !short(t));
    if (safe.length < written.length) note(`  ${written.length - safe.length} example(s) withheld: too close to a post, or nothing to compare with`);
    for (const example of safe.slice(0, max)) note(`  e.g. ${example}`);
  }
});
