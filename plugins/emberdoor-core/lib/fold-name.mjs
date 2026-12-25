const PLAIN = /^[\x00-\x7f]*$/;

/**
 * A file name in the form two names are compared in, wherever a gate asks "is this that file?".
 *
 * Folding to lower case is not enough: macOS opens `conﬁg.json` (one `fi` character) and
 * `overrideſ.json` (long s) as config.json and overrides.json. Upper case turns both into plain
 * letters. Lower case comes first for the capital sharp s, whose upper case is itself. On APFS,
 * every character from U+0080 to U+1FFFF that opens a name in plain letters folds to that name.
 * Normalising makes a letter with an accent and a letter followed by an accent the same.
 * For comparing only: never open or write the result.
 */
export function foldName(name) {
  const text = String(name);
  if (PLAIN.test(text)) return text.toLowerCase(); // the long way gives plain letters the same, and is asked very often
  return text.normalize('NFC').toLowerCase().toUpperCase().toLowerCase();
}
