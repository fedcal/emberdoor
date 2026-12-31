/** A column name that code can use: lower case, letters, digits and single underscores, never starting with a digit. */
export function columnName(text) {
  const name = String(text).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');
  if (!name) throw new TypeError('no letter or digit in the name');
  return /^\p{N}/u.test(name) ? 'c_' + name : name;
}
