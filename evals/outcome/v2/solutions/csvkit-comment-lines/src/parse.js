/** Parse one CSV line (no newlines inside fields) into an array of field strings. */
export function parseLine(line) {
  return line.split(',');
}

/** Parse a CSV document into records: one array of fields per line that is neither empty nor a comment. */
export function parse(text, { comment = null } = {}) {
  const isData = (line) => line.length > 0 && !(comment && line.startsWith(comment));
  return text.split(/\r?\n/).filter(isData).map(parseLine);
}
