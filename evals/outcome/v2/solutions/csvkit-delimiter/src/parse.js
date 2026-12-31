/** Parse one CSV line (no newlines inside fields) into an array of field strings. */
export function parseLine(line, delimiter = ',') {
  return line.split(delimiter);
}

/** Parse a CSV document into records: one array of fields per non-empty line. */
export function parse(text, { delimiter = ',' } = {}) {
  if (typeof delimiter !== 'string' || delimiter.length !== 1) throw new TypeError('delimiter must be one character');
  return text.split(/\r?\n/).filter((line) => line.length > 0).map((line) => parseLine(line, delimiter));
}
