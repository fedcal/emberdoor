/** The addresses of the About page and of the contributors, and the part of the notices the window shows. */
import { AUTHOR, PRODUCT } from './identity.mjs';

/** Both sites have a page for each language of the app. A report is made on GitHub, which asks for an account. */
const PAGES = Object.freeze({
  author: (language) => `${AUTHOR.page}${language}/`,
  source: () => PRODUCT.source,
  documentation: (language) => `${PRODUCT.documentation}${language}/`,
  problem: () => `${PRODUCT.source}/issues/new/choose`,
  privacy: (language) => `${PRODUCT.documentation}${language}/project/app-privacy/`,
});
export const PAGE_IDS = Object.freeze(Object.keys(PAGES));
const END_OF_INSIDE = '\n## What builds and tests it';

/** The licences of what is inside the app: the notices up to the list of tools that only build it. */
export const noticesInside = (text) => text.replaceAll('\r\n', '\n').split(END_OF_INSIDE)[0].trim();

/** The address behind an id, or null. The window gives an id, never an address. */
export function addressOf(id, { contributors, language }) {
  if (PAGE_IDS.includes(id)) return PAGES[id](language);
  const pages = [...contributors?.people ?? [], ...contributors?.automations ?? []].flatMap((one) => one.pages);
  return pages.find((page) => page.id === id)?.url ?? null;
}
