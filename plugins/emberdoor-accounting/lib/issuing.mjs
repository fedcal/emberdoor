/**
 * Electronic invoices: the version of the format on a day, and the statuses that count as issued. Node
 * standard library only. The days, versions and receipts are in the tax pack; nothing of a country is here.
 *
 *   formatFindings(rows, einvoicing)      { findings, unmeasured, notes }
 *   statusFindings(statuses, einvoicing)  { findings, unmeasured }
 */

import { kernel } from './kernel.mjs';

const DAY_MS = 86_400_000;
const at = (r) => `invoice ${kernel.brief(r.number)}  ${kernel.brief(r.id)}`;
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const windowOf = (schemas, day) => schemas.find((s) => s.from <= day && (s.to === null || day <= s.to));
const saidOf = (s, format) => `${format} specification ${s.specification}, schema ${s.schema} (simplified invoice ${s.simplifiedSchema}), valid from ${s.from}${s.to ? ` to ${s.to}` : ''}`;

function oneFormat(row, { schemas, format, issueWithin }) {
  const planned = kernel.isDate(row.transmitOn) ? row.transmitOn : row.plannedOn;
  if (!kernel.isDate(planned)) return { unmeasured: `${at(row)}: no day, so the version of ${format} is not known` };
  const found = windowOf(schemas, planned);
  if (!found) return { unmeasured: `${at(row)}: no version of ${format} is listed for ${planned}. The list covers ${schemas.map((s) => `${s.from} to ${s.to ?? 'further notice'}`).join(', ')}` };
  const wrong = kernel.isFilled(row.formatVersion) && String(row.formatVersion).trim() !== found.schema && String(row.formatVersion).trim() !== found.simplifiedSchema;
  const latest = kernel.isDate(row.transmitOn) || !issueWithin ? planned : addDays(planned, issueWithin.days);
  return {
    found,
    ...(wrong ? { finding: { at: at(row), rule: 'wrong-format-version', message: `formatVersion is ${kernel.brief(row.formatVersion)}, and on ${planned} it is ${found.schema}`, why: 'Choose the version by the day, and never write one number into the program' } } : {}),
    ...(found.to && latest > found.to ? { note: `${at(row)}: if it is transmitted after ${found.to}, another version applies. Fill transmitOn.` } : {}),
  };
}

/** Longer than the usual time to issue: a note, because the law has later days that nobody can see here. */
function lateNote(row, issueWithin) {
  const field = kernel.isDate(row.transmitOn) ? 'transmitOn' : 'plannedOn';
  if (!issueWithin || !kernel.isDate(row.suppliedOn) || !kernel.isDate(row[field]) || row[field] <= addDays(row.suppliedOn, issueWithin.days)) return [];
  const days = (Date.parse(row[field]) - Date.parse(row.suppliedOn)) / DAY_MS;
  return [`${at(row)}: ${days} days from suppliedOn to ${field}. ${issueWithin.article}: ${issueWithin.rule}. The law can count from another day than suppliedOn: ask the adviser.`];
}

export function formatFindings(rows, einvoicing) {
  const each = rows.map((r) => oneFormat(r, einvoicing));
  const used = einvoicing.schemas.map((s) => [s, each.filter((e) => e.found === s).length]).filter(([, n]) => n);
  return {
    findings: each.flatMap((e) => e.finding ?? []),
    unmeasured: each.flatMap((e) => e.unmeasured ?? []),
    notes: [...used.map(([s, n]) => `${n} ${n === 1 ? 'row' : 'rows'}: ${saidOf(s, einvoicing.format)}.`), ...each.flatMap((e) => e.note ?? []), ...rows.flatMap((r) => lateNote(r, einvoicing.issueWithin))],
  };
}

export function statusFindings(statuses, { issuing, channel }) {
  const { countsAsIssued: receipts, needsStatusFor = [] } = issuing;
  const why = `${issuing.article}: ${issuing.rule}`;
  const wrong = statuses.filter((s) => typeof s.countsAsIssued === 'boolean').flatMap((s) => {
    const should = receipts.includes(s.event);
    if (s.countsAsIssued === should) return [];
    return [should
      ? { at: `status ${kernel.brief(s.id)}`, rule: 'issued-not-counted', message: `after "${s.event}" the invoice is issued, and this status says it is not`, why }
      : { at: `status ${kernel.brief(s.id)}`, rule: 'issued-too-early', message: `it counts as issued after "${s.event}", and ${channel} has not attested it`, why }];
  });
  const absent = needsStatusFor.filter((e) => !statuses.some((s) => s.event === e));
  return {
    findings: [...wrong, ...absent.map((e) => ({ at: 'invoice-statuses', rule: 'no-status-for-it', message: `no status says what happens after "${e}"`, why: 'Nobody would see that the invoice has to be corrected and sent again' }))],
    unmeasured: statuses.length && !statuses.some((s) => receipts.includes(s.event)) ? [`no status describes ${receipts.join(' or ')}, so nobody can see here when an invoice counts as issued`] : [],
  };
}
