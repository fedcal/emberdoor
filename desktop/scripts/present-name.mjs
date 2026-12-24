/**
 * The shared file of the guides says the earlier name of the product until the whole repository is renamed. The app
 * comes out after that, so its copy has the present name from now on. Once the file has it, this changes nothing.
 */
import { FORMER, PRODUCT } from '../src/core/identity.mjs';

const everywhere = (text) => text.replaceAll(FORMER.name, PRODUCT.name).replaceAll(FORMER.command, PRODUCT.command);
/** In English the present name needs the other article. */
const inEnglish = (text) => everywhere(text.replace(new RegExp(`\\b([Aa]) (?=${FORMER.name})`, 'g'), '$1n '));

/** A copy of `value`, with the present name in every text of it. */
export function withPresentName(value, key = null) {
  if (typeof value === 'string') return key === 'en' ? inEnglish(value) : everywhere(value);
  if (Array.isArray(value)) return value.map((one) => withPresentName(one));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([name, one]) => [everywhere(name), withPresentName(one, name)]));
}
