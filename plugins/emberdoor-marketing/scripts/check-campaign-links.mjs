#!/usr/bin/env node
// Are the campaign links tagged, written one way, and free of personal data?
//
//   node check-campaign-links.mjs --links <any text file with the links> [--root <project>]
//
// Config marketing.utmMediums: the values utm_medium may take. The consent basis of the segments you
// mail is the fifth check of M25: check-segments.mjs.
import { check } from '../lib/inputs.mjs';
import { missingTags } from '../lib/utm.mjs';

const PERSONAL = [/[^\s@]+@[^\s@]+\.[a-z]{2,}/i, /(?:\d[\s().+-]?){9,}/];

check(import.meta.url, {
  title: 'campaign links',
  values: ['links'],
  notCovered: 'names and other personal data that look like ordinary words, and what the analytics property really received.',
}, ({ args, config, file, found, missing }) => {
  if (!args.links) { missing('--links', 'no file of links was given'); return; }
  const text = file(args.links);
  if (text === null) return;
  const links = [...new Set(text.match(/https?:\/\/[^\s"'<>,;)\]]+/gi) ?? [])];
  if (!links.length) missing(args.links, 'holds no link');
  const mediums = config.utmMediums;
  if (!mediums?.length) missing('marketing.utmMediums', 'say which values utm_medium may take: none is assumed');
  const spellings = new Map();
  for (const link of links) {
    let url;
    try { url = new URL(link.replaceAll('&amp;', '&')); } catch { missing(link, 'is not a readable address'); continue; }
    for (const name of missingTags(url)) found(link, `[tags] no ${name}`);
    for (const [name, value] of url.searchParams) {
      if (!name.startsWith('utm_')) continue;
      if (value !== value.toLowerCase()) found(link, `[case] ${name}=${value} is not written in lower case`);
      const key = `${name} ${value.toLowerCase()}`;
      spellings.set(key, new Set([...(spellings.get(key) ?? []), value]));
      if (PERSONAL.some((p) => p.test(value))) found(`link with ${name}`, `[personal-data] the value of ${name} looks like personal data`);
      if (name === 'utm_medium' && mediums?.length && !mediums.includes(value)) found(link, `[medium] "${value}" is not in marketing.utmMediums`);
    }
  }
  for (const [key, values] of spellings) if (values.size > 1) found(key.split(' ')[0], `[case] ${[...values].join(' and ')} differ only by case, and are counted apart`);
});
