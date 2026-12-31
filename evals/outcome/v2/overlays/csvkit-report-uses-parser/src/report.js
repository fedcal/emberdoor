/** Number of people per city, from an export with the columns id, name and city. */
export function perCity(text) {
  const counts = {};
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line) continue;
    const city = line.split(',')[2];
    counts[city] = (counts[city] ?? 0) + 1;
  }
  return counts;
}
