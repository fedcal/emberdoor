#!/usr/bin/env node
// Does every drafted public reply that states a price, a refund term or a date cite its source?
//
//   node check-replies.mjs [--drafts marketing/replies.json] [--root <project>]
//
// { "drafts": [ { "id", "text", "source": "<file>@<version>" | "<documentation page>" | "none",
// "supportCase": false } ] }. It posts nothing: a person posts.
import fs from 'node:fs';
import path from 'node:path';
import { check, isText } from '../lib/inputs.mjs';

const CLAIMS = [
  ['a price', /(?:[€$£]\s?\d|\d\s?(?:€|EUR\b|USD\b|GBP\b|euros?\b))/iu],
  ['a refund term', /\b(refunds?|money[\s-]back|rimbors\w*|recesso)\b/iu],
  ['a date', /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/iu],
];

check(import.meta.url, {
  title: 'public reply drafts',
  values: ['drafts'],
  notCovered: 'whether the cited source says what the reply says. Posting stays with a person, behind the connector gate.',
}, ({ args, root, json, found, missing, note }) => {
  const name = args.drafts ?? 'marketing/replies.json';
  const doc = json(name);
  if (!doc) return;
  if (!Array.isArray(doc.drafts) || !doc.drafts.length) { missing(name, 'has no "drafts"'); return; }
  for (const d of doc.drafts) {
    const at = d?.id ?? '(no id)';
    if (!isText(d?.text) || !isText(d.source)) { found(at, 'needs a "text" and a "source" ("none" when there is none)'); continue; }
    if (d.supportCase === true) note(`${at} is a support case: hand it to support`);
    const stated = CLAIMS.filter(([, re]) => re.test(d.text)).map(([what]) => what);
    if (d.source === 'none') { if (stated.length) found(at, `states ${stated.join(' and ')} with no source`); continue; }
    if (/^https?:\/\//i.test(d.source)) continue;
    const file = d.source.replace(/@[\w.-]+$/, '');
    if (!fs.existsSync(path.resolve(root, file))) found(at, `cites ${file}, which does not exist`);
  }
});
