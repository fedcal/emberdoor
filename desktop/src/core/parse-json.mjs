/**
 * `JSON.parse` for a file that a person or another program wrote. Windows PowerShell 5 puts a byte-order mark before the
 * text of a file it writes as UTF-8: the mark says nothing, and `JSON.parse` refuses it.
 */
export const parseJson = (text) => JSON.parse(text.startsWith('\uFEFF') ? text.slice(1) : text);
