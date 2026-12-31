#!/usr/bin/env node
// Is every audience segment a rule with graded evidence, and may you mail the ones you mail?
//
//   node check-segments.mjs [--segments marketing/segments.json] [--root <project>]
//
// { "segments": [ { "id", "rule", "size", "sizeSource", "sizeOn", "grade": "A".."E", "synthetic",
// "mailing", "consentBasis" } ] }. markets.eu is read from .emberdoor/compliance/profile.json.
import { check, isDay, isNumber, isStated, isText, profileFact } from '../lib/inputs.mjs';

check(import.meta.url, {
  title: 'audience segments',
  values: ['segments'],
  notCovered: 'whether a consent basis is valid in law (emberdoor-legal), and whether a grade was given fairly.',
}, ({ args, root, config, json, found, missing }) => {
  const name = args.segments ?? config.paths?.segments ?? 'marketing/segments.json';
  const doc = json(name);
  if (!doc) return;
  if (!Array.isArray(doc.segments) || !doc.segments.length) { missing(name, 'has no "segments"'); return; }
  const eu = profileFact(root, 'markets.eu');
  for (const s of doc.segments) {
    const at = s?.id ?? '(no id)';
    if (!isText(s?.id) || !isText(s.rule)) found(at, 'needs an "id" and a selection "rule"');
    if (!isNumber(s?.size) || !isText(s.sizeSource) || !isDay(s.sizeOn)) found(at, 'the size needs a number, a source and a day');
    if (![undefined, true, false].includes(s?.synthetic)) missing(at, `"synthetic" is ${JSON.stringify(s.synthetic)}: say true or false`);
    else if (s?.synthetic === true) found(at, 'the evidence is synthetic: this input cannot carry a grade');
    else if (!/^[A-E]$/.test(s?.grade ?? '')) found(at, 'has no evidence grade from A to E');
    if (typeof s?.mailing !== 'boolean') { missing(at, 'say "mailing" as true or false'); continue; }
    if (!s.mailing) continue;
    if (eu === 'unknown') missing(at, 'is mailed, and the profile does not say whether markets.eu applies');
    else if (eu && !isStated(s.consentBasis)) found(at, 'is mailed in the EU and records no consent basis');
  }
});
