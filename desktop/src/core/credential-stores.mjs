/**
 * Where a credential can be kept, as data: a new place is one more line, and its texts in src/locales
 * (`config.store.<id>` and `.hint`).
 *
 * Each has the strict form of a name there. A word is letters with at most four digits after them, and a
 * name has two words or more: a generated token or a single password does not fit. What still fits is a
 * secret made of plain words with separators.
 */
const WORD = '(?:[A-Za-z]{1,32}[0-9]{0,4}|[0-9]{1,4})';
const ENTRY = { form: new RegExp(`^${WORD}(?:[-_./]${WORD})+$`), code: 'entry' };
const VARIABLE = { form: /^[A-Z]{1,32}[0-9]{0,4}(?:_(?:[A-Z]{1,32}[0-9]{0,4}|[0-9]{1,4}))+$/, code: 'variable' };
const ONE_PASSWORD_ITEM = { form: new RegExp(`^${WORD}(?:[ ._-]${WORD})*(?:/${WORD}(?:[ ._-]${WORD})*){2,3}$`), code: 'item' };

const NAME_IN = Object.freeze({ keychain: ENTRY, env: VARIABLE, op: ONE_PASSWORD_ITEM, vault: ENTRY, 'aws-sm': ENTRY, 'azure-kv': ENTRY, 'gcp-sm': ENTRY });

export const STORES = Object.freeze(Object.keys(NAME_IN));

/** `{ form, code }` of a name in that place, or null when it is not on the list. */
export const nameIn = (store) => (STORES.includes(store) ? NAME_IN[store] : null);
