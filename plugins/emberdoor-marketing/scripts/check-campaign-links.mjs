#!/usr/bin/env node
// Are the campaign links tagged, written one way, and free of personal data?
//
//   node check-campaign-links.mjs --links <any text file with the links> [--root <project>]
//
// Config marketing.utmMediums: the values utm_medium may take. The consent basis of the segments you
// mail is the fifth check of M25: check-segments.mjs.
import { check } from '../lib/inputs.mjs';
import { missingTags } from '../lib/utm.mjs';

const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
// A telephone number has nine digits or more and is written as one: a leading + or separators. A date
// and a bare campaign number are neither; fifteen digits is the longest a number is taken to be. utm_id is a number by definition.
function phone(name, value) {
  const runs = value.replace(/\d{4}-\d{2}-\d{2}|(?<!\d)20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!\d)/g, '#').match(/(?:\+|^\s)?\d[\d\s().-]*\d/g) ?? [];
  return name !== 'utm_id' && runs.some((run) => run.replace(/\D/g, '').length >= 9 && run.replace(/\D/g, '').length <= 15 && /[+\s().-]/.test(run));
}
const personal = (name, value) => EMAIL.test(value) || phone(name, value);

check(import.meta.url, {
  title: 'campaign links',
  values: ['links'],
  notCovered: 'a telephone number written bare, with no + or separator, names and other personal data that look like ordinary words, and what the analytics property really received.',
}, ({ args, config, file, found, missing }) => {
  if (!args.links) { missing('--links', 'no file of links was given'); return; }
  const text = file(args.links);
  if (text === null) return;
  // A link is named by its line and never printed: it may hold the very data the check looks for.
  const links = new Map();
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    for (const link of line.match(/https?:\/\/[^\s"'<>,;)\]]+/gi) ?? []) if (!links.has(link)) links.set(link, `line ${i + 1}`);
  }
  if (!links.size) missing(args.links, 'holds no link');
  const mediums = config.utmMediums;
  if (!mediums?.length) missing('marketing.utmMediums', 'say which values utm_medium may take: none is assumed');
  const spellings = new Map();
  for (const [link, at] of links) {
    let url;
    try { url = new URL(link.replaceAll('&amp;', '&')); } catch { missing(at, 'is not a readable address'); continue; }
    for (const name of missingTags(url)) found(at, `[tags] no ${name}`);
    for (const [name, value] of url.searchParams) {
      if (!name.startsWith('utm_')) continue;
      if (personal(name, value)) { found(at, `[personal-data] the value of ${name} looks like personal data`); continue; }
      if (value !== value.toLowerCase()) found(at, `[case] ${name}=${value} is not written in lower case`);
      const key = `${name} ${value.toLowerCase()}`;
      spellings.set(key, new Set([...(spellings.get(key) ?? []), value]));
      if (name === 'utm_medium' && mediums?.length && !mediums.includes(value)) found(at, `[medium] "${value}" is not in marketing.utmMediums`);
    }
  }
  for (const [key, values] of spellings) if (values.size > 1) found(key.split(' ')[0], `[case] ${[...values].join(' and ')} differ only by case, and are counted apart`);
});
