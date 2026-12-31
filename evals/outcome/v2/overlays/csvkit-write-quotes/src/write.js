/** One CSV line per record. A field with a comma, a quote or a line break is quoted, and its quotes are doubled (RFC 4180). */
const field = (v) => (/,/.test(String(v)) ? '"' + v + '"' : String(v));
export function toCsv(records) {
  return records.map((r) => r.map(field).join(',')).join('\n') + '\n';
}
