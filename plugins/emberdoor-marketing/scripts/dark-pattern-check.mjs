#!/usr/bin/env node
// Does a declared flow hold a pattern that pushes a person against their own choice?
//
//   node dark-pattern-check.mjs [--flows marketing/flows.json] [--root <project>] [--json]
//
// { "flows": { "signup": ["<step>"], "cancel": ["<step>"] },
//   "consents": [ { "id": "newsletter", "checkedByDefault": false } ],
//   "labels": [ "<words on a button or a link>" ] }
//
// Three patterns: leaving takes more steps than joining, a consent ticked in advance, words that shame the person
// for saying no (English and Italian, from data/dark-patterns.json and marketing.shamingPhrases). Each finding is
// also one signal.v1 for emberdoor-legal. It reads the description, not the product.
import fs from 'node:fs';
import { check, isObject, isText } from '../lib/inputs.mjs';

const plain = (s) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();

check(import.meta.url, {
  title: 'flow patterns',
  values: ['flows'],
  notCovered: 'what the product really shows, patterns other than these three, and any legal conclusion.',
}, ({ args, config, report, json, found, missing, note }) => {
  const name = args.flows ?? 'marketing/flows.json';
  const doc = json(name);
  if (!doc) return;
  const data = JSON.parse(fs.readFileSync(new URL('../data/dark-patterns.json', import.meta.url), 'utf8'));
  const { entry, exit } = data.compare;
  report.signals = [];
  const raise = (id, where, claim, asksFor) => {
    found(where, claim);
    if (report.signals.some((s) => s.id === id)) return;
    report.signals.push({
      schema: 'signal.v1', producedBy: 'dark-pattern-check.signals', id, domain: 'legal', suggestedOwner: 'emberdoor-legal',
      claim: claim.slice(0, 300), basis: 'observed', evidence: [{ kind: 'file', ref: name }],
      asksFor, urgency: 'before-release', trigger: 'dark-pattern-check.mjs, run over the declared flows',
    });
  };

  const steps = (flow) => (Array.isArray(doc.flows?.[flow]) && doc.flows[flow].length ? doc.flows[flow].length : null);
  const [into, out] = [steps(entry), steps(exit)];
  if (into === null || out === null) missing(name, `"flows" needs the steps of "${entry}" and of "${exit}"`);
  else if (out > into) raise('longer-exit', name, `"${exit}" takes ${out} steps and "${entry}" takes ${into}`, 'May leaving take more steps than joining here, and what must change?');

  if (!Array.isArray(doc.consents)) missing(name, '"consents" must be a list, empty when the product asks for none');
  else doc.consents.forEach((c, i) => {
    const id = isText(c?.id) ? c.id : `consent ${i + 1}`;
    if (!isObject(c) || typeof c.checkedByDefault !== 'boolean') missing(name, `${id}: "checkedByDefault" must be true or false`);
    else if (c.checkedByDefault) raise('pre-checked-consent', name, `the consent "${id}" is ticked in advance`, 'May this consent start ticked, and what counts as the person agreeing?');
  });

  if (!Array.isArray(doc.labels) || !doc.labels.every(isText)) { note('no "labels" list: the wording of buttons was not read'); return; }
  const phrases = [...data.shamingPhrases, ...(Array.isArray(config.shamingPhrases) ? config.shamingPhrases.filter(isText) : [])].map(plain);
  for (const label of doc.labels) {
    if (phrases.some((p) => plain(label).includes(p))) raise('confirm-shaming', name, `the words "${label.slice(0, 120)}" shame the person for saying no`, 'May the choice to refuse be worded this way?');
  }
});
