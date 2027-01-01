// Does the value of one exported setting keep one row of the project's policy? Pure: no file, no clock.
//
//   compareSetting(row, found)      { kept, message } ; `found` is the text of the export, or null when it has none
//   exceptionFor(entries, facts)    { accepted } or { refused }: what is recorded about this server and this row
import { NotMeasured } from './export.mjs';

const bare = (text) => text.trim().replace(/^"(.*)"$/, '$1');
/** A registry value is written "4,14": the type, a comma, the value. The number is what stands after it. */
const numberOf = (text, section) => {
  const plain = bare(section === 'Registry Values' ? text.replace(/^\d+,/, '') : text);
  return /^-?\d+$/.test(plain) ? Number(plain) : null;
};
const members = (text) => new Set(text.toLowerCase() === 'none' ? [] : text.split(',').map((x) => bare(x).toLowerCase()).filter(Boolean));
const WANTS = { equals: '', 'at-least': 'at least ', 'at-most': 'at most ', 'same-set': 'exactly ' };

function holds({ compare, value, section }, found) {
  if (compare === 'equals') return bare(found) === bare(value);
  if (compare === 'same-set') {
    const [a, b] = [members(found), members(value)];
    return a.size === b.size && [...a].every((x) => b.has(x));
  }
  const [mine, theirs] = [numberOf(value, section), numberOf(found, section)];
  if (mine === null || theirs === null) throw new NotMeasured(`${mine === null ? `the policy asks for ${value}` : `the export holds ${found}`}, which is not a number`);
  return compare === 'at-least' ? theirs >= mine : theirs <= mine;
}

export function compareSetting(row, found) {
  // An account list nobody is on is left out of the export.
  const text = found ?? (row.compare === 'same-set' ? 'none' : null);
  const wanted = `the policy asks for ${WANTS[row.compare]}${row.value}${row.never ? `, never ${row.never.join(' or ')}` : ''}`;
  if (text === null) return { kept: false, value: 'not set', message: `${row.setting} is not set; ${wanted}` };
  const refused = (row.never ?? []).some((n) => bare(n) === bare(text) || (numberOf(n, null) !== null && numberOf(n, null) === numberOf(text, row.section)));
  const kept = !refused && holds(row, text);
  return { kept, value: text, message: kept ? `${row.setting} is ${text}` : `${row.setting} is ${text}; ${wanted}` };
}

export function exceptionFor(entries, { host, policy, value }) {
  const about = entries.filter(({ row }) => String(row.host).toLowerCase() === host.toLowerCase() && row.policy === policy);
  const accepted = about.find((e) => !e.problems.length && e.row.accepted === value)?.row ?? null;
  if (accepted) return { accepted, refused: [] };
  return { accepted, refused: about.map(({ row, problems }) => `the exception ${row.id} does not count: ${problems.length ? problems.join('; ') : `it accepts ${row.accepted}`}`) };
}
