import { parse } from './parse.js';

/** Number of people per city, from an export with the columns id, name and city. */
export function perCity(text) {
  const counts = {};
  for (const [, , city] of parse(text).slice(1)) counts[city] = (counts[city] ?? 0) + 1;
  return counts;
}
