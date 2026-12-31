/** The rules of brief.v1 that tie two fields together; the schema has the others. Node standard library only. */
import { isCalendarDate } from './emberdoor.mjs';

const plain = (text) => String(text).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const list = (v) => (Array.isArray(v) ? v : []);

export function briefProblems(doc) {
  const wanted = new Set(list(doc?.mandatory).map(plain));
  const problems = list(doc?.exclusions).flatMap((x, i) => (wanted.has(plain(x)) ? [`#/exclusions/${i}: is in mandatory as well`] : []));
  if (typeof doc?.due === 'string' && !isCalendarDate(doc.due)) problems.push('#/due: is not a day (YYYY-MM-DD)');
  return problems;
}
