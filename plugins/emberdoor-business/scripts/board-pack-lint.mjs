#!/usr/bin/env node
/**
 * board-pack-lint — can the board see what it is asked, where each figure comes from, and who disagrees?
 *
 *   node board-pack-lint.mjs <pack.md> [--root <dir>] [--json]
 *
 * The pack is one Markdown file in the form of skills/prepare-board-pack/templates/board-pack.md, in English or
 * Italian: what happened since the last meeting, decisions asked, figures, objectives, risks, dissent. Each entry
 * carries its labels, each figure its source and day, and a figure said anywhere else is one of those. A link to a
 * file of the project must find it; one that leads out of the project is refused before the disk is asked.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no file, one that cannot be read, one
 * with none of the six parts, or one too long. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { HEAD, PARTS, dayOf, hole, links, nobody, noneOf, pieces, placeOf, plain, readHead, readPack, sheetOf, stated, unanswered, unnumbered, untitled } from '../lib/board-pack.mjs';
import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { isDay } from '../lib/plain-values.mjs';
import { cut } from '../lib/printable.mjs';

const LIMIT = 'It does not open the sources, it does not compare the objectives with the registers, and it does not say that a figure is true or a decision right. The form is ours, not a legal requirement.';
const MAX_LINE = 10_000;
const MAX_TEXT = 2_000_000;
const NOT_YET = /^(?:not (?:yet )?measured|non (?:ancora )?misurat[oa])(?!\p{L})/iu;

const textOf = (e, name) => pieces(e, name).map((p) => p.text).join(' ').trim();
const answered = (e, name) => !unanswered(textOf(e, name));
const isYear = (f) => f.unit === null && f.readings.every((n) => Number.isInteger(n) && n >= 1900 && n <= 2100);
/** A year, or a count below ten, is no figure to look up. */
const small = (f) => isYear(f) || (f.unit === null && f.readings.every((n) => Number.isInteger(n) && n < 10));
/** "Customers: 2000" has a number. "Customers in 2026: many" has a year and no number. */
const counted = (text, title) => stated(text).some((f) => !title || !isYear(f)) || (title && stated(text.split(':').slice(1).join(':')).length > 0);

/** A day of the form. `when` says on which side of the meeting it stands. */
function checkDay(check, at, { name, day: when }, text, meeting) {
  if (hole(text)) return;
  const day = dayOf(text);
  if (!isDay(day)) { check.find('not-a-day', `${at} ${name} ${cut(day, 40)} is not a day of the calendar: write it as YYYY-MM-DD`); return; }
  if (!meeting) return;
  if (when === 'before' && day > meeting) check.find('day-after-meeting', `${at} ${name} ${day} is later than the meeting of ${meeting}: correct one of the two`);
  if (when === 'earlier' && day >= meeting) check.find('day-after-meeting', `${at} ${name} ${day} is not earlier than the meeting of ${meeting}: correct one of the two`);
  if (when === 'after' && day <= meeting) check.find('day-not-after-meeting', `${at} ${name} ${day} is not later than the meeting of ${meeting}: choose a later day`);
}

function checkHead(check, file, head) {
  const [meeting, last] = HEAD.map(({ name }) => head.find((h) => h.name === name && !unanswered(h.text)));
  if (!meeting) check.find('no-meeting-day', `${file} does not say the day of the meeting: write "Meeting: YYYY-MM-DD" under the title`);
  else checkDay(check, `${file}:${meeting.line}`, HEAD[0], meeting.text);
  const day = meeting && isDay(dayOf(meeting.text)) ? dayOf(meeting.text) : null;
  if (!last) check.find('no-last-meeting', `${file} does not say the day of the meeting before: write "Last meeting: YYYY-MM-DD", or "Last meeting: none"`);
  else if (!/^(?:none|nessuna)(?!\p{L})/iu.test(plain(last.text))) checkDay(check, `${file}:${last.line}`, HEAD[1], last.text, day);
  return day;
}

/** What is wrong with a link of a source, or null. The text decides first: a path that leaves the project is never looked up. */
function linkProblem({ root, folder }, target) {
  if (/^#|^(?!file:)[a-z][a-z\d+.-]+:/i.test(target)) return null;
  let rel = target.split('#')[0];
  try { rel = decodeURIComponent(rel); } catch { /* a lone % is part of the name */ }
  const places = [folder, ''].map((from) => placeOf(rel, from)).filter((p) => p);
  const outside = { rule: 'source-outside', what: `${cut(target, 200)}, which is outside the project: copy the file into it, or name the source in words` };
  if (!places.length) return outside;
  let left = false;
  for (const place of rel.trim() ? places : []) {
    let real;
    try { real = path.relative(root, fs.realpathSync(path.join(root, ...place))); } catch { continue; }
    if (!path.isAbsolute(real) && real.split(path.sep)[0] !== '..') return null;
    left = true;
  }
  return left ? outside : { rule: 'source-not-found', what: `${rel.trim() ? cut(rel, 200) : 'nothing'}, which is not there: correct the link, or name the source in words` };
}

/** A source that links to a file of the project must find it there, from the pack or from the root. */
function checkLinks(check, where, e) {
  for (const p of pieces(e, 'Source')) for (const { target } of links(p.text)) {
    const problem = linkProblem(where, target);
    if (problem) check.find(problem.rule, `${where.file}:${p.line} links to ${problem.what}`);
  }
}

function checkEntry(check, where, part, e, meeting) {
  const at = `${where.file}:${e.line}`;
  const waiting = NOT_YET.test(plain(textOf(e, 'Now')));
  if (untitled(textOf(e, 'title'))) check.find('entry-says-nothing', `${at} does not say what it is about: write it there`);
  const absent = part.labels.filter((l) => (!answered(e, l.name) || (l.person && nobody(textOf(e, l.name)))) && !(l.name === 'On' && waiting)).map((l) => l.name);
  if (absent.length) check.find('entry-lacks', `${at} lacks ${absent.join(', ')}: write ${absent.length > 1 ? 'each' : 'it'} on its own line under the entry`);
  for (const l of part.labels.filter((x) => x.day)) for (const p of pieces(e, l.name)) if (!unanswered(p.text)) checkDay(check, `${where.file}:${p.line}`, l, p.text, meeting);
  for (const name of part.counts ?? []) {
    const text = textOf(e, name);
    if (answered(e, name) && !hole(text) && !(name === 'Now' && waiting) && !counted(text, name === 'title')) check.find('no-figure', `${where.file}:${pieces(e, name)[0].line} has no number${name === 'title' ? '' : ` in ${name}`}: write it in digits, with its unit`);
  }
  if (part.name === 'Decisions asked' && answered(e, 'Options')) {
    const options = pieces(e, 'Options').flatMap((p) => p.text.split(';')).filter((o) => !unanswered(o));
    if (options.length < 2) check.find('one-option', `${where.file}:${pieces(e, 'Options')[0].line} has one option: add carrying on as today, with a ";" between the two`);
  }
  checkLinks(check, where, e);
}

/** The entries of a part, after the part itself: there, with something in it, or "None" with its reason. */
function checkPart(check, where, part, here, meeting) {
  if (!here.length) { check.find('part-missing', `${where.file} has no part "${part.name}": add it, and write "None: " and why if there is nothing to say`); return 0; }
  const entries = here.flatMap((s) => s.entries);
  const prose = here.flatMap((s) => s.prose).filter((p) => !p.heading);
  const none = noneOf(entries);
  const told = !part.labels.length && prose.some((p) => !unanswered(p.text));
  if ((!entries.length && !told) || (none && part.never)) {
    const table = prose.some((p) => p.text.startsWith('|')) ? '. A table is not read as entries' : '';
    check.find('part-empty', `${where.file}:${here[0].line} the part "${part.name}" has no entry: write one as "- "${part.never ? ', since a pack states at least one figure' : ', or "- None: " and why'}${table}`);
    return 0;
  }
  if (none) {
    if (unanswered(none.reason)) check.find('none-without-reason', `${where.file}:${none.line} says none and not why: add the reason after it`);
    return 0;
  }
  for (const e of entries) checkEntry(check, where, part, e, meeting);
  return entries.length;
}

/** The pieces of an entry whose figures need a source elsewhere: all but what its part lets stand. */
function open(part, e, none) {
  if (!part || none) return e.pieces;
  if (part.quoted) return [];
  const days = part.labels.filter((l) => l.day).map((l) => l.name);
  return e.pieces.filter((p) => !days.includes(p.name) && (!part.free.includes(p.name) || (p.name === 'Source' && p.goesOn && !p.item)));
}

/** Every figure that a pack states outside an entry with a source must be one that such an entry holds. */
function checkFigures(check, file, sections) {
  const none = PARTS.map((part) => noneOf(sections.filter((s) => s.part === part).flatMap((s) => s.entries))?.line);
  const sourced = sections.filter((s) => s.part?.sourced).flatMap((s) => s.entries).filter((e) => !none.includes(e.line));
  const holds = sheetOf(sourced.flatMap((e) => e.pieces.filter((p) => ['title', 'From', 'Target', 'Now'].includes(p.name))).flatMap((p) => stated(p.text)));
  const all = sections.flatMap((s) => [...s.prose, ...s.entries.flatMap((e) => open(s.part, e, none.includes(e.line)))]);
  for (const p of all.sort((a, b) => a.line - b.line)) {
    for (const f of stated(p.heading ? unnumbered(p.text) : p.text)) if (!small(f) && !holds(f)) check.find('figure-without-source', `${file}:${p.line} says ${f.written}, which no entry of Figures or Objectives holds: add it there with its source and day`);
  }
}

/** Why a text is too long to be read, or null. */
function tooLong(file, text) {
  if (text.length > MAX_TEXT) return `${file} has ${text.length} characters, more than ${MAX_TEXT}: keep the detail in files of its own, and give them as sources`;
  const rows = text.split(/\r\n?|\n/);
  const at = rows.findIndex((l) => l.length > MAX_LINE);
  return at < 0 ? null : `${file}:${at + 1} has ${rows[at].length} characters, more than ${MAX_LINE}: split it into shorter lines`;
}

function main(argv) {
  const at = argv.findIndex((a, i) => !a.startsWith('--') && argv[i - 1] !== '--root');
  const file = argv[at];
  const o = args(argv.filter((_, i) => i !== at), { values: ['root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: argv.includes('--json') });
  if (o.error || !file) { check.unmeasured(o.error ?? 'name the board pack first'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  let read;
  try { read = projectText(root, file); } catch (e) { read = { error: `${file} cannot be read (${e.code ?? e.message})` }; }
  if (read.error) { check.unmeasured(read.error); return done(); }
  const long = tooLong(file, read.text);
  if (long) { check.unmeasured(long); return done(); }
  const sections = readPack(read.text);
  if (!sections.some((s) => s.part)) { check.unmeasured(`${file} has none of the parts of a board pack (${PARTS.map((p) => p.name).join(', ')}), each under a heading such as "## Figures": start from the template of the skill prepare-board-pack`); return done(); }

  read.text.split(/\r\n?|\n/).forEach((text, i) => { if (hole(text)) check.find('not-filled-in', `${file}:${i + 1} still holds ${cut(hole(text), 60)}: write the answer in its place`); });
  const real = fs.realpathSync(root);
  const where = { file, root: real, folder: path.relative(real, path.dirname(fs.realpathSync(path.resolve(root, file)))) };
  const meeting = checkHead(check, file, readHead(sections));
  const counted = PARTS.map((part) => `${checkPart(check, where, part, sections.filter((s) => s.part === part), meeting)} in ${part.name}`);
  checkFigures(check, file, sections);
  check.fact(`entries read: ${counted.join(', ')}`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
