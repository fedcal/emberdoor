#!/usr/bin/env node
// What is being said, as counts by theme. No handle, no post and no profile link is printed.
//
//   node listen.mjs --export <posts.csv> [--root <project>]
//
// Columns: date, theme, and optionally paraphrase (your own words). Other columns are ignored.
// marketing.listening.maxExamples: how many paraphrases per theme may be shown.
import { check, isText } from '../lib/inputs.mjs';

const NAMES = /@[\p{L}\p{N}_.-]+|https?:\/\/\S+/gu;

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
  const private_ = new Set(rows.flatMap((r) => Object.entries(r).filter(([k]) => !['date', 'theme', 'paraphrase'].includes(k)).map(([, v]) => v.toLowerCase())).filter((v) => v.length > 2));
  const themes = Map.groupBy(rows, (r) => (isText(r.theme) ? r.theme.replace(NAMES, '').trim() : '(no theme)'));
  const dates = rows.map((r) => r.date).sort();
  note(`${rows.length} post(s) from ${dates[0]} to ${dates.at(-1)}`);
  for (const [theme, posts] of [...themes].sort((a, b) => b[1].length - a[1].length)) {
    note(`${theme}: ${posts.length}`);
    const safe = [...new Set(posts.map((p) => (p.paraphrase ?? '').replace(NAMES, '').trim()))]
      .filter((t) => t && ![...private_].some((v) => t.toLowerCase().includes(v)));
    for (const example of safe.slice(0, max)) note(`  e.g. ${example}`);
  }
});
