/** The non-empty lines of a document, with LF or CRLF line endings. */
export const linesOf = (text) => text.split(/\r?\n/).filter((line) => line.length > 0);
