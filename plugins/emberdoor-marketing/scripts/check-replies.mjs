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
import { DATE, PERIOD, PRICE, RETURNS_NOUN, STRONG_TERM, WEAK_TERM, declaredVersion, withoutCode } from '../lib/statements.mjs';

const CLAIMS = [
  ['a price', (t) => PRICE.test(t)],
  ['a refund term', (t) => STRONG_TERM.test(t)],
  // A period alone is no claim: "five years with us" promises nothing.
  ['a period', (t) => PERIOD.test(t) && [STRONG_TERM, WEAK_TERM, RETURNS_NOUN].some((re) => re.test(t))],
  ['a date', (t) => DATE.test(t)],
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
    const text = withoutCode(d.text);
    const stated = CLAIMS.filter(([, states]) => states(text)).map(([what]) => what);
    if (d.source === 'none') { if (stated.length) found(at, `states ${stated.join(' and ')} with no source`); continue; }
    if (/^https?:\/\//i.test(d.source)) continue;
    const [, file, version] = /^(.*?)(?:@([\w.-]*\w))?$/u.exec(d.source);
    let cited;
    try { cited = fs.readFileSync(path.resolve(root, file), 'utf8'); } catch { found(at, `cites ${file}, which does not exist or cannot be read`); continue; }
    const declared = declaredVersion(cited);
    if (version === undefined) { if (declared !== undefined) found(at, `cites ${file} and no version; the file is at version ${declared}`); }
    else if (declared === undefined) missing(at, `${file} has no "version:" line, so @${version} cannot be checked`);
    else if (declared !== version) found(at, `cites ${file}@${version}, the file is at version ${declared}`);
  }
});
