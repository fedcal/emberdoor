#!/usr/bin/env node
// Emberdoor: signs of a default, generated look, as advice that expires.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage:
//   node check-look.mjs <folder or file> [more ...] [--direction direction.md] [--rules rules.json]
//   node check-look.mjs --validate [--rules rules.json]
//
//   --direction   the approved record; its "Kept on purpose" list switches rules off, each with a reason
//   --rules       use this list in place of data/look-rules.json
//   --today       the day to judge expiry by, for tests (YYYY-MM-DD)
//
// The rules are data: id, reason, source, date, expiry, advisory. A rule past its expiry is not applied and
// is reported. A colour rule gives way to a brand colour of the same hue (`--brand-seed`).
//
// Exit codes: 0 the sources were read, whatever was found and even when every rule has expired; 2 they were not.
// A sign is an opinion, so it never gives 1. Only --validate does, for a rule with no source, no expiry or
// another part missing.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { isDay } from '../../../lib/plain-values.mjs';
import { visibleLine } from '../../../lib/printable.mjs';
import { buildThemes, isMain, resolve } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { parseRecord, readDay, readLanguages, readSmall } from './direction-record.mjs';
import { DETECTORS, brandHasIt } from './look-detectors.mjs';
import { readSources } from './read-sources.mjs';

const SHIPPED = new URL('../data/look-rules.json', import.meta.url);
const LONGEST_LIFE_DAYS = 366;
const SHOWN = 3;

/** What to add to a message about a day that is there and is not one. */
const saying = (v) => (typeof v === 'string' && v && !isDay(v) ? ` (it says ${v})` : '');
const says = (v) => typeof v === 'string' && v.trim().split(/\s+/).filter((w) => /\p{L}/u.test(w)).length >= 3;

/** What one rule lacks, in words; an empty list when it is complete. */
export function faultsOf(rule, today) {
  const faults = [];
  if (!/^[a-z][a-z0-9]{0,30}(?:-[a-z0-9]{1,30}){0,5}$/.test(rule.id ?? '')) faults.push('its id is not lower-case words joined by hyphens');
  if (!says(rule.reason)) faults.push('no reason');
  if (!says(rule.sign)) faults.push('it does not say what the sign is');
  const sources = Array.isArray(rule.source) ? rule.source : [];
  if (sources.length === 0) faults.push('no source');
  if (sources.some((s) => !/^https:\/\/\S{4,500}$/.test(s?.url ?? '') || !s.title || !isDay(s.read))) faults.push(`a source needs a title, an https address and the day it was read${saying(sources.map((s) => s?.read).find((v) => saying(v)))}`);
  if (!isDay(rule.date) || readDay(rule.date) > today) faults.push(`no date, or a date in the future${saying(rule.date)}`);
  if (!isDay(rule.expiry)) faults.push(`no expiry${saying(rule.expiry)}`);
  else if (isDay(rule.date)) {
    const days = (readDay(rule.expiry) - readDay(rule.date)) / 86400000;
    if (days <= 0 || days > LONGEST_LIFE_DAYS) faults.push(`its expiry must come after its date and within ${LONGEST_LIFE_DAYS} days of it`);
  }
  if (rule.advisory !== true) faults.push('"advisory" must be true: a look is never a reason to stop a build');
  if (!Object.hasOwn(DETECTORS, rule.detect?.kind ?? '')) faults.push(`no detector called "${rule.detect?.kind ?? ''}"`);
  return faults;
}

function readRules(file, today) {
  const { rules } = JSON.parse(readFileSync(file ?? SHIPPED, 'utf8'));
  if (!Array.isArray(rules) || rules.length === 0) throw new Error('the rule file holds no rules');
  const ids = rules.map((r) => r?.id);
  const faults = rules.flatMap((r, i) => [...faultsOf(r ?? {}, today), ...(ids.indexOf(r?.id) < i ? ['its id is used twice'] : [])].map((f) => `INVALID  ${r?.id ?? `rule ${i + 1}`}: ${f}`));
  return { rules, faults };
}

const expired = (rule, today) => rule.expiry < today.toISOString().slice(0, 10);

/** The rules a project keeps on purpose, and the lines that switch nothing off. */
function readKept(file, rules) {
  if (!file) return { off: new Map(), refused: [] };
  const { kept } = parseRecord(readSmall(file), readLanguages());
  const known = (k) => rules.some((r) => r.id === k.id);
  return {
    off: new Map(kept.filter((k) => known(k) && says(k.reason)).map((k) => [k.id, k.reason])),
    refused: kept.filter((k) => !known(k) || !says(k.reason)).map((k) => `NOT SWITCHED OFF  ${k.id}: ${known(k) ? 'write the reason after it, in at least three words' : 'no rule has this name'}`),
  };
}

function describe(rule, places) {
  const more = places.length > SHOWN ? `, and ${places.length - SHOWN} more` : '';
  return [
    visibleLine(`LOOK  ${rule.id}: ${rule.sign}`),
    `      where: ${visibleLine(places.slice(0, SHOWN).join('; '))}${more}`,
    `      why: ${visibleLine(rule.reason)}`,
    ...(rule.ask ? [`      ask: ${visibleLine(rule.ask)}`] : []),
    `      source: ${visibleLine(rule.source.map((s) => s.url).join(' '))}`,
    `      to keep it: add "- ${visibleLine(rule.id)}: your reason" under "Kept on purpose" in the direction record`,
  ].join('\n');
}

function look(opts, today) {
  const { rules, faults } = readRules(opts.rules, today);
  if (faults.length) throw new Error(`the rule file is not valid: ${faults.join('; ')}`);
  const { off, refused } = readKept(opts.direction, rules);
  const sources = readSources(opts.paths);
  if (sources.pages.length + sources.stylesheets.length === 0) throw new Error(`no template or stylesheet was read${sources.unmeasured.length ? `: ${sources.unmeasured.join('; ')}` : ''}`);
  const tokens = buildThemes(sources.declarations.filter((d) => d.name.startsWith('--'))).themes.get('default');
  const seed = resolve(tokens, '--brand-seed').value;

  const lines = [...refused, ...sources.notes.map((n) => `note: ${n}`)].map((l) => visibleLine(l));
  let applied = 0;
  let found = 0;
  let past = 0;
  for (const rule of rules) {
    if (expired(rule, today)) { past += 1; lines.push(visibleLine(`EXPIRED  ${rule.id}: not applied since ${rule.expiry}; renew it with a source read again, or remove it`)); continue; }
    if (off.has(rule.id)) { lines.push(visibleLine(`OFF  ${rule.id}: ${off.get(rule.id)}`)); continue; }
    if (brandHasIt(seed, rule.detect)) { lines.push(visibleLine(`BRAND  ${rule.id}: not applied, the brand colour ${seed} has this hue`)); continue; }
    applied += 1;
    const places = [...new Set(DETECTORS[rule.detect.kind](sources, rule.detect, tokens))];
    if (places.length) { found += 1; lines.push(describe(rule, places)); }
  }
  lines.push(`read ${sources.pages.length} templates and ${sources.stylesheets.length} stylesheets; ${applied} of ${rules.length} rules applied, ${found} signs found`);
  lines.push('These are opinions with a date, not faults. A page with none of them can still be dull, and one with all of them can be right.');
  if (past === rules.length) lines.push('every rule has expired, so nothing was looked for: this run says nothing about the look');
  return { lines, unmeasured: sources.unmeasured };
}

function parseArgs(args) {
  const opts = { paths: [], direction: null, rules: null, validate: false, today: undefined };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--validate') opts.validate = true;
    else if (['--direction', '--rules', '--today'].includes(a)) {
      if (args[i + 1] === undefined) throw new Error(`${a} needs a value`);
      opts[a.slice(2)] = args[i += 1];
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.paths.push(a);
  }
  if (!opts.validate && opts.paths.length === 0) throw new Error('usage: check-look.mjs <folder or file> [more ...] [--direction direction.md] [--rules rules.json] | --validate');
  return opts;
}

function main(argv) {
  try {
    const opts = parseArgs(argv.slice(2));
    const today = readDay(opts.today);
    if (opts.validate) {
      const { rules, faults } = readRules(opts.rules, today);
      faults.forEach((f) => console.error(visibleLine(f)));
      rules.filter((r) => !faults.length && expired(r, today)).forEach((r) => console.log(visibleLine(`EXPIRED  ${r.id}: since ${r.expiry}`)));
      if (!faults.length) console.log(`${rules.length} rules, each with a reason, a source, a date and an expiry`);
      return faults.length ? 1 : 0;
    }
    const { lines, unmeasured } = look(opts, today);
    lines.forEach((l) => console.log(l));
    unmeasured.forEach((u) => console.error(visibleLine(`NOT MEASURED  ${u}`)));
    return unmeasured.length ? 2 : 0;
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
