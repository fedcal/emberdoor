#!/usr/bin/env node
/**
 * check-incident: is the record of a security incident whole, and is any notification missed or judged by nobody?
 *
 *   node check-incident.mjs [--root <dir>] [--incident <row id>] [--json]
 *
 * Reads the registers incidents, incident-timeline, incident-evidence, evidence-handling and incident-notices under
 * .emberdoor/registers, and the periods in data/notification-deadlines.json. It writes nothing, sends nothing and
 * contacts nothing.
 *
 * EXIT CODES: 0 nothing to look at · 1 findings: a gap in the timeline, evidence with no fingerprint or a changed file, a
 * broken chain of hands, something erased before it was saved, a deadline missed or judged by nobody · 2 could not
 * measure: a register, a limit or a holiday file is absent. 1 wins over 2, and what was found is still printed, because
 * in an incident a deadline matters more than a complete answer.
 *
 * It is a calculator, never a ruling. The time is that of this computer. Node standard library only.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { dataProblems, judgeNotices } from '../lib/deadlines.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { custody, erasedTooEarly, futureTimes, timelineGaps } from '../lib/incident.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { printJson, visibleLine } from '../lib/printable.mjs';

const USAGE = 'usage: check-incident.mjs [--root <dir>] [--incident <row id>] [--json]';
const DATA = fileURLToPath(new URL('../data/notification-deadlines.json', import.meta.url));
const BOUNDARY = 'This compares what was written down. It does not say the incident is understood or over, that an entry is true, or that a notification is or is not due: a person judges that, with legal advice where needed. National law was not read and may set shorter periods.';
const REGISTERS = { incidents: 'incidents', timeline: 'incident-timeline', evidence: 'incident-evidence', handling: 'evidence-handling', notices: 'incident-notices' };
const SHAPE = ['wrong-value', 'missing-field', 'unknown-reference', 'silence-without-end', 'handed-to-nobody', 'closed-by-nobody', 'duplicate-id'];
/** Without these an incident has no beginning, no end or no name, and nothing can be counted from it. */
const CORE = ['id', 'detectedAt', 'state', 'closedAt'];
/** In the first hour nobody may have written who knew when. The periods are then counted from the first sign. */
const withoutAware = ({ awareAt, ...rest }) => rest;

function parse(argv) {
  const out = { root: '.', incident: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i + 1];
    if (argv[i] === '--json') out.json = true;
    else if (['--root', '--incident'].includes(argv[i]) && value !== undefined && !value.startsWith('--')) { out[argv[i].slice(2)] = value; i += 1; } else return { error: `${argv[i]} is not understood. ${USAGE}` };
  }
  return out;
}

/** What the user chose, and a question for each thing nobody chose. */
function choices(cfg, data, { root, kernel }) {
  const mine = cfg.security?.incidents ?? {};
  const asks = [];
  const known = data.regimes.map((r) => r.id);
  const maxMinutes = typeof mine.maxTimelineGapMinutes === 'number' && mine.maxTimelineGapMinutes > 0 ? mine.maxTimelineGapMinutes : null;
  if (maxMinutes === null) asks.push('For how many minutes may the timeline say nothing? (set security.incidents.maxTimelineGapMinutes in .emberdoor/config.json)');
  let regimes = Array.isArray(mine.regimes) && mine.regimes.length ? mine.regimes : null;
  if (!regimes || regimes.some((r) => r !== 'none' && !known.includes(r)) || (regimes.includes('none') && regimes.length > 1)) {
    asks.push(`Which notification rules could concern you: ${data.regimes.map((r) => `${r.id} (${r.about})`).join(', ')}, or none? (set security.incidents.regimes in .emberdoor/config.json)`);
    regimes = known; // nobody chose: show the periods of all of them, and answer 2
  }
  const regimesChosen = regimes === mine.regimes;
  let calendar = null;
  if (mine.businessHolidays !== undefined) {
    let got;
    try { got = kernel.parseHolidays(fs.readFileSync(path.resolve(root, String(mine.businessHolidays)))); } catch (e) { got = { ok: false, detail: e.code ?? e.message }; }
    if (!got.ok) asks.push(`the file of closed days cannot be read: ${got.detail ?? got.reason}`);
    else if (!got.value.covers) asks.push('the file of closed days does not say which years it covers: add a line such as "# covers: 2026-2027"');
    else calendar = kernel.createCalendar(got.value);
  }
  return { maxMinutes, regimes: regimes.filter((r) => r !== 'none'), regimesChosen, calendar, asks };
}

/** The copies in the project against their fingerprints. */
function changedFiles(evidence, root) {
  return evidence.filter((e) => e.file && e.sha256).flatMap((e) => {
    let now;
    try { now = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, e.file))).digest('hex'); } catch (err) {
      return err.code === 'ENOENT' ? [] : [{ id: e.id, rule: 'evidence-not-readable', message: `${e.file} cannot be read as one file (${err.code})` }];
    }
    return now === e.sha256.toLowerCase() ? [] : [{ id: e.id, rule: 'evidence-changed', message: `${e.file} is not the file whose fingerprint was recorded` }];
  });
}

function judgeIncident(incident, reg, { chosen, data, now, root, kernel }) {
  const { instant, normal } = kernel;
  const same = (a, b) => normal(String(a)) === normal(String(b));
  const of = (key) => reg[key].rows.filter((r) => r.incident !== undefined && same(r.incident, incident.id));
  const [timeline, evidence] = ['timeline', 'evidence'].map(of);
  // A notice nobody can read counts as not judged, so that its period is still printed.
  const unreadable = new Set(reg.notices.findings.filter((f) => SHAPE.includes(f.rule)).map((f) => f.id));
  const notices = of('notices').filter((n) => !unreadable.has(String(n.id)));
  const handling = reg.handling.rows.filter((h) => evidence.some((e) => same(e.id, h.evidence)));
  const readable = (keys) => keys.every((k) => !reg[k].findings.some((f) => SHAPE.includes(f.rule)));
  const skipped = [];
  // "Nobody judged it" is a finding only when the register that would hold the judgement was there.
  const there = (keys) => keys.every((k) => reg[k].rows.length || !reg[k].unmeasured.length);
  const part = (keys, what, fn) => {
    if (readable(keys)) return { ...fn(), certain: there(keys) };
    skipped.push(`${what} was not looked at, because a row above cannot be read: correct it first.`);
    return {};
  };
  const gaps = chosen.maxMinutes === null ? {} : part(['timeline'], 'The timeline', () => timelineGaps({ incident, timeline, now, maxMinutes: chosen.maxMinutes }, instant));
  const hands = part(['evidence', 'handling'], 'The chain of hands', () => ({ findings: [...custody({ evidence, handling }, instant), ...changedFiles(evidence, root)] }));
  const early = part(['timeline', 'evidence'], 'What was erased', () => erasedTooEarly({ incident, timeline, evidence }, instant));
  const due = { ...judgeNotices({ incident, notices, data, regimes: chosen.regimes, now }, { instant, calendar: chosen.calendar }), certain: chosen.regimesChosen && there(['notices']) };
  const future = part(['timeline', 'evidence', 'handling'], 'The order of times', () => ({ findings: futureTimes([incident, ...timeline, ...evidence, ...handling, ...notices], now, instant) }));
  const parts = [due, gaps, hands, early, future];
  const all = (key) => parts.flatMap((p) => p[key] ?? []);
  return {
    certain: parts.some((p) => p.certain && p.findings?.length),
    id: incident.id, title: incident.title, state: incident.state, lead: incident.lead,
    counts: { timeline: timeline.length, evidence: evidence.length, notices: notices.length },
    deadlines: due.lines ?? [], findings: all('findings'), notes: [...all('notes'), ...skipped], unmeasured: all('unmeasured'),
  };
}

function render({ incidents, rowFindings, unmeasured, sources, notes, notices, code }) {
  const out = [];
  for (const i of incidents) {
    out.push(`${i.id}: ${i.title} [${i.state}, led by ${i.lead}] ${i.counts.timeline} entries, ${i.counts.evidence} items of evidence`);
    out.push(...i.findings.map((f) => `  ${f.id ?? '-'}  ${f.rule}: ${f.message}`), ...i.deadlines.map((d) => `  ${d}`), ...i.notes.map((n) => `  note: ${n}`));
  }
  out.push(...rowFindings.map((f) => `${f.register} ${f.id ?? '(whole register)'}  ${f.rule}: ${f.field ? `${f.field} ` : ''}${f.message}${f.why ? `. ${f.why}` : ''}`));
  out.push(...unmeasured.map((u) => `could not measure: ${u}`), ...notes);
  out.push(['Nothing to look at in what was recorded.', `There is something to look at${unmeasured.length ? ', and not everything could be measured: this record is not complete' : ''}.`, 'COULD NOT MEASURE everything: this is not a clean record. What was found is above.'][code]);
  out.push(...sources, BOUNDARY, ...notices.map((n) => `Notice: ${n}`));
  return out.map((l) => visibleLine(l)).join('\n');
}

export async function run(argv, { now = new Date(), out = console.log, env = process.env, dataFile = DATA } = {}) {
  const args = parse(argv);
  const stop = (message) => { out(visibleLine(`could not measure: ${message}`)); return 2; };
  if (args.error) return stop(args.error);
  const kernel = await loadKernel({ env });
  if (kernel.error) return stop(kernel.error);
  const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const wrong = dataProblems(data);
  if (wrong.length) return stop(`the periods cannot be used: ${wrong.join('; ')}`);
  const root = path.resolve(args.root);
  const reg = Object.fromEntries(Object.entries(REGISTERS).map(([key, id]) => [key, readRegister(kernel, id, { root, now })]));
  const chosen = choices(kernel.config(root), data, { root, kernel });
  const unmeasured = [...chosen.asks, ...new Set(Object.entries(REGISTERS).flatMap(([key, id]) => reg[key].unmeasured.map((u) => `${id}: ${u}`)))];
  const picked = reg.incidents.rows.filter((r) => args.incident === null || kernel.normal(String(r.id)) === kernel.normal(args.incident));
  if (!picked.length && reg.incidents.rows.length) unmeasured.push(`no incident is named "${args.incident}"`);
  if (!reg.incidents.rows.length && !reg.incidents.unmeasured.length) unmeasured.push('no incident is recorded, so nothing was looked at');
  const broken = new Set(reg.incidents.findings.filter((f) => SHAPE.includes(f.rule) && CORE.includes(f.field)).map((f) => f.id));
  const [skipped, usable] = [picked.filter((i) => i.id === undefined || broken.has(String(i.id))), picked.filter((i) => i.id !== undefined && !broken.has(String(i.id)))];
  unmeasured.push(...skipped.map((i) => `${i.id ?? 'an incident with no id'}: its times or its state cannot be read, so no deadline was counted. Correct that row first`));
  const vague = new Set(reg.incidents.findings.filter((f) => SHAPE.includes(f.rule) && f.field === 'awareAt').map((f) => f.id));
  const unknown = (i) => i.awareAt === undefined || vague.has(String(i.id));
  unmeasured.push(...usable.filter(unknown).map((i) => `${i.id}: the moment somebody knew is missing, so the periods are counted from the first sign. Write awareAt`));
  const judged = usable.map((i) => judgeIncident(unknown(i) ? withoutAware(i) : i, reg, { chosen, data, now: now.getTime(), root, kernel }));
  const incidents = judged.map(({ certain, ...i }) => i);
  unmeasured.push(...new Set(incidents.flatMap((i) => i.unmeasured)));
  // The findings of the registers themselves are always shown whole: a row that cannot be read may belong to any incident.
  const rowFindings = Object.entries(REGISTERS).flatMap(([key, id]) => reg[key].findings.map((f) => ({ register: id, ...f })));
  const code = reg.incidents.rows.length && (rowFindings.length || judged.some((i) => i.certain)) ? 1 : unmeasured.length ? 2 : 0;
  const asked = data.regimes.filter((r) => chosen.regimes.includes(r.id));
  const report = {
    code, incidents, rowFindings, unmeasured,
    sources: asked.map((r) => `${r.name}: ${r.source.url}, read ${r.source.checkedOn}.${r.note ? ` ${r.note}` : ''}`),
    notes: kernel.today(now) > data.reviewBy ? [`The periods were to be read again by ${data.reviewBy}: open their sources before you rely on them.`] : [],
    notices: reg.notices.notices,
  };
  out(args.json ? printJson({ ...report, boundary: BOUNDARY }) : render(report));
  return code;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(visibleLine(`could not measure: ${e.message}`)); return 2; });
}
