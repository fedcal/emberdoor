#!/usr/bin/env node
/**
 * insight-lint — does every insight of a study rest on words that people said, where it says they said them?
 *
 *   node insight-lint.mjs <study.json> [--root <dir>] [--json]
 *
 * The study file holds the plan, the sessions and the insights; its fields are in the skill `synthesise-interviews`.
 * An excerpt is found by the line of the transcript, or by a time written in it. Neither the excerpts nor the
 * transcripts are printed: they are personal data.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no study, a transcript that cannot be
 * read, or minimums nobody chose. Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { args, createCheck, projectText } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { isDay, isText } from '../lib/plain-values.mjs';

const LIMIT = 'It does not say that the insight follows from the excerpts, or that these people are like the others.';
const CODE = /^[A-Za-z]{1,3}-?\d{1,4}$/;
const TIME = /(?<!\d)(?:\d{1,2}:)?\d{1,2}:\d{2}(?!\d)/;
/** The value a message is about, when there is one. */
const saying = (v) => (isText(v) ? ` ${v}` : '');
const flat = (s) => s.normalize('NFC').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();

/** The text where the locator points: the line and those after it, or everything said from that time to the next one. */
function at(text, { line, time }) {
  const lines = text.split(/\r?\n/);
  if (Number.isInteger(line)) return line > 0 && line <= lines.length ? { first: flat(lines[line - 1]), rest: flat(lines.slice(line - 1).join('\n')) } : null;
  if (!isText(time)) return null;
  const from = lines.findIndex((l) => TIME.exec(l)?.[0] === time.trim());
  if (from === -1) return null;
  const next = lines.findIndex((l, i) => i > from && TIME.test(l));
  return { rest: flat(lines.slice(from, next === -1 ? undefined : next).join('\n')) };
}

export function located(text, excerpt) {
  const place = at(text, excerpt);
  const quote = flat(excerpt.quote);
  const start = place ? place.rest.indexOf(quote) : -1;
  return start !== -1 && (place.first === undefined || start < Math.max(1, place.first.length));
}

function checkPlan(check, root, study) {
  const plan = study.plan ?? {};
  for (const key of ['question', 'method', 'participantsWhy']) if (!isText(plan[key])) check.find('plan-incomplete', `plan.${key} is empty`);
  if (!(Number.isInteger(plan.participants) && plan.participants > 0)) check.find('plan-incomplete', 'plan.participants is not a number of people');
  if (!isText(plan.consentRecord) || !fs.existsSync(path.resolve(root, plan.consentRecord))) check.find('no-consent-record', 'plan.consentRecord does not point at the record of the consents');
  if (!isDay(plan.writtenOn)) check.find('plan-incomplete', `plan.writtenOn${saying(plan.writtenOn)} is not a day of the calendar, written YYYY-MM-DD`);
  for (const s of study.sessions) {
    if (!CODE.test(String(s?.participant))) check.find('names-a-person', `session ${study.sessions.indexOf(s) + 1}: write a code such as P1, never a name`);
    if (!isDay(s?.on)) check.find('session-without-day', `session ${study.sessions.indexOf(s) + 1} has no day: "on"${saying(s?.on)} is not a day of the calendar, written YYYY-MM-DD`);
    else if (isDay(plan.writtenOn) && s.on < plan.writtenOn) check.find('plan-after-session', `session ${study.sessions.indexOf(s) + 1} came before the plan`);
  }
}

function checkInsights(check, root, study, { minExcerpts, minParticipants }) {
  const texts = new Map();
  const transcript = (participant) => {
    if (!texts.has(participant)) {
      const session = study.sessions.find((s) => s?.participant === participant);
      const read = session && isText(session.transcript) ? projectText(root, session.transcript) : null;
      if (read?.error) check.unmeasured(`the transcript of session ${study.sessions.indexOf(session) + 1}: ${read.error}`);
      texts.set(participant, read);
    }
    return texts.get(participant);
  };
  for (const insight of study.insights) {
    const excerpts = Array.isArray(insight?.excerpts) ? insight.excerpts : [];
    let unread = false;
    const good = excerpts.filter((e, i) => {
      const read = isText(e?.quote) ? transcript(e.participant) : null;
      if (read?.error) { unread = true; return false; }
      if (!read) { check.find('no-session', `${insight.id}: excerpt ${i + 1} has no quote, or its participant has no session with a transcript`); return false; }
      const ok = located(read.text, e);
      if (!ok) check.find('not-in-the-transcript', `${insight.id}: excerpt ${i + 1} is not in the transcript at ${e.line ? `line ${e.line}` : `time ${e.time ?? '(none given)'}`}`);
      return ok;
    });
    const people = new Set(good.map((e) => e.participant)).size;
    const few = unread ? check.doubt : check.find;
    if (good.length < minExcerpts) few('too-few-excerpts', `${insight?.id}: ${good.length} excerpt(s) found, and you ask for ${minExcerpts}`);
    if (people < minParticipants) few('too-few-participants', `${insight?.id}: ${people} participant(s), and you ask for ${minParticipants}`);
  }
}

async function main([file, ...argv]) {
  const o = args(argv, { values: ['root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !file || file.startsWith('--')) { check.unmeasured(o.error ?? 'name the study file first'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const read = projectText(root, file);
  let study;
  try { study = JSON.parse(read.text); } catch { check.unmeasured(read.error ?? `${file} is not JSON`); return done(); }
  if (![study?.sessions, study?.insights].every((l) => Array.isArray(l) && l.length)) { check.unmeasured(`${file} needs at least one session and one insight`); return done(); }
  const min = kernel.config(root)?.research?.insights ?? {};
  if (![min.minExcerpts, min.minParticipants].every((n) => Number.isInteger(n) && n > 0)) { check.unmeasured('how many excerpts, from how many people, does an insight need? Set research.insights to {"minExcerpts": ..., "minParticipants": ...} in .emberdoor/config.json'); return done(); }
  checkPlan(check, root, study);
  checkInsights(check, root, study, min);
  check.fact(`${study.insights.length} insight(s), ${study.sessions.length} session(s)`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
