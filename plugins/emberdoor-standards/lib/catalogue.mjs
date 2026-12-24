/** Reads a standards list and says what is wrong with it. A person may keep and edit an own copy. */
import { textOf } from './files.mjs';

const STATUS = ['current', 'newer-exists', 'withdrawn'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/** A day the calendar has, as YYYY-MM-DD. Days in this form can be compared as text. */
export function isDay(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const time = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === v;
}

function wrongIn(row, ids) {
  if (!isObject(row)) return ['is not an object'];
  const wrong = [];
  if (!isText(row.id)) wrong.push('has no id');
  else if (ids.filter((id) => id === row.id).length > 1) wrong.push('has the id of another entry');
  if (!STATUS.includes(row.status)) wrong.push(`needs a status: ${STATUS.join(', ')}`);
  if (!isDay(row.expires)) wrong.push('needs the last day it holds, "expires", as YYYY-MM-DD');
  if (!isDay(row.source?.checkedOn)) wrong.push('needs the day it was read, "source.checkedOn", as YYYY-MM-DD');
  if (row.citedAs !== undefined && !(Array.isArray(row.citedAs) && row.citedAs.every(isText))) wrong.push('needs "citedAs" as a list of texts');
  else if (row.status === 'withdrawn' && !row.citedAs?.length) wrong.push('is withdrawn, and does not say how it is cited');
  if (row.replacedBy !== undefined && !ids.includes(row.replacedBy)) wrong.push('names a newer edition the list does not hold');
  return wrong;
}

const some = (all) => `${all.slice(0, 5).join(', ')}${all.length > 5 ? ', ...' : ''}`;

/** { rows, problems }. The rows still serve for a search when there are problems; its answer cannot be 0 then. */
export function readCatalogue(file, on) {
  const { text, why } = textOf(file);
  if (why) return { rows: [], problems: [`the catalogue ${file} ${why}`] };
  let value;
  try { value = JSON.parse(text); } catch (e) { return { rows: [], problems: [`the catalogue ${file} is not JSON (${e.message})`] }; }
  const given = Array.isArray(value?.rows) ? value.rows : [];
  const ids = given.filter(isObject).map((r) => r.id);
  const seen = new Set();
  const problems = given.flatMap((row, i) => {
    const wrong = wrongIn(row, ids);
    const repeated = wrong[0] === 'has the id of another entry' && !seen.has(row.id);
    seen.add(row?.id);
    return (repeated ? wrong.slice(1) : wrong).map((w) => `the catalogue, entry ${i + 1}${isText(row?.id) ? ` (${row.id})` : ''}: ${w}`);
  });
  const rows = given.filter(isObject).map((r) => ({ ...r, citedAs: Array.isArray(r.citedAs) ? r.citedAs.filter(isText) : [] }));
  if (!rows.some((r) => r.status === 'withdrawn')) problems.push('the catalogue holds no withdrawn edition, so there is nothing to look for');
  if (isDay(on)) {
    const late = rows.filter((r) => isDay(r.expires) && r.expires < on);
    if (late.length) problems.push(`${late.length} of ${rows.length} entries had to be read again before ${on}, so an edition may have been withdrawn since: ${some(late.map((r) => r.id))}`);
    const last = rows.map((r) => r.source?.checkedOn).filter(isDay).sort().at(-1);
    if (last > on) problems.push(`the catalogue was read on ${last}, after ${on}: it cannot say what held before`);
  }
  return { rows, problems };
}
