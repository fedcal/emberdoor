/**
 * The rules of engagement of a security test: the document two sides sign, and whether the permission says the same.
 *
 *   sections()                                    data/rules-of-engagement.json
 *   judgeRules(row, { permission, kernel })       findings about one row: a scope that cannot be read, a permission that differs
 *   ruleDocument(row)                             the document to sign, as Markdown
 *
 * The row and the permission are written one after the other, from the same signed document. They are compared, never copied
 * from one another: a scope that grew between the two is the mistake that matters.
 */
import fs from 'node:fs';

import { parseExclusion, parseTarget } from './targets.mjs';

export const sections = (url = new URL('../data/rules-of-engagement.json', import.meta.url)) => JSON.parse(fs.readFileSync(url, 'utf8'));

const list = (v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
const same = (a, b, normal) => {
  const key = (v) => list(v).map((x) => normal(String(x))).sort().join('\n');
  return key(a) === key(b);
};

export function judgeRules(row, { permission = null, kernel }) {
  const at = (rule, message, why, field) => ({ id: row.id, rule, message, why, ...(field ? { field } : {}) });
  const unread = [['inScope', parseTarget], ['outOfScope', parseExclusion]].flatMap(([field, parse]) => list(row[field])
    .map((text) => [text, parse(text, kernel)]).filter(([, t]) => t.unclear)
    .map(([text, t]) => at('scope-not-clear', `${JSON.stringify(text)}: ${t.unclear}`, 'The permission is read by a program, which refuses what it cannot compare.', field)));
  if (!permission) return unread;
  const times = new Set(['validFrom', 'validTo']);
  const differ = sections().alsoInThePermission.filter((field) => (times.has(field)
    ? kernel.instant(row[field]) !== kernel.instant(permission[field])
    : !same(row[field], permission[field], kernel.normal)));
  return [...unread, ...differ.map((field) => at('permission-differs', `the rules and the permission ${permission.id} do not say the same`, 'Read the signed document again and correct the one that is wrong.', field))];
}

const LABELS = {
  client: 'Organisation tested', testingParty: 'Tested by', purpose: 'Purpose', expectedOutcomes: 'What it ends with, and its limits', risks: 'What the test can break', riskReduction: 'What is done about it',
  personnel: 'People', testLead: 'Leads the test', schedule: 'Days', validFrom: 'From', validTo: 'Until', timeZone: 'Time zone of the hours', allowedHours: 'Hours', allowedDays: 'Days of the week',
  sourceAddresses: 'Addresses the test comes from', equipment: 'Machines and tools', haltingCriteria: 'Stop at once when', incidentPlan: 'When something breaks or an attacker is found', callTree: 'Who is called, in this order', resumption: 'Going on after a stop',
  inScope: 'May be tested', outOfScope: 'Must not be touched', leftAlone: 'About what stays untouched', hosting: 'The systems run at', provider: 'Provider', method: 'Method', allowedActivities: 'Kinds of activity allowed', prohibited: 'Forbidden',
  filesOnTargets: 'Files on the systems', dataCollected: 'Gathered', dataStored: 'Kept', dataSent: 'Passed on', dataDestroyed: 'Destroyed', destroyDataBy: 'Destroyed by the day', authoriser: 'Signs for the owner', authoriserRole: 'In the role of',
};
// A value is data somebody typed: one line, and no mark-up of its own.
const text = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\\`*_[\]<>#|]/g, '\\$&');
const body = (field, value, alone) => {
  const shown = value === undefined || (Array.isArray(value) && !value.length) ? '(nothing written)' : value;
  if (Array.isArray(shown)) return [`${LABELS[field] ?? field}:`, '', ...shown.map((v) => `- ${text(v)}`), ''];
  return [alone ? text(shown) : `${LABELS[field] ?? field}: ${text(shown)}`, ''];
};

export function ruleDocument(row) {
  const { sections: all } = sections();
  return [
    `# Rules of engagement: ${text(row.client)}`, '', `Reference: ${text(row.id)}`, '',
    'This text permits nothing until both people named in the last section have signed it.', '',
    ...all.flatMap(({ number, title, fields }) => [
      `## ${number} ${title}`, '',
      ...(number === '1.5' ? [`This document has ${all.length} sections: ${all.map((s) => `${s.number} ${s.title}`).join('; ')}.`, ''] : []),
      ...fields.flatMap((f) => body(f, row[f], fields.length === 1)),
      ...(number === '7' ? ['Each person below has read this document and agrees with its scope and its limits.', '',
        ...[row.testLead, row.authoriser].flatMap((name) => [`${text(name)}`, '', 'Date: ____________________  Signature: ____________________', ''])] : []),
    ]),
  ].join('\n');
}
