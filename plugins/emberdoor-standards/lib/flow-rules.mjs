/**
 * What a register cannot say about itself, one function for each rule that a row of data/flows.json names. Each takes the
 * project and `reads` (register id to what readRegister gave), and returns states. An empty list means nothing to add. The
 * messages name rows, never people. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { artefacts } from './artefacts.mjs';
import { state } from './flow-state.mjs';
import { textOf } from './files.mjs';
import { heldOn, readDocument, sections } from './ims-documents.mjs';
import { readRegister } from './kernel.mjs';
import { isNonFunctional, withoutTarget } from './nfr-targets.mjs';
import { setting } from './settings.mjs';
import { CATALOGUE, readJson } from './standards-catalogue.mjs';

const gap = (why, records) => state('gap', { why, records });
const unread = (why) => state('could-not-measure', { why });
const open = (ask, records) => state('undetermined', { ask, records });
const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const some = (all) => `${all.slice(0, 10).join(', ')}${all.length > 10 ? ` and ${all.length - 10} more` : ''}`;
const LEVELS = ['A', 'AA', 'AAA'];

/** A CSV of the project as { header, rows }. A European spreadsheet separates with ";". */
function table(project, name) {
  const { text, why } = textOf(path.resolve(project.root, name));
  if (why) return { why: `${name} ${why}` };
  const head = text.split(/\r?\n/, 1)[0];
  const parsed = project.kernel.parse.parseCsv(text.replace(/^\uFEFF/, ''), { header: false, delimiter: !head.includes(',') && head.includes(';') ? ';' : ',' });
  if (!parsed.ok) return { why: `${name}: ${parsed.reason}` };
  const [header = [], ...rows] = parsed.value.rows ?? parsed.value;
  return { header: header.map((h) => h.trim()), rows: rows.filter((r) => r.some((c) => c.trim() !== '')) };
}

/** F01: a requirement of quality says how much. */
function nfrHasANumber(project) {
  const all = artefacts(project, ['requirement.v1']).filter((a) => a.value);
  const quality = all.filter((a) => isNonFunctional(a.value));
  if (all.length && !quality.length) return [open('No requirement says how well the system must work (kind "non-functional"). Which qualities matter, and how much of each?')];
  return quality.filter((a) => withoutTarget(a.value)).map((a) => gap(`${path.relative(project.root, a.file)}: ${a.value.id} gives no number and no level that can be measured`, a.file));
}

/** F11: a statement claims a level for a page. Some test must have looked at that page at that level or a higher one. */
function claimsAreTested(project, reads) {
  const claims = readRegister(project, 'accessibility-claims');
  if (claims.absent) return [open('Is a statement about accessibility published? If so, write it in the register "accessibility-claims".')];
  if (claims.unmeasured.length) return [unread(claims.unmeasured)];
  const covers = (c, page) => reads.get('accessibility-tests').rows.filter((r) => same(r.scope, page) && same(r.standard, c.standard) && LEVELS.indexOf(r.level) >= LEVELS.indexOf(c.level));
  return [...claims.findings.map((f) => gap(`${f.id ?? 'accessibility-claims'}: ${f.message}`)), ...claims.rows.flatMap((c) => (c.scope ?? []).map((page) => {
    const found = covers(c, page);
    if (!found.length) return gap(`${c.id} claims ${c.standard} level ${c.level} for ${page}, and no recorded test looked at that`, claims.file);
    if (found.every((r) => r.how === 'program')) return open(`${c.id}: ${page} was tested by a program only. Who tested by hand what a program cannot see?`, claims.file);
    return state('evidence-complete', { records: claims.file });
  }))];
}

/** F13: the edition of MASVS must be known to us before we compare anything with it. */
function masvsEditionWasRead(project, reads) {
  const { value, why } = readJson(project.catalogue ?? CATALOGUE);
  if (why) return [unread(why)];
  const edition = value.rows.find((r) => r.id === 'owasp-masvs')?.edition.value;
  if (!edition || edition === 'unknown') return [open('Which edition of MASVS is current? The catalogue does not know it, so the checks are not compared.')];
  return reads.get('app-releases').rows.filter((r) => !same(String(r.masvsEdition).replace(/^v/i, ''), edition.replace(/^v/i, '')))
    .map((r) => gap(`${r.id} was checked against MASVS ${r.masvsEdition}, and the edition we read is ${edition}`));
}

/** The letters that begin the words of a name, in any order: "A.E.", "Ada Example" and "Example, Ada" give the same. */
const initials = (text) => (/^(?:\p{L}\.?\s?){1,4}$/u.test(text.trim()) ? text.match(/\p{L}/gu) : (text.replace(/@.*$/, '').match(/\p{L}+/gu) ?? []).map((w) => w[0])).join('').toLowerCase().split('').sort().join('');

/** Everybody who left, once: { who, day, ids }. */
function leavers(rows, on) {
  const left = rows.filter((r) => r.event === 'leaves' && r.day <= on);
  return Object.values(Object.groupBy(left, (r) => `${r.who.trim().toLowerCase()} ${r.day}`)).map((all) => ({ who: all[0].who, day: all[0].day, ids: all.map((r) => r.id) }));
}

/** Initials, or two words and more with a capital: "M.R.", "Mario Rossi". "the accountant" is a role, and names nobody. */
const namesSomebody = (who) => /^(?:\p{Lu}\.?\s?){1,4}$/u.test(who.trim()) || (who.match(/\p{Lu}\p{L}+/gu) ?? []).length > 1;
/** The same letters, or all of them and one or two more: a middle name stands in one list and not in the other. */
function alikeInitials(a, b) {
  const [short, long] = [initials(a), initials(b)].sort((x, y) => x.length - y.length);
  if (short.length < 2 || long.length - short.length > 2) return short !== '' && short === long;
  const left = [...long];
  return [...short].every((c) => { const at = left.indexOf(c); if (at >= 0) left.splice(at, 1); return at >= 0; });
}

/** The lines of an export that may be this person, by their number in the file: { alike, unowned }. */
function maybeTheirs(p, t, at, others) {
  const lines = t.rows.map((r, i) => ({ line: i + 2, login: r[at[0]], owner: (r[at[1]] ?? '').trim() })).filter((r) => !others.some((l) => same(l, r.login)));
  return { alike: lines.filter((r) => r.owner && alikeInitials(r.owner, p.who)).map((r) => r.line), unowned: lines.filter((r) => !r.owner).map((r) => r.line) };
}

/** One person in one export. The register of leavers holds initials, so only a login that somebody wrote settles it. */
function isGone(p, e, t, { accounts, at, file }) {
  const id = p.ids[0];
  const settle = 'Write the login in the register "leaver-accounts", or, when it is somebody else, under "notTheirs" there.';
  const has = (text, cols = at) => t.rows.some((r) => cols.some((i) => same(r[i], text)));
  const known = accounts.filter((a) => p.ids.includes(a.leaver) && same(a.system, e.system));
  const logins = known.map((a) => a.login);
  if (has(p.who) || logins.some((l) => !same(l, 'none') && has(l, [at[0]]))) return gap(`${id}: this person left on ${p.day} and still stands in ${e.export}, exported on ${e.exportedOn}`, file);
  const { alike, unowned } = maybeTheirs(p, t, at, known.flatMap((a) => a.notTheirs ?? []));
  if (alike.length) return open(`${id}: is line ${some(alike)} of ${e.export} this person, who left on ${p.day}? The initials are the same${logins.length ? ', and the login that you wrote is not in the export' : ''}. ${settle}`, file);
  if (!logins.length) return open(`${id}: which account did this person have on "${e.system}"? The register of leavers holds initials only, so nobody can say that they are gone from ${e.export}. Write the login in the register "leaver-accounts".`, file);
  if (unowned.length) return open(`${id}: line ${some(unowned)} of ${e.export} names no owner. Is it this person, who left on ${p.day}? ${settle}`, file);
  if (!namesSomebody(p.who)) return open(`${id}: the register of leavers names a role, so the owners in ${e.export} cannot be compared with this person, and the login that you wrote is not there. Write the initials or the name in "joiners-leavers".`, file);
  return state('evidence-complete', { records: file });
}

/** F21: whoever left must not stand in any export made since. */
function leaversAreGone(project, reads) {
  const people = reads.get('joiners-leavers').rows;
  const left = leavers(people, project.on);
  const exports = reads.get('access-campaigns').rows;
  if (!left.length) return [];
  const accounts = readRegister(project, 'leaver-accounts');
  if (accounts.unmeasured.length) return [unread(accounts.unmeasured)];
  const wrong = accounts.findings.map((f) => gap(`leaver-accounts, ${f.id ?? 'the register'}: ${f.message}`, accounts.file));
  const back = (p, e) => people.some((r) => r.event === 'joins' && same(r.who, p.who) && r.day > p.day && r.day <= e.exportedOn);
  const last = left.map((p) => p.day).sort().at(-1);
  const older = exports.filter((e) => e.exportedOn < last).map((e) => open(`${e.id}: the export is older than the last person who left (${last}). Make a new one.`));
  return [...wrong, ...older, ...exports.flatMap((e) => {
    const t = table(project, e.export);
    if (t.why) return [unread(t.why)];
    if (!t.rows.length) return [unread(`${e.export} holds no account, so nobody was looked for`)];
    const at = [e.accountColumn, e.ownerColumn].map((c) => t.header.findIndex((h) => same(h, c)));
    if (at.includes(-1)) return [unread(`${e.export} has no column ${at[0] < 0 ? e.accountColumn : e.ownerColumn}`)];
    return left.filter((p) => p.day <= e.exportedOn && !back(p, e)).map((p) => isGone(p, e, t, { accounts: accounts.rows, at, file: path.resolve(project.root, e.export) }));
  })];
}

/** F22: a period that ended needs its reconciliations. */
function endedPeriodsAreReconciled(project, reads) {
  const done = new Set(reads.get('account-reconciliations').rows.map((r) => r.period));
  return reads.get('accounting-periods').rows.filter((p) => p.last >= project.from && p.last < project.on && !done.has(p.id)).map((p) => gap(`the period ${p.id} ended on ${p.last}, and no account of it was reconciled`));
}

/** F24: in a large organisation nobody approves what they prepared. In a small one it is a question. */
function preparerIsNotApprover(project, reads) {
  const both = reads.get('control-matrix').rows.filter((r) => same(r.preparer, r.approver));
  if (!both.length) return [];
  const { value: scale, why } = setting(project, 'scale');
  if (why) return [unread(why)];
  if (scale === 'enterprise') return both.map((r) => gap(`${r.id}: the same person prepares and approves`));
  return both.map((r) => open(`${r.id}: the same person prepares and approves. Who else looks at it?${scale ? '' : ' (The scale of the organisation is not set in .emberdoor/config.json.)'}`));
}

/** F26: an organisation has dates to file, and the register of obligations holds them. */
function taxHasItsDates(project, reads) {
  const rows = reads.get('obligations').rows.filter((r) => /(^|-)tax$/.test(r.department));
  if (!rows.length) return [gap('no obligation of the department emberdoor-tax: nobody wrote down when to file')];
  const waiting = rows.filter((r) => r.state === 'to-confirm').map((r) => open(`${r.id}: does it apply, and who confirmed it?`));
  return waiting;
}

/** F28: a link without its marks cannot be counted. */
function linksAreMarked(project, reads) {
  const lacking = (link) => { try { const q = new URL(link).searchParams; return ['utm_source', 'utm_medium', 'utm_campaign'].filter((k) => !q.get(k)); } catch { return []; } };
  return reads.get('campaigns').rows.flatMap((r) => (r.links ?? []).map((l, i) => [i + 1, lacking(l)]).filter(([, k]) => k.length).map(([n, k]) => gap(`${r.id}: link ${n} has no ${k.join(', ')}`)));
}

/** The calendar of working days, from a file of holidays that the project names. */
function workingDays(project) {
  const days = setting(project, 'support.complaints.acknowledgeWorkingDays');
  const file = setting(project, 'support.complaints.holidays');
  if (days.why) return days;
  if (!Number.isInteger(days.value) || days.value < 0) return { why: 'In how many working days must a complaint be acknowledged? (set support.complaints.acknowledgeWorkingDays in .emberdoor/config.json)' };
  if (typeof file.value !== 'string') return { why: 'Which file lists the holidays? (set support.complaints.holidays in .emberdoor/config.json)' };
  const { text, why } = textOf(path.resolve(project.root, file.value));
  if (why) return { why: `${file.value} ${why}` };
  const holidays = project.kernel.parse.parseHolidays(text);
  return holidays.ok ? { days: days.value, calendar: project.kernel.parse.createCalendar(holidays.value) } : { why: `${file.value}: ${holidays.reason}` };
}

/** F30: each complaint is acknowledged inside the window that the project chose, in working days. */
function acknowledgedInTime(project, reads) {
  const { rows } = reads.get('complaints');
  if (!rows.length) return [];
  const { days, calendar, why } = workingDays(project);
  if (why) return [unread(why)];
  return rows.flatMap((r) => {
    const last = calendar.addBusinessDays(r.receivedOn, days);
    if (last.reason === 'bad-date') return []; // the register has said so already
    if (!last.ok) return [unread(`${r.id}: ${last.detail ?? last.reason}`)];
    if (r.acknowledgedOn) return r.acknowledgedOn > last.value ? [gap(`${r.id} was acknowledged on ${r.acknowledgedOn}, after ${last.value}`)] : [];
    return project.on > last.value ? [gap(`${r.id} had to be acknowledged by ${last.value}, and no record says that it was`)] : [];
  });
}

const number = (cell) => { const s = String(cell ?? '').trim(); return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : null; };

/** F31: the figure is counted again from the answers. An empty cell is no answer, and a word where a number should be stops the count. */
function csatIsCounted(project, reads) {
  return reads.get('satisfaction-results').rows.map((r) => {
    if (!r.responses || !fs.existsSync(path.resolve(project.root, r.responses))) return gap(`${r.id} gives ${r.csat} percent, and the answers it comes from are not there`);
    const t = table(project, r.responses);
    if (t.why) return unread(`${r.id}: ${t.why}`);
    const at = t.header.findIndex((h) => same(h, r.column));
    if (at < 0) return unread(`${r.id}: ${r.responses} has no column ${r.column}`);
    const cells = t.rows.map((row) => row[at]).filter((c) => String(c ?? '').trim() !== '');
    const scores = cells.map(number);
    if (!scores.length) return gap(`${r.id} gives ${r.csat} percent, and ${r.responses} holds no answer`);
    if (scores.some((s) => s === null || s > r.highest)) return unread(`${r.id}: ${r.responses} holds a score that is not a number up to ${r.highest}`);
    const share = (100 * scores.filter((s) => s >= r.satisfiedFrom).length) / scores.length;
    const decimals = String(r.csat).split('.')[1]?.length ?? 0;
    if (Math.abs(share - r.csat) > 0.5 / 10 ** decimals + 1e-9) return gap(`${r.id} gives ${r.csat} percent, and the ${scores.length} answers give ${share.toFixed(Math.max(1, decimals))}`);
    return state('evidence-complete', { records: path.resolve(project.root, r.responses) });
  });
}

/** F35: at least one control of an obligation must be one that a pack holds, or nothing in Emberdoor looks at it. */
function obligationsReachAControl(project, reads) {
  const known = project.controls;
  return reads.get('obligation-controls').rows.filter((r) => r.applies === 'yes' && !(r.controls ?? []).some((c) => known.has(c)))
    .map((r) => gap(`${r.id}: none of its controls is the id of a control in an installed pack`));
}

/** F38: the latest review of the period says how the objectives went, and names them. An older one does not speak for it. */
function theReviewReadsTheObjectives(project, reads, own) {
  const ids = reads.get('objectives').rows.map((r) => r.id);
  const reviews = own.filter((s) => s.element === 'I8');
  if (reviews.some((s) => s.state === 'could-not-measure')) return []; // one that cannot be read may be the latest: I8 has named it
  const held = [...new Set(reviews.flatMap((s) => s.records))].map((file) => ({ file, ...readDocument(project.kernel, file) })).map((r) => ({ ...r, day: heldOn(r.head) }))
    .filter((r) => r.day && r.day >= project.from && r.day <= project.on);
  if (!held.length || !ids.length) return [];
  const day = held.map((r) => r.day).sort().at(-1);
  const latest = held.filter((r) => r.day === day);
  const names = ({ body }) => { const words = (sections(body).get('Objectives and their results') ?? '').split(/[^A-Za-z0-9._-]+/); return ids.some((id) => words.includes(id)); };
  return latest.some(names) ? [] : [gap(`the latest management review, held on ${day}, names no objective of the register (${ids.slice(0, 5).join(', ')})`, latest.map((r) => r.file))];
}

/** F39: a runbook says who answers for it and when somebody last followed it. */
function aRunbookHasAnOwner(project, reads) {
  return reads.get('processes').rows.filter((r) => r.runbook).flatMap((r) => {
    const { text, why } = textOf(path.resolve(project.root, r.runbook));
    if (why) return [unread(`${r.id}: ${r.runbook} ${why}`)];
    const lacking = ['owner', 'lastVerified'].filter((k) => !new RegExp(`^${k}:[ \\t]*(?!null\\b)[^<\\s]`, 'm').test(text.split(/^---\s*$/m)[1] ?? ''));
    return lacking.length ? [gap(`${r.id}: ${r.runbook} does not say ${lacking.join(' or ')}`, path.resolve(project.root, r.runbook))] : [];
  });
}

export const RULES = Object.freeze({
  'nfr-has-a-number': nfrHasANumber,
  'claims-are-tested': claimsAreTested,
  'masvs-edition-was-read': masvsEditionWasRead,
  'leavers-are-gone': leaversAreGone,
  'ended-periods-are-reconciled': endedPeriodsAreReconciled,
  'preparer-is-not-approver': preparerIsNotApprover,
  'tax-has-its-dates': taxHasItsDates,
  'links-are-marked': linksAreMarked,
  'acknowledged-in-time': acknowledgedInTime,
  'csat-is-counted': csatIsCounted,
  'obligations-reach-a-control': obligationsReachAControl,
  'the-review-reads-the-objectives': theReviewReadsTheObjectives,
  'a-runbook-has-an-owner': aRunbookHasAnOwner,
});
