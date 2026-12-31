/** Parse one CSV line (no newlines inside fields) into an array of field strings. */
export function parseLine(line) {
  return line.split(',');
}

/** Parse a CSV document into records: one array of fields per non-empty line. */
export function parse(text) {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.length > 0).map(parseLine);
}
