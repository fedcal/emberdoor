#!/usr/bin/env node
// Emberdoor: is a direction record complete, concrete and approved by a person?
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage: node check-direction.mjs <direction.md> [--draft] [--words words.json]
//
//   --draft   judge the answers only; the missing approval is printed and does not count
//   --words   more words, or another language: { "de": { "function": [...], "generic": [...] } }
//   --today   the day to judge dates by, for tests (YYYY-MM-DD)
//
// It finds an empty answer, an answer made only of the generic words it knows, more than one action or memorable
// element, the same answer given twice, and a record that no person approved. It cannot tell a good
// answer from a poor one, and it cannot know who typed the approval.
//
// Exit codes: 0 clean, 1 findings, 2 could not measure (no record, no known field, a language with no word list).

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { FIELDS, concreteWords, normalised, parseRecord, readApproval, readDay, readLanguages, readSmall, writtenText } from './direction-record.mjs';

const ONE_ONLY = ['action', 'memorable'];

/** Findings and unmeasured parts of a parsed record. */
export function judgeRecord(record, languages) {
  const language = languages[record.language];
  const labels = language?.fields ? language : languages.en;
  const answers = FIELDS.map((id) => ({ id, title: labels.fields[id].title, question: labels.fields[id].question, text: writtenText(record.fields[id]?.text ?? ''), items: record.fields[id]?.items ?? 0 }));
  const ask = (a) => `${labels.ask}: ${a.question}`;
  const findings = [];
  for (const a of answers) {
    if (!a.text) { findings.push(`EMPTY  ${a.title}. ${ask(a)}`); continue; }
    if (language && concreteWords(a.text, language).length === 0) findings.push(`GENERIC  ${a.title}: "${a.text.slice(0, 80)}" would fit any business. ${ask(a)}`);
    if (ONE_ONLY.includes(a.id) && a.items > 1) findings.push(`MORE THAN ONE  ${a.title}: ${a.items} are listed. Keep the first that matters and drop the rest. ${ask(a)}`);
  }
  const seen = new Map();
  for (const a of answers.filter((x) => x.text)) {
    const key = normalised(a.text);
    if (seen.has(key)) findings.push(`SAME ANSWER  "${seen.get(key)}" and "${a.title}" say the same thing. ${ask(a)}`);
    else seen.set(key, a.title);
  }
  const unmeasured = language ? [] : [`generic words: no word list for language "${record.language}"; add one with --words`];
  return { findings, unmeasured };
}

function parseArgs(args) {
  const opts = { file: null, draft: false, words: null, today: undefined };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--draft') opts.draft = true;
    else if (a === '--words' || a === '--today') {
      if (args[i + 1] === undefined) throw new Error(`${a} needs a value`);
      opts[a.slice(2)] = args[i += 1];
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else if (opts.file) throw new Error('one record at a time');
    else opts.file = a;
  }
  if (!opts.file) throw new Error('usage: check-direction.mjs <direction.md> [--draft] [--words words.json]');
  return opts;
}

function main(argv) {
  try {
    const opts = parseArgs(argv.slice(2));
    const today = readDay(opts.today);
    const languages = readLanguages(opts.words ? JSON.parse(readFileSync(opts.words, 'utf8')) : {});
    const record = parseRecord(readSmall(opts.file), languages);
    if (Object.keys(record.fields).length === 0) throw new Error(`${opts.file} has none of the five sections; references/record.md shows them`);
    const { findings, unmeasured } = judgeRecord(record, languages);
    const approval = readApproval(record.approval, today);
    const missing = 'NOT APPROVED  no person, past date and words after "Approved by:"; write no code for this page yet';
    if (!approval && !opts.draft) findings.push(missing);
    findings.forEach((f) => console.error(visibleLine(f)));
    unmeasured.forEach((u) => console.error(visibleLine(`NOT MEASURED  ${u}`)));
    if (!approval && opts.draft) console.log(missing);
    if (approval) console.log(visibleLine(`approved by ${approval.person} on ${approval.date}: ${approval.words}`));
    if (!findings.length && !unmeasured.length) console.log('five answers, none empty. Whether they are concrete, and the right ones, is for a person to say.');
    return findings.length ? 1 : unmeasured.length ? 2 : 0;
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
