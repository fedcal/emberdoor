#!/usr/bin/env node
// Does every automated message have an owner, a way to stop it, a consent basis and a claim ledger?
//
//   node check-lifecycle.mjs [--register marketing/lifecycle.json] [--root <project>]
//
// { "messages": [ { "id", "trigger", "segment", "consentBasis", "template", "claimLedger",
// "frequencyCap", "stop", "owner" } ] }. markets.eu is read from the compliance profile.
import fs from 'node:fs';
import path from 'node:path';
import { check, isStated, isText, profileFact } from '../lib/inputs.mjs';

check(import.meta.url, {
  title: 'lifecycle messages',
  values: ['register'],
  notCovered: 'whether a consent basis is valid, and whether the sending tool really stops.',
}, ({ args, root, json, found, missing }) => {
  const name = args.register ?? 'marketing/lifecycle.json';
  const doc = json(name);
  if (!doc) return;
  if (!Array.isArray(doc.messages) || !doc.messages.length) { missing(name, 'has no "messages"'); return; }
  const eu = profileFact(root, 'markets.eu');
  if (eu === 'unknown') missing('consent basis', 'the profile does not say whether markets.eu applies');
  const exists = (f) => isText(f) && fs.existsSync(path.resolve(root, f));
  for (const m of doc.messages) {
    const at = m?.id ?? '(no id)';
    for (const k of ['trigger', 'segment', 'frequencyCap']) if (!isText(String(m?.[k] ?? ''))) found(at, `has no ${k}`);
    if (!isText(m?.stop)) found(at, 'has no stop mechanism');
    if (!isText(m?.owner)) found(at, 'has no owner');
    if (eu === true && !isStated(m?.consentBasis)) found(at, 'markets.eu applies and no consent basis is recorded');
    if (!exists(m?.template)) found(at, 'the template file does not exist');
    if (!exists(m?.claimLedger)) found(at, 'the template has no claim ledger');
  }
});
