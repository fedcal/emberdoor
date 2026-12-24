/**
 * The people who contributed: the only place that knows the format of their file. The shared file is being
 * made on another branch; until it is here the app shows a fixture that says so. When its shape is known,
 * this reader follows it and the screen stays as it is: `{ id, name, did: { en, it }, page }`.
 */
const SCHEMA = 'contributors.v1';
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RESERVED = ['author', 'source'];
const isText = (value) => typeof value === 'string' && value.trim() !== '';

function person({ id, name, did, page = null }) {
  if (!ID.test(id) || RESERVED.includes(id)) throw new Error(`contributors: "${id}" is not an identifier`);
  if (![name, did?.en, did?.it].every(isText)) throw new Error(`contributors.${id}: a text or a language is missing`);
  const url = page !== null && URL.canParse(page) ? new URL(page) : null;
  if (page !== null && (url?.protocol !== 'https:' || url.username || url.password)) throw new Error(`contributors.${id}: not an https address`);
  return { id, name, did: { en: did.en, it: did.it }, page: url?.href ?? null };
}

export function readContributors(raw) {
  if (raw?.schema !== SCHEMA && /^contributors\.v\d+$/.test(raw?.schema)) return { newer: true, fixture: false, people: [] };
  if (raw?.schema !== SCHEMA || !Array.isArray(raw.people)) throw new Error(`contributors: ${raw?.schema} is not ${SCHEMA}`);
  const people = raw.people.map(person);
  if (new Set(people.map((p) => p.id)).size !== people.length) throw new Error('contributors: two have the same identifier');
  return { newer: false, fixture: raw.fixture === true, people };
}
