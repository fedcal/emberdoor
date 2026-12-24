/** The addresses of the About page and of the contributors, and the part of the notices the window shows. */
const PAGES = Object.freeze({ author: 'https://federicocalo.dev/', source: 'https://github.com/fedcal/foundry' });
const END_OF_INSIDE = '\n## What builds and tests it';

/** The licences of what is inside the app: the notices up to the list of tools that only build it. */
export const noticesInside = (text) => text.replaceAll('\r\n', '\n').split(END_OF_INSIDE)[0].trim();

/** The address behind an id, or null. The window gives an id, never an address. */
export function addressOf(id, contributors) {
  if (Object.hasOwn(PAGES, String(id))) return PAGES[id];
  return contributors?.people.find((person) => person.id === id)?.page ?? null;
}
